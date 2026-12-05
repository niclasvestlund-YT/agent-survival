import fs from 'node:fs';
import { createWorld, tick, queueOrder, ensureState, clock } from './sim.js';
import { parseOrder, report } from './llm.js';
const path = 'data/world.json';
export function load() {
  fs.mkdirSync('data', { recursive: true });
  try {
    return ensureState(JSON.parse(fs.readFileSync(path, 'utf8')));
  } catch {
    return createWorld();
  }
}
export function save(w) {
  w.lastSeen = Date.now();
  fs.writeFileSync(path, JSON.stringify(w, null, 2));
}
const phrases = {
  chop_wood: 'hugger ved',
  mine_stone: 'hämtar sten',
  fish: 'fiskar',
  scavenge: 'letar förråd',
  build_wall: 'bygger muren',
  store_items: 'lägger undan förråden',
  trade_with: 'handlar',
  talk_to: 'talar',
  guard_cabin: 'vaktar stugan',
  sleep: 'sover',
  pay_tribute: 'betalar tribut',
  wait: 'väntar',
  walk_to: 'går vidare',
  eat: 'äter',
  repair_wall: 'lagar muren',
  upgrade_cabin: 'förstärker stugan',
  craft_axe: 'gör en yxa',
  hide: 'gömmer mig',
};
export async function order(w, text) {
  let parsed = await parseOrder(text);
  let result = queueOrder(w, parsed.plan, { ...parsed.rules, _text: text.trim().toLowerCase() });
  let steps = result.plan || [];
  let reply = steps.length
    ? 'Jag ' +
      steps.map((s) => (phrases[s.type] || s.type) + (s.npc ? ' med ' + s.npc : '')).join(' och ') +
      '.'
    : 'Jag avstår tills vidare.';
  let d = result.deviations || [];
  if (d.some((x) => x.startsWith('stubborn')))
    reply += ' Jag är envis: jag avslutar mitt arbete eller vill höra ordern igen.';
  else if (d.some((x) => x.startsWith('greedy'))) reply += ' Jag behåller maten själv.';
  else if (d.some((x) => x.startsWith('afraid'))) reply += ' Grim skrämmer mig; säg till en gång till.';
  else if (steps.some((s) => s.type === 'trade_with')) reply += ' Jag kräver en bra affär.';
  return { ...parsed, ...result, reply };
}
export async function readReport(w) {
  ensureState(w);
  let until = w.tick,
    events = w.events.filter(
      (e) =>
        (e.tick > w.lastReadTick ||
          (e.tick === w.lastReadTick && (e.sequence || 0) > (w.lastReadSequence || 0))) &&
        e.tick <= until,
    );
  let r = await report(events);
  w.lastReadTick = until;
  w.lastReadSequence = w.eventSequence || 0;
  if (!w.thread && w.lastThreadDay !== Math.floor(w.tick / 144)) {
    let day = Math.floor(w.tick / 144);
    w.lastThreadDay = day;
    let npc = ['Mira', 'Sten', 'Viktor'][day % 3],
      details = {
        Mira: {
          text: 'Mira erbjuder mat och ett tips om Grim för ved eller skrot.',
          stakes: {
            answer: 'Betala 1 ved eller skrot för 2 mat och ett tips; låg tillit kan leda till svek.',
            ignore: 'Mira går till Grim och risken för räd ökar.',
          },
          options: ['Ta affären med Mira', 'Tacka nej'],
        },
        Sten: {
          text: 'Sten ber om 1 sten och lovar hjälp.',
          stakes: { answer: 'Ge 1 sten; Sten hjälper till och kommer med mat.', ignore: 'Sten svalnar.' },
          options: ['Prata med Sten', 'Tacka nej'],
        },
        Viktor: {
          text: 'Viktor vill göra upp en skuld.',
          stakes: {
            answer: 'Prata med Viktor så gör ni upp och han återgäldar tjänsten.',
            ignore: 'Viktor tar extra betalt vid nästa affär.',
          },
          options: ['Prata med Viktor', 'Tacka nej'],
        },
      }[npc];
    w.thread = {
      id: `offer-${w.tick}`,
      npc,
      createdTick: w.tick,
      ...details,
      expiresTick: w.tick + 144,
      expiresClock: clock(w.tick + 144),
      resolvedLast: w.resolvedLast || null,
    };
  }
  let thread = w.thread;
  let lines = r.lines.slice(-(thread ? 3 : 4));
  if (thread)
    lines.push({
      text: `${thread.text} Svara före ${thread.expiresClock}.`,
      because: `${thread.npc} erbjuder ett val`,
      kind: 'thread',
      source: 'template',
    });
  let dramatic = events.find((e) => e.dramatic)?.dramatic || null;
  return { ...r, lines, report: lines.map((x) => x.text).join('\n'), thread, dramatic };
}
export function catchup(w, ms) {
  let rate = Math.max(100, Number(process.env.TICK_MS) || 5000),
    n = Math.max(0, Math.floor(ms / rate));
  if (n) tick(w, n);
  return n;
}

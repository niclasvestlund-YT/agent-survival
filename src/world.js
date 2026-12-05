import fs from 'node:fs';
import { createWorld, tick, queueOrder, ensureState, clock } from './sim.js';
import { parseOrder, report } from './llm.js';
import { optionFor } from './dilemmas.js';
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
  chop_wood:'chop wood', mine_stone:'mine stone', fish:'fish', scavenge:'scavenge',
  build_wall:'build the wall', store_items:'store supplies', trade_with:'trade', talk_to:'talk',
  guard_cabin:'guard the cabin', sleep:'sleep', pay_tribute:'pay tribute', wait:'wait',
  walk_to:'walk', eat:'eat', repair_wall:'repair the wall', upgrade_cabin:'upgrade the cabin',
  craft_axe:'craft an axe', hide:'hide',
};
export async function order(w, text) {
  if (w.thread?.kind === 'dilemma' && optionFor(w.thread, text)) {
    const result = queueOrder(w, [], { _text: text.trim().toLowerCase() });
    return { ...result, rules: {}, source: 'dilemma', reply: result.dilemmaReply };
  }
  let parsed = await parseOrder(text);
  let result = queueOrder(w, parsed.plan, { ...parsed.rules, _text: text.trim().toLowerCase() });
  let steps = result.plan || [];
  let reply = result.dilemmaReply || (steps.length
    ? 'I will ' + steps.map((s) => (phrases[s.type] || s.type) + (s.npc ? ' with ' + s.npc : '')).join(' and ') + '.'
    : 'I will hold off for now.');
  let d = result.deviations || [];
  if (d.some((x) => x.startsWith('stubborn'))) reply += ' I am stubborn: I will finish my work first.';
  else if (d.some((x) => x.startsWith('greedy'))) reply += ' I am keeping the food.';
  else if (d.some((x) => x.startsWith('afraid'))) reply += ' Grim scares me; tell me again.';
  else if (steps.some((s) => s.type === 'trade_with')) reply += ' I expect a good deal.';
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
  let thread = w.thread;
  let lines = r.lines.slice(-(thread ? 3 : 4));
  if (thread)
    lines.push({
      text: `${thread.text} Answer before ${thread.expiresClock}.`,
      because: `${thread.npc} presents a choice`,
      kind: 'thread',
      source: 'template',
      where: thread.where, tick: thread.createdTick,
    });
  let dramatic = events.find((e) => e.dramatic)?.dramatic || null;
  lines = lines.map(line => { const event = events.find(e => e.text === line.text || e.sv === line.text || e.because === line.because); return { ...line, tick: line.tick ?? event?.tick, where: line.where ?? event?.where }; });
  const moments = events.filter(e => e.where && ['raid', 'thread', 'caravan', 'consequence'].includes(e.kind)).slice(-3).map(e => ({ tick:e.tick, where:e.where, label:e.text || e.sv || e.what }));
  return { ...r, lines, report: lines.map((x) => x.text).join('\n'), thread, dramatic, moments };
}
export function catchup(w, ms) {
  let rate = Math.max(100, Number(process.env.TICK_MS) || 5000),
    n = Math.max(0, Math.floor(ms / rate));
  if (n) tick(w, n);
  return n;
}

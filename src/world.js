import fs from 'node:fs';
import { createWorld, tick, queueOrder, ensureState, clock, addSkill, forgetSkill, useSkillNow, setNightPlan } from './sim.js';
import { tickMs, freezeMs, ticksFor } from './pace.js';
import { parseOrder, fallbackOrder, report, llmSkill, llmNightPlan } from './llm.js';
import { looksLikeNightPlan, isCancel, parseNightPlanText, validateNightPlan, describePlan } from './nightplan.js';
import { validateSkill, parseSkillText, parseTrigger, acknowledgement, describeSkill, pathOf, MAX_SKILLS } from './skills.js';
import { optionFor } from './dilemmas.js';
import { describePlanText, describeRules, notUnderstood } from './orderreply.js';
import { placeStructure, removeStructure } from './build.js';
import { spendUsage, usageView, lowNote, COST } from './usage.js';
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
export const spendAction = (w, cost = 1, what = 'command') => spendUsage(w, cost, what);
export const nightView = (w) => ({
  plan: w.nightPlan ? { summary: w.nightPlan.summary, side: w.nightPlan.side, fleeAt: w.nightPlan.fleeAt, text: w.nightPlan.text } : null,
  forecast: w.raidForecast || null,
  verdict: w.lastVerdict || null,
  usage: usageView(w),
});
/** input: {text} (LLM then regex) or {plan:{side,fleeAt}} or {cancel:true}. Costs 3 usage, then runs free every night. */
export async function setPlan(w, input, source = 'written') {
  ensureState(w);
  if (input.cancel || (input.text && isCancel(input.text))) {
    setNightPlan(w, null);
    return { ok: true, reply: 'Understood: no night plan. I will sleep and do chores.', night: nightView(w) };
  }
  let raw = input.plan || null,
    via = 'structured';
  if (!raw && typeof input.text === 'string') {
    const text = input.text.slice(0, 400);
    const l = await llmNightPlan(text);
    const lv = l ? validateNightPlan(l) : null;
    if (lv?.ok) {
      raw = l;
      via = 'llm';
    } else {
      raw = parseNightPlanText(text);
      via = 'regex';
    }
  }
  const v = validateNightPlan(raw);
  if (!v.ok) return { ok: false, errors: v.errors, via, reply: `I can't make a plan of that: ${v.errors.join('; ')}.` };
  const limited = spendUsage(w, COST.night_plan, 'a night plan');
  if (limited) return { ok: false, errors: [limited.message], usage: limited.usage, reply: limited.message };
  const plan = setNightPlan(w, v.plan, source, input.text || '');
  w.choices.push({ tick: w.tick, type: 'nightplan', what: plan.summary });
  let reply = `Night plan set: ${plan.summary}`;
  if (w.grudge > 0 && plan.fleeAt) reply += ' I am afraid of Grim, so I may bolt one raider earlier.';
  if (w.raidForecast) reply += ` (Tracks from the ${w.raidForecast.side} tonight.)`;
  return { ok: true, via, plan, reply: reply + ` (cost ${COST.night_plan} usage; it holds every night)` + lowNote(w), usage: usageView(w), night: nightView(w) };
}
export function newSeason(old) {
  const w = ensureState(createWorld((old.seed || 42) + 1));
  w.legacy = old.legacy || [];
  // legacy: what Bosse learned carries over, at half practice
  w.skills = (old.skills || []).map((s) => ({ ...s, uses: Math.floor((s.uses || 0) / 2), run: null, lastTick: undefined, grumbled: true }));
  w.nextSkillId = old.nextSkillId;
  ensureState(w);
  return w;
}
export async function order(w, text) {
  if (w.season?.over) {
    const msg = w.season.outcome === 'died' ? 'Bosse is dead. Start a new season to begin again.' : 'The season is over. Start a new season to play on.';
    return { ok: false, plan: [], message: msg, reply: msg, usage: usageView(w) };
  }
  if (isCancel(text) || looksLikeNightPlan(text)) {
    const r = await setPlan(w, { text }, 'written');
    return { ...r, plan: [], rules: {}, source: 'nightplan' };
  }
  const free = w.thread?.kind === 'dilemma' && optionFor(w.thread, text); // answering a dilemma is always possible
  const limited = free ? null : spendUsage(w, COST.order, 'an order');
  if (limited) return { ...limited, plan: [], reply: limited.message };
  const use = text.trim().match(/^(?:use|do|run|practice|try)(?: the)?(?: skill)?\s+(.{2,40})$/i);
  if (use && w.skills?.some((s) => s.name.toLowerCase().includes(use[1].trim().toLowerCase()))) {
    const r = useSkillNow(w, use[1]);
    if (!r.ok) refund(w, free ? 0 : COST.use_skill);
    return { ...r, rules: {}, source: 'skill', usage: usageView(w), reply: (r.ok ? `Using "${r.skill}" now.` : r.message) + (r.ok ? lowNote(w) : '') };
  }
  const res = await orderInner(w, text);
  if (res.ok === false) refund(w, free ? 0 : COST.order);
  return { ...res, usage: usageView(w), reply: res.reply ? res.reply + lowNote(w) : res.reply };
}
function refund(w, n) {
  if (n && w.usage) {
    w.usage.left = Math.min(w.usage.max, w.usage.left + n);
    w.usage.spent = Math.max(0, w.usage.spent - n);
  }
}
function rememberSequence(w, text, plan) {
  if (!plan?.length) return;
  w.orderSeq = (w.orderSeq || []).filter((e) => w.tick - e.tick <= 18);
  w.orderSeq.push({ tick: w.tick, text, plan: plan.map(({ orderId, ...s }) => s) });
  if (w.orderSeq.length >= 2 && !w.skillOffer) {
    const steps = w.orderSeq.flatMap((e) => e.plan).slice(0, 12);
    w.skillOffer = {
      tick: w.tick,
      expiresTick: w.tick + 36,
      orders: w.orderSeq.map((e) => e.text),
      steps,
      suggestedName: `${pathOf(steps)} routine`.replace(/^./, (c) => c.toUpperCase()),
      question: 'Save these orders as a skill?',
    };
  }
}
async function orderInner(w, text) {
  if (w.thread?.kind === 'dilemma' && optionFor(w.thread, text)) {
    // Standing rules inside the answer ("don't trust the guy by the lake") are kept, not dropped, and confirmed.
    const rules = fallbackOrder(text).rules;
    const result = queueOrder(w, [], { ...rules, _text: text.trim().toLowerCase() });
    const confirm = describeRules(rules);
    return { ...result, rules, source: 'dilemma', reply: [result.dilemmaReply, ...confirm].filter(Boolean).join(' ') };
  }
  let parsed = await parseOrder(text);
  if (parsed.unknown) return { ok: false, plan: [], rules: {}, message: notUnderstood(text, !!w.thread), reply: notUnderstood(text, !!w.thread), source: parsed.source };
  let result = queueOrder(w, parsed.plan, { ...parsed.rules, _text: text.trim().toLowerCase() });
  if (result.ok === false)
    return { ...parsed, ...result, plan: [], reply: "I'm already holding three orders. Ask again when I've finished one, or teach me a skill or rule instead." };
  let steps = result.plan || [];
  const d = result.deviations || [];
  const said = [];
  // Trait deviations come first, with their reason, so the player sees why before what.
  said.push(...(result.deviationSay || []));
  if (d.length && !result.deviationSay?.length) said.push(`(${d.join('; ')})`);
  const ruleLines = describeRules({ ...parsed.rules, unavoid: parsed.rules?.unavoid });
  said.push(...ruleLines);
  const planText = describePlanText(steps);
  if (planText) said.push(planText);
  if (steps.some((s) => s.type === 'trade_with')) said.push('I expect a good deal.');
  if (!planText && !ruleLines.length && !d.length) said.push('Okay, noted.');
  const reply = result.dilemmaReply || said.join(' ');
  if (result.ok) rememberSequence(w, text.trim(), steps);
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
  const thread0 = w.thread;
  w.reportSeen ||= {};
  let r = await report(events.filter((e) => e.what !== 'dilemma appeared'), thread0 ? 2 : 3, { seen: w.reportSeen, tick: w.tick });
  w.lastReadTick = until;
  w.lastReadSequence = w.eventSequence || 0;
  let thread = w.thread;
  // the open-thread line below shows the dilemma; the caravan progress line replaces the old filler
  let lines = (thread ? r.lines.filter((l) => l.text !== thread.text) : r.lines).filter((l) => !(l.kind === 'quiet' && /caravan goal/.test(l.text))).slice(-(thread ? 2 : 3));
  const progress = w.goal?.status === 'waiting' ? w.goal.progress : null;
  if (thread)
    lines.push({
      text: `${thread.text} Answer before ${thread.expiresClock}.`,
      because: `${thread.npc} presents a choice`,
      kind: 'thread',
      source: 'template',
      where: thread.where, tick: thread.createdTick,
    });
  if (progress) lines.push({ text: progress, because: 'the caravan arrives at ' + w.goal.arrivesClock, kind: 'goal', source: 'template', tick: w.tick });
  let dramatic = events.find((e) => e.dramatic)?.dramatic || null;
  lines = lines.map(line => { const event = events.find(e => e.text === line.text || e.sv === line.text || e.because === line.because); const tk = line.tick ?? event?.tick; return { ...line, tick: tk, time: tk != null ? clock(tk).replace(/^.*?(\d\d:\d\d)$/, '$1') : undefined, where: line.where ?? event?.where }; });
  const moments = events.filter(e => e.where && ['raid', 'thread', 'caravan', 'consequence', 'decision'].includes(e.kind)).slice(-3).map(e => ({ tick:e.tick, where:e.where, label:e.text || e.sv || e.what }));
  return { ...r, lines, report: lines.map((x) => (x.time ? `${x.time} ` : '') + x.text).join('\n'), thread, dramatic, moments };
}
export function catchup(w, ms) {
  // The world only runs while the player has been around within the freeze window (see pace.js).
  const visited = w.lastVisit || w.lastSeen || Date.now();
  const lived = Math.max(0, freezeMs() - Math.max(0, (w.lastSeen || Date.now()) - visited));
  const n = ticksFor(w.tick, Math.min(Math.max(0, ms), lived));
  if (n) tick(w, n);
  return n;
}

// ---------- skills ----------
export const skillsView = (w) => {
  ensureState(w);
  return {
    title: w.title?.title || null,
    usage: usageView(w),
    night: nightView(w),
    notoriety: w.rep.notoriety,
    max: MAX_SKILLS,
    offer: w.skillOffer && w.skillOffer.expiresTick > w.tick ? w.skillOffer : null,
    skills: w.skills.map((s) => ({
      id: s.id, name: s.name, path: s.path, level: s.level, uses: s.uses || 0,
      when: s.triggerText, description: describeSkill(s), source: s.source,
    })),
  };
};
/** input: {text} (plain words, LLM then regex) or {skill} (structured; same validation). Counts as an action. */
export async function teachSkill(w, input, source = 'written') {
  ensureState(w);
  let raw = input.skill || null,
    via = 'structured';
  if (!raw && typeof input.text === 'string') {
    const text = input.text.slice(0, 600);
    const l = await llmSkill(text);
    let v = l ? validateSkill({ ...l, name: l.name || parseSkillText(text).name }, w.skills) : null;
    if (v?.ok) {
      raw = { ...l, name: l.name || parseSkillText(text).name };
      via = 'llm';
    } else {
      raw = parseSkillText(text);
      via = 'regex';
    }
  }
  const v = validateSkill(raw, w.skills);
  if (!v.ok) return { ok: false, errors: v.errors, via, reply: `I can't learn that: ${v.errors.join('; ')}.` };
  const limited = spendUsage(w, COST.teach_skill, 'teaching a skill');
  if (limited) return { ok: false, errors: [limited.message], usage: limited.usage, reply: limited.message };
  const sk = addSkill(w, v, source);
  w.choices.push({ tick: w.tick, type: 'skill', what: `taught ${sk.name}` });
  ensureState(w);
  return { ok: true, via, skill: sk, replaced: !!v.replaces, usage: usageView(w), reply: acknowledgement(sk, !!v.replaces) + ` (cost ${COST.teach_skill} usage; it runs free from now on)` + lowNote(w) };
}
/** Teach-by-doing: turn the pending offer (recent order sequence) into a skill. */
export async function saveOffer(w, { name, when } = {}) {
  ensureState(w);
  const o = w.skillOffer;
  if (!o) return { ok: false, errors: ['Nothing to save: give Bosse two or more orders in a row first.'] };
  const v = validateSkill({ name: name || o.suggestedName, when: parseTrigger(when || ''), steps: o.steps }, w.skills);
  if (!v.ok) return { ok: false, errors: v.errors };
  const limited = spendUsage(w, COST.save_offer, 'saving a skill');
  if (limited) return { ok: false, errors: [limited.message], usage: limited.usage };
  const sk = addSkill(w, v, 'taught-by-doing');
  w.skillOffer = null;
  w.orderSeq = [];
  ensureState(w);
  return { ok: true, skill: sk, usage: usageView(w), reply: acknowledgement(sk, !!v.replaces) + ` (cost ${COST.save_offer} usage)` };
}
export function dismissOffer(w) {
  w.skillOffer = null;
  w.orderSeq = [];
  return { ok: true };
}
export function forget(w, id) {
  return { ok: forgetSkill(w, id) };
}

// ---------- building ----------
/** body: {type:'wall'|'trap'|'field'|'remove', x, y, dry?}. Placing costs 1 usage plus materials; dry runs and removal are free. */
export function build(w, body) {
  ensureState(w);
  const { type, x, y } = body || {};
  if (type === 'remove') {
    const r = removeStructure(w, x, y);
    return { ...r, build: w.build, usage: usageView(w) };
  }
  const check = placeStructure(w, type, x, y, { dry: true });
  if (!check.ok || body.dry) return { ...check, build: w.build, usage: usageView(w) };
  const limited = spendUsage(w, COST.build, 'building');
  if (limited) return { ok: false, reason: limited.message, usage: limited.usage, build: w.build };
  const r = placeStructure(w, type, x, y);
  w.choices.push({ tick: w.tick, type: 'build', what: `${type} at ${r.x},${r.y}` });
  return { ...r, message: `${type[0].toUpperCase() + type.slice(1)} placed.` + lowNote(w), build: w.build, usage: usageView(w) };
}

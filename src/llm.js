import { mergeSkillEvents } from './skills.js';
import fs from 'node:fs';
import { z } from 'zod';
const file = 'data/llm-calls.jsonl';
const names = ['Bosse', 'Viktor', 'Mira', 'Grim', 'Sten'];
const stepSchema = z
  .object({
    type: z.enum([
      'walk_to',
      'chop_wood',
      'mine_stone',
      'fish',
      'scavenge',
      'build_wall',
      'store_items',
      'eat',
      'sleep',
      'trade_with',
      'talk_to',
      'guard_cabin',
      'avoid',
      'hide',
      'wait',
      'craft_axe',
      'repair_wall',
      'upgrade_cabin',
      'pay_tribute',
    ]),
    region: z.enum(['cabin', 'forest', 'lake', 'mountain', 'town', 'meadow']).optional(),
    npc: z.string().optional(),
    give: z.enum(['wood', 'stone', 'food', 'fish', 'scrap']).optional(),
    want: z.enum(['wood', 'stone', 'food', 'fish', 'scrap']).optional(),
    ticks: z.number().int().min(1).max(72).optional(),
    tonight: z.boolean().optional(),
  })
  .strip()
  .refine((s) => s.type !== 'walk_to' || !!s.region)
  .refine(
    (s) =>
      !['trade_with', 'talk_to', 'avoid'].includes(s.type) ||
      names.some((n) => n.toLowerCase() === s.npc?.toLowerCase()),
  )
  .refine((s) => s.type !== 'trade_with' || (!!s.give && !!s.want));
export function totalCost() {
  try {
    return fs
      .readFileSync(file, 'utf8')
      .trim()
      .split('\n')
      .filter(Boolean)
      .reduce((s, l) => s + (JSON.parse(l).cost || 0), 0);
  } catch {
    return 0;
  }
}
let busy = Promise.resolve();
const SKILL_PROMPT = `Convert a player's description of a reusable skill for the game character Bosse into JSON {"name":string,"when":[{"k":"food|wood|stone|scrap|hunger|energy|hp|walls","op":"<|>","v":number} or {"k":"time","v":"day|night"}],"steps":[{"type":..., "repeat":1-6}]}. Allowed step types: walk_to(region: cabin/forest/lake/mountain/town/meadow), chop_wood, mine_stone, fish, scavenge, build_wall, repair_wall, craft_axe, upgrade_cabin, store_items, eat, sleep, wait, guard_cabin, trade_with(npc Viktor/Mira/Grim/Sten, give fish/food/wood/stone/scrap, want same), talk_to(npc), steal_from(npc). "return"/"go home" means walk_to cabin. At most 3 conditions and 12 steps. Use only what the player said; do not invent steps. If the description cannot be expressed, return {"error":"reason"}.`;
const NIGHT_PROMPT = `Convert a player's night-watch instruction for the game character Bosse into JSON {"side":"north|east|south|west|null","fleeAt":number|null}. side = which side of the cabin Bosse should guard (null if none or just 'the cabin'). fleeAt = flee to the forest if at least this many raiders come (null = never flee). Use only what the player said. If it is not a night plan return {"error":"reason"}.`;
async function call(purpose, text) {
  if (process.env.LLM_DISABLED === '1' || !process.env.OPENAI_API_KEY) return null;
  let task = busy.then(async () => {
    fs.mkdirSync('data', { recursive: true });
    let lock = 'data/.llm-lock',
      fd;
    for (let i = 0; i < 200; i++) {
      try {
        fd = fs.openSync(lock, 'wx');
        break;
      } catch {
        try {
          if (Date.now() - fs.statSync(lock).mtimeMs > 120000) fs.unlinkSync(lock);
        } catch {}
        await new Promise((r) => setTimeout(r, 50));
      }
    }
    if (fd === undefined) return null;
    try {
      let cap = Math.min(1, Math.max(0, Number(process.env.LLM_BUDGET_USD ?? 1) || 0)); // Reserve for input and full output before calling.
      let reserve = ((Buffer.byteLength(text, 'utf8') + 1500) * 0.15) / 1e6 + (400 * 0.6) / 1e6;
      if (process.env.LLM_DISABLED === '1' || !process.env.OPENAI_API_KEY || totalCost() + reserve > cap)
        return null;
      try {
        let res = await fetch('https://api.openai.com/v1/chat/completions', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${process.env.OPENAI_API_KEY}`,
          },
          body: JSON.stringify({
            model: 'gpt-4o-mini',
            response_format: { type: 'json_object' },
            max_tokens: purpose === 'order' ? 300 : 450,
            temperature: purpose === 'report' ? 0.5 : 0.3,
            messages: [
              {
                role: 'system',
                content:
                  purpose === 'nightplan'
                    ? NIGHT_PROMPT
                    : purpose === 'skill'
                    ? SKILL_PROMPT
                    : purpose === 'order'
                    ? `Convert a game order into JSON {"plan":[{"type":..., ...}],"rules":{"avoid":[],"trust":{}}}. Allowed types: walk_to(region cabin/forest/lake/mountain/town/meadow), chop_wood, mine_stone, fish, scavenge, build_wall, store_items, eat, sleep, trade_with(npc,give,want), talk_to(npc), guard_cabin(ticks 1-72, tonight boolean), avoid(npc), hide, wait, craft_axe, repair_wall, upgrade_cabin, pay_tribute. Rules may include curfew boolean and keepFood number. Return only explicitly changed rules. Resources wood, stone, food, fish, scrap. NPCs Viktor, Mira, Grim, Sten. Use only these. Understand Swedish orders: hugg ved, bygg mur, fiska, handla med, vakta stugan, lita inte på, gå aldrig ut på natten, prata med, betala skatt. Actions automatically travel to their location. Never invent game events.`
                    : `Write JSON {"lines":[{"fact":0,"text":"..."}]} in English, one line per supplied fact, preserving its id and order. Bosse speaks in first person: gruff, friendly, short and lively. Vary phrasing; a brief harmless aside is welcome. Keep the event words, named participants and quantities in their original order, and keep the original stated reason. Use a causal phrase such as because, since, or thanks to. When the fact already contains a reason, keep that reason; otherwise use the supplied because. Do not substitute pronouns for named participants. You may add a short aside using ordinary interjections. Use only facts in that line; invent no people, objects, actions, motives, quantities or locations. Never mention coordinates, ticks or dates.`
              },
              { role: 'user', content: text },
            ],
          }),
        });
        if (!res.ok) {
          fs.mkdirSync('data', { recursive: true });
          fs.appendFileSync(
            file,
            JSON.stringify({
              time: new Date().toISOString(),
              purpose,
              tokens_in: 0,
              tokens_out: 0,
              cost: 0,
              status: res.status,
            }) + '\n',
          );
          return null;
        }
        let j = await res.json(),
          u = j.usage || {},
          cost = ((u.prompt_tokens || 0) * 0.15 + (u.completion_tokens || 0) * 0.6) / 1e6;
        fs.mkdirSync('data', { recursive: true });
        fs.appendFileSync(
          file,
          JSON.stringify({
            time: new Date().toISOString(),
            purpose,
            tokens_in: u.prompt_tokens || 0,
            tokens_out: u.completion_tokens || 0,
            cost,
          }) + '\n',
        );
        return JSON.parse(j.choices[0].message.content);
      } catch {
        fs.mkdirSync('data', { recursive: true });
        fs.appendFileSync(
          file,
          JSON.stringify({
            time: new Date().toISOString(),
            purpose,
            tokens_in: 0,
            tokens_out: 0,
            cost: 0,
            status: 'error',
          }) + '\n',
        );
        return null;
      }
    } finally {
      fs.closeSync(fd);
      try {
        fs.unlinkSync(lock);
      } catch {}
    }
  });
  busy = task.catch(() => null);
  return task;
}
export function fallbackOrder(text) {
  let t = text.toLowerCase(),
    plan = [],
    rules = { avoid: [], trust: {} };
  let npc =
    names.slice(1).find((n) => t.includes(n.toLowerCase())) ||
    (/lake|guy by the lake|sjön|sjon|killen vid sj/.test(t) ? 'Viktor' : null);
  if (/don.t trust|do not trust|avoid|lita inte på/.test(t) && npc) {
    rules.trust[npc.toLowerCase()] = 'low';
    if (/avoid/.test(t)) rules.avoid.push(npc);
  }
  if (/never go out at night|stay (?:in|inside|home) at night|gå aldrig ut på natten/.test(t))
    rules.curfew = true;
  if (/(?:allow|can|may) go out at night|no curfew/.test(t)) rules.curfew = false;
  let keep = t.match(/(?:always )?keep (\d+) food/);
  if (keep) rules.keepFood = Number(keep[1]);
  if (npc && /trust .*again|trust .* now/.test(t)) {
    rules.trust[npc.toLowerCase()] = 'normal';
    rules.unavoid = [npc];
  }
  if (/craft.*axe/.test(t)) plan.push({ type: 'craft_axe' });
  if (/repair.*wall/.test(t)) plan.push({ type: 'repair_wall' });
  if (/upgrade|lock|chest/.test(t)) plan.push({ type: 'upgrade_cabin' });
  if (/pay.*tribute|give in|betala skatt/.test(t)) plan.push({ type: 'pay_tribute' });
  if (/talk|prata med/.test(t) && npc) plan.push({ type: 'talk_to', npc });
  if (/wood|chop|hugg.*ved/.test(t) && !/save the wood|keep the wood|spara/.test(t)) plan.push({ type: 'chop_wood' });
  if (/\b(store|stash|deposit|put away|unload)\b|lagra/.test(t) && !/storm/.test(t)) plan.push({ type: 'store_items' });
  if (/(go|head|walk|return|get) (back )?(home|to the cabin)|come home|gå hem/.test(t)) plan.push({ type: 'walk_to', region: 'cabin' });
  if (/fish|fiska|(?:collect|gather|get|find|forage for) (?:some )?food/.test(t)) {
    plan.push({ type: 'fish' });
    if (/trade|handla|ta affären/.test(t)) plan.push({ type: 'fish' });
  }
  if (/scavenge|leta|skrot|plundra/.test(t)) plan.push({ type: 'scavenge' });
  if (/mine|stone|bryt|sten(?!\b)|gruva|bryta/.test(t) && !/trade|handla|prata/.test(t))
    plan.push({ type: 'mine_stone' });
  if (/wall|build|bygg.*mur/.test(t) && !/repair|upgrade/.test(t)) plan.push({ type: 'build_wall' });
  if (/trade|handla|ta affären/.test(t))
    plan.push({
      type: 'trade_with',
      npc: npc || 'Viktor',
      give: t.includes('fish') ? 'fish' : 'wood',
      want: t.includes('stone') ? 'stone' : 'food',
    });
  if (/guard|vakta/.test(t))
    plan.push({
      type: 'guard_cabin',
      ticks: /night|tonight|natten/.test(t) ? 60 : 6,
      tonight: /night|tonight|natten/.test(t),
    });
  if (/\beat\b|\bmeal\b/.test(t)) plan.push({ type: 'eat' });
  if (/sleep|\brest\b|\bnap\b/.test(t)) plan.push({ type: 'sleep' });
  if (/\b(wait|hold on|do nothing|stay put|relax)\b/.test(t)) plan.push({ type: 'wait' });
  // collapse consecutive identical steps ("chop wood and chop wood")
  plan = plan.filter((s, i) => !(i && JSON.stringify(s) === JSON.stringify(plan[i - 1])));
  const understood =
    plan.length || rules.avoid.length || Object.keys(rules.trust).length || rules.curfew !== undefined || rules.keepFood !== undefined;
  // Nothing recognised: say so (world.js replies honestly) instead of silently queueing a wait.
  return understood ? { plan, rules } : { plan, rules, unknown: true };
}
export async function llmNightPlan(text) {
  const r = await call('nightplan', text);
  return r && !r.error && ('side' in r || 'fleeAt' in r) ? r : null;
}
export async function llmSkill(text) {
  const r = await call('skill', text);
  return r && !r.error && Array.isArray(r.steps) ? r : null;
}
export async function parseOrder(text) {
  let result = await call('order', text),
    fallback = fallbackOrder(text);
  if (!result || !Array.isArray(result.plan)) {
    fs.appendFileSync(
      file,
      JSON.stringify({
        time: new Date().toISOString(),
        purpose: 'order_fallback',
        reason: result ? 'missing_plan' : 'call_unavailable',
      }) + '\n',
    );
    return { ...fallback, source: 'fallback' };
  }
  if (/guard.*(tonight|night)/i.test(text))
    for (const step of result.plan)
      if (step.type === 'guard_cabin') {
        step.tonight = true;
        step.ticks = 60;
      }
  if (/don.t trust|do not trust|lita inte/.test(text.toLowerCase())) {
    let f = fallbackOrder(text);
    result.rules = f.rules;
  }
  let plan = result.plan.slice(0, 20).flatMap((s) => {
    let p = stepSchema.safeParse(s);
    return p.success ? [p.data] : [];
  });
  plan = plan.filter((s, i) => !(s.type === 'walk_to' && plan[i + 1]?.type === 'trade_with'));
  let rules = { avoid: [], trust: {} };
  for (let n of result.rules?.avoid || [])
    if (typeof n === 'string' && names.some((x) => x.toLowerCase() === n.toLowerCase())) rules.avoid.push(n);
  for (let [n, v] of Object.entries(result.rules?.trust || {}))
    if (names.some((x) => x.toLowerCase() === n.toLowerCase()) && ['low', 'normal', 'high'].includes(v))
      rules.trust[n.toLowerCase()] = v;
  Object.assign(rules, fallback.rules, {
    trust: { ...rules.trust, ...fallback.rules.trust },
    avoid: [...new Set([...rules.avoid, ...fallback.rules.avoid])],
  });
  if (
    !plan.length &&
    !rules.avoid.length &&
    !Object.keys(rules.trust).length &&
    rules.curfew === undefined &&
    rules.keepFood === undefined
  ) {
    fs.appendFileSync(
      file,
      JSON.stringify({
        time: new Date().toISOString(),
        purpose: 'order_fallback',
        reason: 'invalid_or_empty_plan',
        step_types: result.plan.map((s) => s.type),
      }) + '\n',
    );
    return { ...fallback, source: 'fallback' };
  }
  return { plan, rules, source: 'llm' };
}
// Deliberately conservative vocabulary: unsupported content words fail closed.
const normalize = (s) => String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const words = (s) => normalize(s).match(/[a-z]+|\d+/g) || [];
const stem = (w) => w.replace(/(ies|ing|ied|ed|es|s)$/, (m) => ({ies:'y',ied:'y',ing:'',ed:'',es:'',s:''})[m]);
const numberWords = { zero:0, one:1, two:2, three:3, four:4, five:5, six:6, seven:7, eight:8, nine:9, ten:10, eleven:11, twelve:12, a:1, an:1 };
const filler = new Set(`i me my mine we us our you your he him his she her hers they them their it its the a an and but so well just rather quite really now then there here this that these those was were is are am be been being have has had do does did got get getting made make would could should will can may might oh aye reckon right good old dear honestly frankly still again though indeed only even much very not no never because since as thanks to for of in on at by with from into up out down over under after before while when if than enough too all each any some more less first friendly gruff well phew whew ha guess looks like seems turns turns out`.split(' '));
const synonyms = [ ['stole','steal','stolen','stole','took','take','taken'], ['defended','defend','guarded','guard','protected','protect'], ['cabin','hut','home'], ['food','provisions'], ['gave','give','given'], ['came','come','arrived','arrive'], ['traded','trade'], ['raid','raiders','attack','attacked'], ['because','since'], ['helped','help'], ['goods','wares'] ];
function equivalent(word, allowed) {
  const root = stem(word);
  return allowed.some((x) => stem(x) === root || synonyms.some((group) => group.includes(word) && group.includes(x)));
}
export function reportValidation(text, fact) {
  if (typeof text !== 'string' || !text.trim()) return 'empty';
  if (/\b(?:tick|coordinates?|coords?)\b|\b[xy]\s*[:=]|\b\d+\s*[,;]\s*\d+\b/i.test(text)) return 'coordinates_or_tick';
  const data = typeof fact === 'string' ? {text:fact, because:fact} : fact;
  const source = `${data.text || ''} ${typeof data.because === 'string' ? data.because : data.because?.text || data.because?.what || ''}`;
  const allowed = words(source), output = words(text);
  const allowedNumbers = new Set(allowed.filter(w => /^\d+$/.test(w) || (w in numberWords && !['a','an'].includes(w))).map(w => String(numberWords[w] ?? Number(w))));
  for (const w of output) if (/^\d+$/.test(w) || (w in numberWords && !['a','an'].includes(w))) {
    if (!allowedNumbers.has(String(numberWords[w] ?? Number(w)))) return 'number';
  }
  const causal = /\b(because(?: of)?|since|thanks to|due to|as a result of)\b/i;
  if (data.because && !causal.test(text)) return 'missing_cause';
  // Require the reason clause to contain only grounded words, and overlap the reason.
  const clause = text.split(causal).slice(2).join(' ');
  const sourceCause = (data.text || '').split(causal).slice(2).join(' ');
  const causeAllowed = words(`${sourceCause} ${typeof data.because === 'string' ? data.because : data.because?.text || data.because?.what || ''}`);
  for (const w of words(clause)) if (!filler.has(w) && !(w in numberWords) && !/^\d+$/.test(w) && !equivalent(w, causeAllowed)) return 'cause';
  const eventPart = text.split(causal)[0];
  const sourceEvent = (data.text || '').split(causal)[0];
  const mentioned = (s) => words(s).filter(w => names.slice(1).map(normalize).includes(w));
  if (JSON.stringify(mentioned(eventPart)) !== JSON.stringify(mentioned(sourceEvent))) return 'entities';
  const nums = (s) => words(s).filter(w => /^\d+$/.test(w) || (w in numberWords && !['a','an'].includes(w))).map(w => String(numberWords[w] ?? Number(w)));
  if (JSON.stringify(nums(eventPart)) !== JSON.stringify(nums(sourceEvent))) return 'number';
  const reason = words(`${sourceCause} ${typeof data.because === 'string' ? data.because : data.because?.text || data.because?.what || ''}`);
  const reasonCore = reason.filter(w => !filler.has(w) && !/^\d+$/.test(w));
  if (data.because && reasonCore.length && !words(clause).some(w => equivalent(w, reasonCore))) return 'cause';
  const core = (s) => words(s).filter(w => !filler.has(w) && !/^\d+$/.test(w) && !(w in numberWords));
  const eventCore = core(sourceEvent), outputCore = core(eventPart);
  // Preserve the order of the substantive event terms, so reversing the actor
  // and recipient or changing a state claim cannot pass as a paraphrase.
  if (outputCore.length !== eventCore.length || outputCore.some((w, i) => !equivalent(w, [eventCore[i]]))) return 'event';
  for (const w of output) {
    if (/^\d+$/.test(w) || w in numberWords || filler.has(w) || equivalent(w, allowed)) continue;
    return 'unsupported_word';
  }
  // Negation cannot be introduced or removed: it reverses state and causal claims.
  if (/\b(not|never|no)\b/i.test(text) !== /\b(not|never|no)\b/i.test(source)) return 'negation';
  return null;
}
export function validReport(text, fact) { return reportValidation(text, fact) === null; }
export let reportDiagnostics = [];
// Novelty (issue D): a line that already ran in a recent report loses ranking to something the player has not read.
const lineKey = (e) => String(e.text || e.sv || '').toLowerCase().replace(/day \d+ \d\d:\d\d/g, 'day').replace(/\d+/g, '#');
const SEEN_TTL = 432; // three in-game days
export async function report(events, limit = 4, ctx = {}) {
  reportDiagnostics = [];
  const seen = ctx.seen || {}, now = ctx.tick ?? 0;
  const novelty = (e) => { const s = seen[lineKey(e)]; return s && now - s.tick <= SEEN_TTL ? s.n : 0; };
  const rank = { death: 8, decision: 7, winter: 6, plan: 6, forecast: 0, caravan: 5, raid: 4, theft: 4, thread: 3, goal: 3, skill: 3, consequence: 3, trait: 1 };
  const seenText = new Set();
  const candidates = mergeSkillEvents(events).filter((e) => {
    const t = e.text || e.sv;
    if (!t || !e.because || e.kind === 'skillfail' || seenText.has(t)) return false;
    seenText.add(t);
    return true;
  });
  // short report: the 4 most meaningful moments, shown in time order
  const notable = candidates
    .map((e, i) => ({ e, i, r: (rank[e.kind] ?? 2) * 3 - Math.min(novelty(e), 4) * 4 }))
    .sort((a, b) => b.r - a.r || b.i - a.i)
    .filter((x, i, all) => all.findIndex((y) => lineKey(y.e) === lineKey(x.e)) === i) // one line per phrasing
    .slice(0, limit)
    .sort((a, b) => a.i - b.i)
    .map((x) => x.e);
  for (const e of notable) {
    const k = lineKey(e);
    seen[k] = { n: novelty(e) + 1, tick: now };
  }
  const facts = notable.map((e, id) => ({ id, text: e.text || e.sv, because: typeof e.because === 'string' ? e.because : e.because?.text || e.because?.what || '', kind: e.kind === 'theft' || /stole|theft/i.test(e.what || '') ? 'theft' : e.kind || 'good', tick: e.tick, where: e.where }));
  const lines = facts.map((f) => ({ text: f.text, because: f.because, kind: ['raid','theft','good','thread','caravan','plan','winter','death','decision'].includes(f.kind) ? f.kind : 'good', source: 'template', tick: f.tick, where: f.where }));
  if (!lines.length) lines.push({text: 'Things were quiet because no notable events were recorded.', because: 'no notable events were recorded', kind:'quiet', source:'template'});
  const exact = ['plan', 'winter', 'death', 'decision'];
  const llmFacts = facts.filter((f) => !exact.includes(f.kind));
  const result = llmFacts.length ? await call('report', JSON.stringify({facts: llmFacts.map(({id,text,because,kind}) => ({id,text,because,kind}))})) : null;
  for (const f of facts) {
    if (exact.includes(f.kind)) continue; // plan, winter and death lines stay plain and exact
    const matches = (Array.isArray(result?.lines) ? result.lines : []).filter(x => x && x.fact === f.id);
    const reason = matches.length === 1 ? reportValidation(matches[0].text, f) : 'missing_or_duplicate';
    reportDiagnostics.push({fact:f, text:matches[0]?.text, reason});
    if (!reason) { lines[f.id].text = matches[0].text; lines[f.id].source = 'llm'; }
  }
  const priority = {caravan:5, raid:4, theft:3, thread:2};
  const moments = [...facts].filter(f => f.where && f.tick !== undefined).sort((a,b) => (priority[b.kind] || 0) - (priority[a.kind] || 0) || b.tick - a.tick).slice(0,3).sort((a,b) => a.tick-b.tick).map(f => ({tick:f.tick,where:f.where,label:f.text}));
  return {report:lines.map(x => x.text).join('\n'), lines, count:events.length, source:lines.some(x => x.source === 'llm') ? 'llm' : 'template', notable:notable.map(e => e.text || e.sv), moments};
}

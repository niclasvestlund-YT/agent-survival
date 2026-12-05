import fs from 'node:fs';
import { z } from 'zod';
import { clock } from './sim.js';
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
async function call(purpose, text) {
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
      let reserve = ((Buffer.byteLength(text, 'utf8') + 1500) * 0.15) / 1e6 + (300 * 0.6) / 1e6;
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
            max_tokens: 300,
            temperature: 0.3,
            messages: [
              {
                role: 'system',
                content:
                  purpose === 'order'
                    ? `Convert a game order into JSON {"plan":[{"type":..., ...}],"rules":{"avoid":[],"trust":{}}}. Allowed types: walk_to(region cabin/forest/lake/mountain/town/meadow), chop_wood, mine_stone, fish, scavenge, build_wall, store_items, eat, sleep, trade_with(npc,give,want), talk_to(npc), guard_cabin(ticks 1-72, tonight boolean), avoid(npc), hide, wait, craft_axe, repair_wall, upgrade_cabin, pay_tribute. Rules may include curfew boolean and keepFood number. Return only explicitly changed rules. Resources wood, stone, food, fish, scrap. NPCs Viktor, Mira, Grim, Sten. Use only these. Understand Swedish orders: hugg ved, bygg mur, fiska, handla med, vakta stugan, lita inte på, gå aldrig ut på natten, prata med, betala skatt. Actions automatically travel to their location. Never invent game events.`
                    : `Skriv JSON {"lines":["..."]} på svenska i Bosses kärva, vänliga röst. En mening per faktarad, samma ordning. Använd enbart ord och uppgifter från respektive faktarad, lägg inte till händelser, saker, namn, siffror eller koordinater.`,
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
  if (/wood|chop|hugg.*ved/.test(t)) {
    plan.push({ type: 'chop_wood' }, { type: 'chop_wood' });
  }
  if (/fish|fiska/.test(t)) {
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
  if (/eat/.test(t)) plan.push({ type: 'eat' });
  if (/sleep/.test(t)) plan.push({ type: 'sleep' });
  if (
    !plan.length &&
    !rules.avoid.length &&
    !Object.keys(rules.trust).length &&
    rules.curfew === undefined &&
    rules.keepFood === undefined
  )
    plan.push({ type: 'wait' });
  return { plan, rules };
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
export function validReport(text, fact) {
  if (typeof text !== 'string' || !text.trim() || /\d+\s*,\s*\d+|[xy]\s*[:=]/i.test(text)) return false;
  let words = (x) => x.toLocaleLowerCase('sv').match(/[a-zåäö]+|\d+/g) || [];
  let allowed = new Set(words(typeof fact === 'string' ? fact : JSON.stringify(fact)));
  let filler = new Set(
    'jag mig min mitt mina vi oss vår vårt våra du dig din ditt dina och men så ju nog väl minsann det den de en ett är var blev har hade fick gav tog för att eftersom som på i av till med om från inför inte bara lite då nu där här denna detta än igen därmed'.split(
      ' ',
    ),
  );
  let output = words(text),
    original = words(typeof fact === 'string' ? fact : JSON.stringify(fact));
  if (!output.every((x) => allowed.has(x) || filler.has(x))) return false;
  let core = (x) => x.filter((w) => !filler.has(w) || ['inte', 'eftersom', 'för'].includes(w));
  return JSON.stringify(core(output)) === JSON.stringify(core(original));
}
export async function report(events) {
  let notable = events.filter((e) => e.sv && e.because).slice(-4);
  let lines = notable.map((e) => ({
    text: e.sv,
    because: typeof e.because === 'string' ? e.because : e.because?.what || '',
    kind: ['raid', 'theft', 'good', 'thread', 'caravan'].includes(e.kind)
      ? e.kind
      : e.what?.includes('stole')
        ? 'theft'
        : 'good',
    source: 'template',
  }));
  if (!lines.length)
    lines.push({
      text: 'Det var lugnt eftersom ingen angrep stugan under tiden.',
      because: 'inga angrepp registrerades',
      kind: 'quiet',
      source: 'template',
    });
  if (lines.length < 2)
    lines.push({
      text: 'Jag höll koll på förrådet inför karavanen eftersom det är vårt mål.',
      because: 'karavanens mål',
      kind: 'quiet',
      source: 'template',
    });
  let facts = lines.map((x) => x.text);
  let result = await call('report', JSON.stringify({ facts }));
  if (Array.isArray(result?.lines) && result.lines.length === lines.length)
    for (let i = 0; i < lines.length; i++)
      if (validReport(result.lines[i], facts[i])) {
        lines[i].text = result.lines[i];
        lines[i].source = 'llm';
      }
  return {
    report: lines.map((x) => x.text).join('\n'),
    lines,
    count: events.length,
    source: lines.some((x) => x.source === 'llm') ? 'llm' : 'template',
    notable: notable.map((e) => e.sv),
  };
}

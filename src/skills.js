// Skills = data: name + trigger conditions + steps from the allowed action list.
// Rules in sim.js stay the source of truth: this module only validates, parses, describes and scores skills.
// Pure functions, no world mutation, no imports from sim.js.

export const REGIONS = ['cabin', 'forest', 'lake', 'mountain', 'town', 'meadow'];
export const NPCS = ['Viktor', 'Mira', 'Grim', 'Sten'];
export const STEP_TYPES = [
  'walk_to',
  'chop_wood',
  'mine_stone',
  'fish',
  'scavenge',
  'build_wall',
  'repair_wall',
  'craft_axe',
  'upgrade_cabin',
  'store_items',
  'eat',
  'sleep',
  'wait',
  'guard_cabin',
  'trade_with',
  'talk_to',
  'steal_from',
];
export const TRIGGER_KEYS = ['food', 'wood', 'stone', 'scrap', 'hunger', 'energy', 'hp', 'walls', 'time'];
export const MAX_SKILLS = 8;
export const MAX_STEPS = 12;
const LEVEL_AT = [0, 3, 7, 12, 20]; // uses needed for level 1..5

// Which path (kind of person) a step belongs to.
const PATH_OF = {
  steal_from: 'thief',
  trade_with: 'trader',
  talk_to: 'trader',
  build_wall: 'builder',
  repair_wall: 'builder',
  upgrade_cabin: 'builder',
  craft_axe: 'builder',
  fish: 'angler',
  chop_wood: 'gatherer',
  mine_stone: 'gatherer',
  scavenge: 'gatherer',
};
const PATH_WEIGHT = { thief: 3, trader: 2, builder: 1.5, angler: 1.2, gatherer: 1 };
export const PATH_TITLES = {
  thief: 'the Thief',
  trader: 'the Trader',
  builder: 'the Builder',
  angler: 'the Angler',
  gatherer: 'the Scavenger',
};

export const pathOf = (steps) => {
  const score = {};
  for (const s of steps)
    if (PATH_OF[s.type]) score[PATH_OF[s.type]] = (score[PATH_OF[s.type]] || 0) + PATH_WEIGHT[PATH_OF[s.type]];
  return Object.entries(score).sort((a, b) => b[1] - a[1])[0]?.[0] || 'gatherer';
};

export const levelFor = (uses) => LEVEL_AT.filter((n) => uses >= n).length;
export const successChance = (level) => Math.min(0.97, 0.55 + 0.1 * level);

const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const normNpc = (n) => NPCS.find((x) => x.toLowerCase() === String(n || '').toLowerCase());

// ---------- validation ----------
export function validateTrigger(raw) {
  const errors = [];
  const out = [];
  for (const c of Array.isArray(raw) ? raw : []) {
    if (!c || !TRIGGER_KEYS.includes(c.k)) {
      errors.push(`unknown trigger "${c?.k}"`);
      continue;
    }
    if (c.k === 'time') {
      if (!['day', 'night'].includes(c.v)) errors.push('time must be day or night');
      else out.push({ k: 'time', op: '=', v: c.v });
      continue;
    }
    const v = Number(c.v);
    if (!['<', '>'].includes(c.op) || !Number.isFinite(v) || v < 0 || v > 100)
      errors.push(`bad condition on ${c.k}`);
    else out.push({ k: c.k, op: c.op, v: Math.round(v) });
  }
  if (out.length > 3) errors.push('at most 3 trigger conditions');
  return { trigger: out.slice(0, 3), errors };
}

export function validateStep(raw) {
  if (!raw || !STEP_TYPES.includes(raw.type)) return { error: `"${raw?.type}" is not an action Bosse knows` };
  const s = { type: raw.type };
  if (raw.type === 'walk_to') {
    if (!REGIONS.includes(raw.region)) return { error: `unknown place "${raw.region}"` };
    s.region = raw.region;
  }
  if (['trade_with', 'talk_to', 'steal_from'].includes(raw.type)) {
    const npc = normNpc(raw.npc);
    if (!npc) return { error: `unknown person "${raw.npc}"` };
    s.npc = npc;
    if (raw.type === 'trade_with') {
      const goods = ['fish', 'food', 'wood', 'stone', 'scrap'];
      s.give = goods.includes(raw.give) ? raw.give : 'fish';
      s.want = goods.includes(raw.want) ? raw.want : 'food';
    }
  }
  if (raw.type === 'guard_cabin') s.ticks = Math.max(1, Math.min(12, Number(raw.ticks) || 6));
  return { step: s };
}

/** raw: {name, when:[{k,op,v}], steps:[{type,...,repeat?}], cooldown?} */
export function validateSkill(raw, existing = []) {
  const errors = [];
  if (!raw || typeof raw !== 'object') return { ok: false, errors: ['no skill given'] };
  const name = String(raw.name || '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 40);
  if (name.length < 2) errors.push('skill needs a name');
  const taken = existing.find((s) => s.name.toLowerCase() === name.toLowerCase());
  const { trigger, errors: te } = validateTrigger(raw.when || raw.trigger || []);
  errors.push(...te);
  const steps = [];
  for (const r of Array.isArray(raw.steps) ? raw.steps : []) {
    const { step, error } = validateStep(r);
    if (error) {
      errors.push(error);
      continue;
    }
    const repeat = Math.max(1, Math.min(6, Math.round(Number(r.repeat) || 1)));
    for (let i = 0; i < repeat; i++) steps.push({ ...step });
  }
  if (!steps.length) errors.push('skill needs at least one step');
  if (steps.length > MAX_STEPS) errors.push(`at most ${MAX_STEPS} steps`);
  if (!taken && existing.length >= MAX_SKILLS)
    errors.push(`Bosse can only keep ${MAX_SKILLS} skills; forget one first`);
  if (errors.length) return { ok: false, errors };
  const cooldown = Math.max(6, Math.min(144, Math.round(Number(raw.cooldown) || 12)));
  return {
    ok: true,
    errors: [],
    replaces: taken?.id,
    skill: { name, trigger, steps, cooldown, path: pathOf(steps) },
  };
}

// ---------- plain-words fallback parser (regex) ----------
const NUM = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, once: 1, twice: 2 };
const num = (s) => (s === undefined ? undefined : Number(s) || NUM[String(s).toLowerCase()]);
const KEY = { food: 'food', wood: 'wood', stone: 'stone', scrap: 'scrap', hunger: 'hunger', energy: 'energy', health: 'hp', hp: 'hp', wall: 'walls', walls: 'walls' };
const RES = '(food|wood|stone|scrap|hunger|energy|health|hp|walls?)';
const LT = '(?:<|below|under|less than|lower than|drops? below|runs? low|falls? below)';
const GT = '(?:>|above|over|more than|at least|higher than|exceeds?)';

export function parseTrigger(text) {
  const t = String(text || '').toLowerCase();
  const out = [];
  for (const m of t.matchAll(new RegExp(`${RES}\\s*(?:is |are |gets |drops |falls )?${LT}\\s*(\\d+)`, 'g')))
    out.push({ k: KEY[m[1]], op: '<', v: Number(m[2]) });
  for (const m of t.matchAll(new RegExp(`${RES}\\s*(?:is |are |gets |rises )?${GT}\\s*(\\d+)`, 'g')))
    out.push({ k: KEY[m[1]], op: '>', v: Number(m[2]) });
  for (const m of t.matchAll(/(?:low on|short of|out of)\s+(food|wood|stone|scrap)/g))
    out.push({ k: m[1], op: '<', v: 3 });
  if (/\b(?:day|daytime|daylight|during the day|in the day)\b/.test(t) && !/\bday \d/.test(t))
    out.push({ k: 'time', v: 'day' });
  else if (/\b(?:at night|nighttime|night time|after dark|night|when dark)\b/.test(t))
    out.push({ k: 'time', v: 'night' });
  const seen = new Set();
  return out.filter((c) => {
    const key = c.k + c.op + c.v;
    return seen.has(key) ? false : (seen.add(key), true);
  });
}

const REGION_WORDS = {
  cabin: /cabin|home|camp/,
  forest: /forest|woods/,
  lake: /lake|shore|pier/,
  mountain: /mountain|quarry|cliff/,
  town: /town|ruins|village/,
  meadow: /meadow|field/,
};
const regionIn = (s) => Object.keys(REGION_WORDS).find((r) => REGION_WORDS[r].test(s));
const npcIn = (s) => NPCS.find((n) => new RegExp(`\\b${n}\\b`, 'i').test(s));
const VERBS = 'go|walk|head|fish|chop|mine|scav|build|repair|craft|steal|trade|talk|eat|sleep|return|store|guard|sneak|haggle|pickpocket|swap|rest|wait|stash';

export function parseSteps(text) {
  const parts = String(text || '')
    .toLowerCase()
    .split(new RegExp(`,|;|\\bthen\\b|\\band\\b(?=\\s+(?:${VERBS}))`))
    .map((p) => p.trim())
    .filter(Boolean);
  const steps = [];
  for (const p of parts) {
    const rep =
      num((p.match(/(?:x|×)\s*(\d+)/) || [])[1]) ||
      num((p.match(/\b(\d+|one|two|three|four|five|six|once|twice)\s*(?:times|x)\b/) || [])[1]) ||
      num((p.match(/\b(once|twice)\b/) || [])[1]) ||
      1;
    const push = (s) => steps.push({ ...s, repeat: rep });
    if (/\b(?:steal|pickpocket|rob|swipe|sneak)\b/.test(p)) push({ type: 'steal_from', npc: npcIn(p) || 'Viktor' });
    else if (/\b(?:return|go home|head home|back home|back to (?:the )?(?:cabin|camp|base)|come home|go back)\b/.test(p))
      steps.push({ type: 'walk_to', region: 'cabin' });
    else if (/\b(?:walk|go|head|travel|run|move)\b/.test(p) && regionIn(p))
      steps.push({ type: 'walk_to', region: regionIn(p) });
    else if (/\b(?:fish|fishing|angle|cast)\b/.test(p)) push({ type: 'fish' });
    else if (/\b(?:chop|cut wood|cut trees|fell)\b/.test(p)) push({ type: 'chop_wood' });
    else if (/\b(?:mine|quarry|dig stone|break stone)\b/.test(p)) push({ type: 'mine_stone' });
    else if (/\b(?:scavenge|loot|search|forage)\b/.test(p)) push({ type: 'scavenge' });
    else if (/\b(?:repair|fix)\b.*\bwall/.test(p)) push({ type: 'repair_wall' });
    else if (/\b(?:build|raise)\b.*\bwall|\bwall\b/.test(p)) push({ type: 'build_wall' });
    else if (/\bcraft\b|\baxe\b/.test(p)) push({ type: 'craft_axe' });
    else if (/\bupgrade\b/.test(p)) push({ type: 'upgrade_cabin' });
    else if (/\b(?:store|stash|deposit|drop off|put away)\b/.test(p)) steps.push({ type: 'store_items' });
    else if (/\b(?:trade|haggle|barter|swap|buy|sell)\b/.test(p)) {
      const g = '(fish|food|wood|stone|scrap)';
      const give = (p.match(new RegExp(`(?:give|offer|sell|swap)\\s+(?:a few |some |\\d+ )?${g}`)) || [])[1];
      const want = (p.match(new RegExp(`(?:want|get|for|buy)\\s+(?:a few |some |\\d+ )?${g}`)) || [])[1];
      push({
        type: 'trade_with',
        npc: npcIn(p) || 'Viktor',
        give: give || 'fish',
        want: want && want !== give ? want : give === 'food' ? 'fish' : 'food',
      });
    } else if (/\b(?:talk|chat|speak|visit|greet)\b/.test(p)) push({ type: 'talk_to', npc: npcIn(p) || 'Sten' });
    else if (/\beat\b|\bmeal\b/.test(p)) steps.push({ type: 'eat' });
    else if (/\b(?:sleep|rest|nap)\b/.test(p)) steps.push({ type: 'sleep' });
    else if (/\b(?:guard|watch|patrol)\b/.test(p)) push({ type: 'guard_cabin' });
    else if (/\bwait\b/.test(p)) steps.push({ type: 'wait' });
  }
  return steps;
}

/**
 * "Lake fishing: when food < 3 and it's day, walk to lake, fish x3, return"
 * "Sneak thief: at night, go to the lake, steal from Viktor, return home"
 */
export function parseSkillText(text) {
  const t = String(text || '')
    .trim()
    .replace(/^teach (?:bosse )?(?:the |a )?(?:skill )?/i, '');
  let name = '';
  let rest = t;
  const colon = t.match(/^([^:]{2,40}):\s*(.+)$/s);
  if (colon) {
    name = colon[1].trim();
    rest = colon[2];
  }
  let when = '';
  const wm = rest.match(/^\s*(?:whenever|when|if|once)\s+(.+?)(?:,\s*|\s+then\s+)(.+)$/is);
  if (wm) {
    when = wm[1];
    rest = wm[2];
  } else {
    const nm = rest.match(/^\s*(at night|during the day|in the day|after dark)\s*,?\s*(.+)$/is);
    if (nm) {
      when = nm[1];
      rest = nm[2];
    }
  }
  const steps = parseSteps(rest);
  if (!name) {
    const first = steps.find((s) => s.type !== 'walk_to') || steps[0];
    name = first
      ? cap((first.type === 'steal_from' ? 'steal from ' + first.npc : first.type.replace(/_/g, ' ')) + ' run')
      : '';
  }
  return { name, when: parseTrigger(when), steps };
}

// ---------- evaluation ----------
export function totals(w, a) {
  const c = w.cabin.storage;
  const i = a.inventory;
  return {
    food: i.food + i.fish + c.food + c.fish,
    wood: i.wood + c.wood,
    stone: i.stone + c.stone,
    scrap: i.scrap + c.scrap,
    hunger: a.hunger,
    energy: a.energy,
    hp: a.hp,
    walls: w.cabin.walls,
  };
}
export function triggerHolds(trigger, w, a, isNight) {
  const have = totals(w, a);
  return trigger.every((c) => {
    if (c.k === 'time') return c.v === 'night' ? isNight : !isNight;
    return c.op === '<' ? have[c.k] < c.v : have[c.k] > c.v;
  });
}

// ---------- descriptions ----------
const PLACE = {
  cabin: 'the cabin',
  forest: 'the forest',
  lake: 'the lake',
  mountain: 'the mountain',
  town: 'the ruined town',
  meadow: 'the meadow',
};
const STEP_TEXT = {
  chop_wood: 'chop wood',
  mine_stone: 'mine stone',
  fish: 'fish',
  scavenge: 'scavenge',
  build_wall: 'build the wall',
  repair_wall: 'repair the wall',
  craft_axe: 'craft an axe',
  upgrade_cabin: 'upgrade the cabin',
  store_items: 'store supplies',
  eat: 'eat',
  sleep: 'sleep',
  wait: 'wait',
  guard_cabin: 'guard the cabin',
};
export function describeTrigger(trigger) {
  if (!trigger?.length) return 'only when you tell me to';
  return trigger
    .map((c) => {
      if (c.k === 'time') return c.v === 'night' ? 'at night' : 'in daylight';
      const name = { hp: 'health', walls: 'wall level' }[c.k] || c.k;
      return `${name} ${c.op === '<' ? 'below' : 'above'} ${c.v}`;
    })
    .join(' and ');
}
export function describeSteps(steps) {
  const out = [];
  for (const s of steps) {
    let t = STEP_TEXT[s.type] || s.type;
    if (s.type === 'walk_to') t = s.region === 'cabin' ? 'head home' : `walk to ${PLACE[s.region]}`;
    if (s.type === 'trade_with') t = `trade ${s.give} for ${s.want} with ${s.npc}`;
    if (s.type === 'talk_to') t = `talk to ${s.npc}`;
    if (s.type === 'steal_from') t = `steal from ${s.npc}`;
    const last = out[out.length - 1];
    if (last && last.t === t) last.n++;
    else out.push({ t, n: 1 });
  }
  return out.map((x) => (x.n > 1 ? `${x.t} ${x.n} times` : x.t)).join(', ');
}
export function describeSkill(skill) {
  return `${skill.name}: ${describeTrigger(skill.trigger)}; ${describeSteps(skill.steps)}`;
}
export function acknowledgement(skill, replaced) {
  const lv = levelFor(skill.uses || 0) || 1;
  const rough = [
    'I have never done this',
    'I am still clumsy at it',
    'I know the basics',
    'I am pretty good at it',
    'I could do it in my sleep',
  ][lv - 1];
  const risky = skill.steps.some((s) => s.type === 'steal_from')
    ? ' It is risky: if I get caught, it will cost us.'
    : '';
  const when = describeTrigger(skill.trigger);
  return `${replaced ? 'Updated' : 'Got it'}: "${skill.name}". ${cap(when)}, I will ${describeSteps(skill.steps)}. ${rough} (level ${lv}).${risky}`;
}

// ---------- identity / title ----------
/** Title emerges from what Bosse actually does: weighted uses per path. Needs a few uses to show. */
export function computeTitle(skills) {
  const score = {};
  for (const s of skills || []) score[s.path] = (score[s.path] || 0) + (s.uses || 0) * (PATH_WEIGHT[s.path] || 1);
  const [path, v] = Object.entries(score).sort((a, b) => b[1] - a[1])[0] || [];
  if (!path || v < 6) return { path: null, title: null, score };
  return { path, title: `Bosse ${PATH_TITLES[path]}`, score };
}

// ---------- report merge ----------
/** Collapse several `skill` summary events of the same skill into "Used X xN: ..." */
export function mergeSkillEvents(events) {
  const groups = new Map();
  const out = [];
  for (const e of events) {
    if (e.kind === 'skill' && e.skillId && e.runGain) {
      const g = groups.get(e.skillId);
      if (g) {
        g.n++;
        for (const [k, v] of Object.entries(e.runGain)) g.gain[k] = (g.gain[k] || 0) + v;
        g.fails += e.runFails || 0;
        g.why ||= e.runFailWhy;
        g.ev.tick = e.tick;
        g.ev.where = e.where;
      } else {
        const ev = { ...e };
        out.push(ev);
        groups.set(e.skillId, { n: 1, gain: { ...e.runGain }, fails: e.runFails || 0, why: e.runFailWhy, ev, name: e.skillName });
      }
    } else out.push(e);
  }
  for (const g of groups.values()) {
    const bits = Object.entries(g.gain)
      .filter(([, v]) => v > 0)
      .map(([k, v]) => `+${v} ${k}`);
    const text = `Used ${g.name}${g.n > 1 ? ` x${g.n}` : ''}${bits.length ? ': ' + bits.join(', ') : ''}${g.fails ? ` (${g.fails} attempt${g.fails > 1 ? 's' : ''} failed${g.why ? ' because ' + g.why : ''})` : ''}`;
    g.ev.text = g.ev.sv = text;
  }
  return out;
}

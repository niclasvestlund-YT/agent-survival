import { t as translate } from './i18n.js';
import { optionFor, definition } from './dilemmas.js';
import { pickDilemma } from './dilemmaPick.js';
// The only module that mutates game state. All randomness comes from state.rng.
import { worldGrid, findPath, nearestWalkable } from './path.js';
import { refreshUsage } from './usage.js';
import { bosseRoutine } from './routine.js';
import { laterFor } from './followups.js';
import { becauseOf, skillBecause } from './cause.js';
import { seedVillage } from './village.js';
import { seasonStep, chopYield, fishYield } from './winter.js';
import { nextRaid, recordRaid, morning as threatMorning } from './threat.js';
import { fnInit, fnStep, fnResolve, fnFollowup } from './firstnight.js';
import { POST, describePlan } from './nightplan.js';
import { gridFor, buildKey, sideOf, wallsOnSide, trapOnSide, smashWall, harvestFields, ensureBuild } from './build.js';
let curW = null;
import { levelFor, successChance, triggerHolds, describeTrigger, computeTitle, validateSkill } from './skills.js';
export const regions = {
  cabin: [7, 16],
  forest: [7, 6],
  lake: [27, 13],
  mountain: [34, 5],
  town: [24, 23],
  meadow: [12, 15],
};
const inv = () => ({ wood: 0, stone: 0, food: 0, fish: 0, scrap: 0 });
const actor = (name, x, y) => ({
  name,
  x,
  y,
  hunger: 20,
  energy: 85,
  hp: 100,
  inventory: inv(),
  action: null,
  plan: [],
  relations: {},
  memories: [],
  rules: { avoid: [], trust: {}, curfew: false, keepFood: 0 },
});
export function createWorld(seed = 42) {
  let b = actor('Bosse', 7, 16),
    v = actor('Viktor', 27, 13),
    m = actor('Mira', 24, 23),
    g = actor('Grim', 35, 23),
    s = actor('Sten', 34, 5);
  b.inventory.stone = 1;
  v.inventory.stone = 4;
  m.inventory.food = 4;
  const w = {
    version: 1,
    tick: 48,
    rng: seed,
    seed,
    actors: [b, v, m, g, s],
    cabin: {
      walls: 0,
      storage: { ...inv(), food: 6, wood: 3 },
      door: 'closed',
      lock: false,
      chest: false,
      strongWalls: false,
    },
    pois: [
      { name: 'crate', x: 20, y: 22, loot: 'food', amount: 3 },
      { name: 'campfire', x: 14, y: 10, loot: 'wood', amount: 2 },
      { name: 'hidden stash', x: 32, y: 7, loot: 'scrap', amount: 3 },
    ],
    grudge: 0,
    temperament: { traits: ['stubborn', 'greedy', 'afraid_of_grim'], text: translate('temperament') },
    goal: {
      id: 'caravan',
      name: translate('caravan'),
      arrivesTick: 480,
      arrivesClock: 'Day 4 08:00',
      foodNeeded: 10,
      foodHave: 6,
      goodsNeeded: 6,
      goodsHave: 3,
      status: 'waiting',
    },
    thread: null,
    choices: [],
    events: [],
    delayed: [],
    lastReadTick: 48,
    lastSeen: Date.now(),
  };
  seedVillage(w);
  createDilemma(w, fnInit(w));
  return ensureState(w);
}
const rand = (w) => (w.rng = (Math.imul(w.rng, 1664525) + 1013904223) >>> 0) / 4294967296;
const dist = (a, b) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
// Deprecated names remain available to older API consumers.
export const SV_WORDS = {};
export function svText(text) { return text; }
function log(w, who, what, where, extra = {}) {
  let witnesses = w.actors.filter((a) => dist(a, where) <= 4).map((a) => a.name);
  if (extra.kind === 'raid' && !extra.because)
    extra.because = {
      day: Math.floor(w.tick / 144) + 1,
      what: 'the cabin was an easy target',
    };
  if (extra.because && typeof extra.because === 'object' && extra.because.what)
    extra.because = { ...extra.because, what: svText(extra.because.what) };
  if (
    !extra.sv &&
    ['consequence', 'raid', 'goal'].includes(extra.kind) &&
    /^[a-z]/.test(what + ' ') &&
    /told|found|brought|stole|helped/.test(what)
  )
    extra.sv = svText(`${who} ${what}`);
  let e = {
    tick: w.tick,
    sequence: (w.eventSequence = (w.eventSequence || 0) + 1),
    who,
    what,
    where: { x: where.x, y: where.y },
    witnesses,
    routine: /^(sleep|wait|idle|arrived at|chop wood|walk)/.test(what),
    ...extra,
  };
  e.text = extra.text || extra.sv || `${who} ${what}`;
  e.sv = e.text;
  e.actionLabel = actionLabels[what.replaceAll(' ', '_')] || e.text || translate('event');
  e.actionLabelSv = e.actionLabel;
  if (['raid', 'thread'].includes(e.kind)) w.focus = { ...e.where, tick: w.tick, kind: e.kind, label: e.text };
  w.events.push(e);
  for (const a of w.actors) if (witnesses.includes(a.name)) a.memories.push({ tick: w.tick, what, who });
  if (w.events.length > 3000) w.events.shift();
}
export function clock(t) {
  let n = t * 10;
  return translate('day', { day: Math.floor(n / 1440) + 1, time: `${String(Math.floor((n % 1440) / 60)).padStart(2, '0')}:${String(n % 60).padStart(2, '0')}` });
}
export const night = (t) => t % 144 < 36 || t % 144 >= 120;
// A night plan starts at dusk prep (18:00) so Bosse is on his post before the raiders can arrive.
const planActive = (w) => !!w.nightPlan && (night(w.tick) || w.tick % 144 >= 108);
const near = (a, p) => Math.abs(a.x - p[0]) + Math.abs(a.y - p[1]) <= 1;
const actionLabels = {
  chop_wood: 'Chopping wood',
  mine_stone: 'Mining stone',
  fish: 'Fishing',
  scavenge: 'Scavenging',
  build_wall: 'Building wall',
  store_items: 'Storing supplies',
  trade_with: 'Trading',
  talk_to: 'Talking',
  guard_cabin: 'Guarding the cabin',
  sleep: 'Sleeping',
  pay_tribute: 'Paying tribute',
  wait: 'Waiting',
  walk_to: 'Walking',
  eat: 'Eating',
  repair_wall: 'Repairing the wall',
  upgrade_cabin: 'Upgrading the cabin',
  craft_axe: 'Crafting an axe',
  hide: 'Hiding',
  steal_from: 'Stealing',
};
export const regionNamesSv = {
  cabin: 'Cabin',
  forest: 'Forest',
  lake: 'Lake',
  mountain: 'Mountain',
  town: 'Town',
  meadow: 'Meadow',
};
const durations = {
  chop_wood: 2,
  mine_stone: 3,
  fish: 2,
  scavenge: 3,
  build_wall: 6,
  store_items: 1,
  eat: 1,
  sleep: 6,
  trade_with: 1,
  talk_to: 1,
  guard_cabin: 6,
  hide: 2,
  wait: 2,
  craft_axe: 3,
  repair_wall: 3,
  upgrade_cabin: 4,
  pay_tribute: 1,
  steal_from: 2,
};
const where = {
  chop_wood: 'forest',
  mine_stone: 'mountain',
  fish: 'lake',
  scavenge: 'town',
  build_wall: 'cabin',
  store_items: 'cabin',
  guard_cabin: 'cabin',
  craft_axe: 'cabin',
  repair_wall: 'cabin',
  upgrade_cabin: 'cabin',
  pay_tribute: 'cabin',
  hide: 'forest',
};
// Walk along an A* path (src/path.js) around trees, water and cliffs; two tiles per tick. Adds action.path/pathKey only.
function walkStep(a, s) {
  const key = s.x + ',' + s.y + '|' + (curW ? buildKey(curW) : '');
  if (!Array.isArray(s.path) || s.pathKey !== key) {
    s.path = findPath(curW ? gridFor(curW) : worldGrid(), [a.x, a.y], [s.x, s.y]) || [];
    s.pathKey = key;
  }
  let steps = 2;
  while (steps-- && s.path.length) {
    const [nx, ny] = s.path.shift();
    a.x = nx;
    a.y = ny;
  }
  s.remaining = Math.ceil(s.path.length / 2);
}
function route(a, region) {
  return { type: 'walk_to', region };
}
function start(w, a, step) {
  if (
    a.name === 'Bosse' &&
    a.rules.curfew &&
    night(w.tick) &&
    !['sleep', 'guard_cabin', 'wait', 'eat'].includes(step.type)
  ) {
    if (!near(a, regions.cabin)) {
      a.plan.unshift(step);
      step = route(a, 'cabin');
    } else {
      a.plan.unshift(step);
      step = { type: 'wait' };
    }
  }
  if (
    a.name === 'Bosse' &&
    planActive(w) &&
    a.energy >= 20 &&
    !['sleep', 'eat', 'guard_cabin', 'hide'].includes(step.type)
  ) {
    if (step.type !== 'wait') a.plan.unshift(step); // an idle wait is simply replaced by the guard duty
    step = w.nightFled
      ? { type: 'hide' }
      : { type: 'guard_cabin', tonight: true, post: w.nightPlan.side, ticks: 6 };
  }
  if (step.type === 'guard_cabin' && step.post && POST[step.post]) {
    const [px, py] = POST[step.post];
    if (a.x !== px || a.y !== py) {
      a.plan.unshift(step);
      step = { type: 'walk_to', x: px, y: py, post: step.post };
    }
  }
  if (step.type === 'guard_cabin' && step.tonight && !night(w.tick) && near(a, regions.cabin)) {
    a.plan.unshift(step);
    a.action = { type: 'wait', remaining: 1 };
    return;
  }
  if (step.type === 'avoid') {
    if (!a.rules.avoid.includes(step.npc)) a.rules.avoid.push(step.npc);
    log(w, a.name, `will avoid ${step.npc}`, a);
    return;
  }
  let target = where[step.type];
  if (target && !step.post && !near(a, regions[target])) {
    a.plan.unshift(step);
    step = route(a, target);
  }
  if (
    ['trade_with', 'talk_to', 'steal_from'].includes(step.type) &&
    a.rules.avoid.some((n) => n.toLowerCase() === step.npc?.toLowerCase())
  ) {
    log(w, a.name, `avoided ${step.npc}`, a);
    return;
  }
  if (step.type === 'build_wall' && w.cabin.walls >= 5) {
    log(w, a.name, 'walls are already at maximum level', a);
    return;
  }
  if (['trade_with', 'talk_to', 'steal_from'].includes(step.type)) {
    let npc = w.actors.find((x) => x.name.toLowerCase() === step.npc?.toLowerCase());
    if (!npc) {
      log(w, a.name, 'could not find that person', a);
      return;
    }
    if (dist(a, npc) > 1) {
      a.plan.unshift(step);
      step = { type: 'walk_to', npc: npc.name };
    }
  }
  if (step.type === 'walk_to') {
    let p = step.npc ? w.actors.find((x) => x.name === step.npc) : step.x !== undefined ? [step.x, step.y] : regions[step.region];
    if (!p) return;
    let x = Array.isArray(p) ? p[0] : p.x,
      y = Array.isArray(p) ? p[1] : p.y; // one tile per tick, with faster travel on long routes
    a.action = {
      ...step,
      x,
      y,
      remaining: Math.max(1, Math.ceil((Math.abs(a.x - x) + Math.abs(a.y - y)) / 2)),
    };
    return;
  }
  if (
    step.type === 'build_wall' &&
    (a.inventory.wood + w.cabin.storage.wood < 3 || a.inventory.stone + w.cabin.storage.stone < 1)
  ) {
    let missing = [];
    if (a.inventory.wood + w.cabin.storage.wood < 3) missing.push('wood');
    if (a.inventory.stone + w.cabin.storage.stone < 1) missing.push('stone');
    log(w, a.name, `can't build: need ${missing.join(' and ')}`, a);
    return;
  }
  a.action = {
    ...step,
    remaining:
      step.type === 'guard_cabin'
        ? Math.max(
            1,
            Math.min(
              72,
              step.ticks || 6,
              step.tonight ? (w.tick % 144 < 36 ? 36 - (w.tick % 144) : 180 - (w.tick % 144)) : 72,
            ),
          )
        : durations[step.type] || 1,
  };
}
function complete(w, a, s) {
  let i = a.inventory,
    c = w.cabin.storage,
    n = w.actors.find((x) => x.name.toLowerCase() === s.npc?.toLowerCase());
  switch (s.type) {
    case 'chop_wood':
      i.wood += chopYield(w, a.stoneAxe ? 6 : a.axe ? 4 : 2);
      break;
    case 'mine_stone':
      i.stone += 2;
      break;
    case 'fish':
      i.fish += fishYield(w, rand(w));
      break;
    case 'scavenge': {
      let poi = w.pois?.find((p) => p.amount > 0 && dist(a, p) <= 5);
      if (poi) {
        let amount = Math.min(poi.amount, 10 - i[poi.loot]);
        i[poi.loot] += amount;
        poi.amount -= amount;
        log(w, a.name, `found ${amount} ${poi.loot} at the ${poi.name}`, a, { kind: 'consequence' });
      }
      if (rand(w) < 0.8) i[rand(w) < 0.5 ? 'food' : 'scrap'] += 2;
      if (rand(w) < 0.1) {
        a.hp -= 5;
        a.lastDamage = { what: 'a scavenging injury', because: 'of an injury while scavenging the ruins' };
      }
      break;
    }
    case 'build_wall':
      for (let [k, num] of [
        ['wood', 3],
        ['stone', 1],
      ]) {
        let take = Math.min(i[k], num);
        i[k] -= take;
        c[k] -= num - take;
      }
      w.cabin.walls = Math.min(5, w.cabin.walls + 1);
      w.cabin.lastWallCare = w.tick;
      log(w, a.name, `built wall (level ${w.cabin.walls})`, a);
      return;
    case 'store_items':
      for (let k in i) {
        let n = Math.min(i[k], (w.cabin.chest ? 30 : 20) - c[k]);
        c[k] += n;
        i[k] -= n;
      }
      break;
    case 'craft_axe':
      if (c.wood >= 2 && c.stone >= 1) {
        c.wood -= 2;
        c.stone--;
        a.axe = true;
        log(w, a.name, 'crafted an axe', a);
      } else log(w, a.name, 'could not craft axe: needs 2 wood and 1 stone', a);
      return;
    case 'repair_wall':
      if (c.wood >= 2 && w.cabin.walls < 5) {
        c.wood -= 2;
        w.cabin.walls++;
        w.cabin.lastWallCare = w.tick;
        log(w, a.name, 'repaired the cabin walls', a);
      } else log(w, a.name, 'could not repair walls', a);
      return;
    case 'upgrade_cabin': {
      let upgrade = !w.cabin.lock
        ? 'lock'
        : !w.cabin.chest
          ? 'chest'
          : !w.cabin.strongWalls
            ? 'strongWalls'
            : null;
      if (upgrade && c.wood >= 3 && c.stone >= 2) {
        c.wood -= 3;
        c.stone -= 2;
        w.cabin[upgrade] = true;
        log(w, a.name, `upgraded cabin: ${upgrade}`, a);
      } else log(w, a.name, 'could not upgrade cabin: needs 3 wood and 2 stone', a);
      return;
    }
    case 'pay_tribute':
      if (c.food >= 2 + (a.rules.keepFood || 0)) {
        c.food -= 2;
        w.grudge = 0;
        w.grudgeOrigin = null;
        log(w, a.name, 'paid Grim tribute and settled the grudge', a);
      } else log(w, a.name, 'could not pay tribute: needs 2 food', a);
      return;
    case 'eat': {
      let source = i.food ? i : i.fish ? i : near(a, regions.cabin) ? c : null;
      let key = source?.fish
        ? 'fish'
        : source?.food && (source !== c || source.food > (a.rules.keepFood || 0) || a.hunger > 95)
          ? 'food'
          : null;
      if (key) {
        source[key]--;
        a.hunger = Math.max(0, a.hunger - 45);
      } else {
        log(w, a.name, 'could not eat: no food', a);
        return;
      }
      break;
    }
    case 'sleep':
      a.energy = Math.min(100, a.energy + (near(a, regions.cabin) ? 65 : 40));
      break;
    case 'trade_with':
      w.choices.push({ tick: w.tick, type: 'trade', what: `trade with ${s.npc}: ${s.give} for ${s.want}` });
      if (n?.name === 'Mira' && s.want === 'scrap' && s.give === 'scrap' && i.scrap > 0) {
        i.scrap--;
        n.inventory.scrap++;
        log(w, 'Mira', 'sold Bosse a tip about Grim', n);
        return;
      }
      if (!n || dist(a, n) > 2) {
        log(w, a.name, 'trade failed: partner moved away', a);
        return;
      }
      if (n?.name === 'Viktor' && n.debtOutstanding && i[s.give] > 0) {
        i[s.give]--;
        n.debtOutstanding = false;
        log(w, 'Viktor', 'charged debt on trade', n, {
          kind: 'thread',
          because: becauseOf(w, 'Viktor’s debt was left unresolved; you accepted his loan', 'thread'),
          sv: 'Viktor took an extra item because the debt was left unresolved.',
        });
      }
      if (n.name === 'Viktor' && w.rep.notoriety >= 2 && i[s.give] > 1) {
        i[s.give]--;
        n.inventory[s.give]++;
        log(w, 'Viktor', 'demanded a surcharge from Bosse', n, {
          kind: 'consequence',
          because: becauseOf(w, 'Bosse has been stealing and Viktor no longer trusts him; you taught him to steal or ordered a theft', 'skill'),
          text: 'Viktor demanded a surcharge because Bosse has been stealing and he no longer trusts him.',
        });
      }
      if (i[s.give] > 0 && n.inventory[s.want] > 0) {
        i[s.give]--;
        n.inventory[s.give]++;
        if (n.name === 'Viktor' && rand(w) < (w.prices?.viktorCheat ?? 0.45)) {
          if (a.rules.trust.viktor === 'low') {
            a.rules.trust.viktor = 'low';
            log(w, a.name, 'caught Viktor cheating and now distrusts him', a, {
              kind: 'consequence',
              because: becauseOf(w, 'you traded with Viktor', 'event', { day: Math.floor(w.tick / 144) + 1 }),
            });
          } else w.delayed.push({ tick: w.tick + 144, type: 'cheat', who: a.name, origin: w.tick });
        } else {
          n.inventory[s.want]--;
          i[s.want]++;
          if (n.name === 'Viktor' && a.rules.trust.viktor === 'low')
            log(w, a.name, 'checked the goods from Viktor', a);
        }
        if (n.name === 'Sten') kindness(w, n, 'trade');
        if (n.name === 'Viktor') w.delayed.push({ tick: w.tick + 72, type: 'favor', origin: w.tick });
      } else {
        log(w, a.name, 'trade failed: missing goods', a);
        return;
      }
      break;
    case 'steal_from': {
      const sk = s.skillId && skillById(w, s.skillId);
      const lv = levelFor(sk?.uses || 0) || 1;
      if (!n || dist(a, n) > 2) {
        log(w, a.name, `steal failed: ${s.npc} moved away`, a);
        return;
      }
      const witnesses = w.actors.filter((x) => x !== a && x !== n && dist(x, a) <= 4).length;
      const chance = Math.max(0.1, 0.3 + 0.1 * lv - 0.15 * witnesses + (w.miraTeam ? 0.1 : 0));
      const loot = ['food', 'fish', 'scrap', 'wood', 'stone'].find((k) => n.inventory[k] > 0);
      const cause = s.cause || 'you ordered it';
      w.rep.notoriety += 0.5;
      if (!loot) {
        log(w, a.name, `found nothing worth taking from ${n.name}`, a, {
          kind: 'consequence',
          because: { what: `${n.name} was carrying nothing` },
          text: `Bosse found nothing worth taking from ${n.name}.`,
        });
        return;
      }
      if (rand(w) < chance) {
        const take = Math.min(2, n.inventory[loot]);
        n.inventory[loot] -= take;
        i[loot] += take;
        n.suspicion = (n.suspicion || 0) + 1;
        w.rep.notoriety += 1;
        w.choices.push({ tick: w.tick, type: 'steal', what: `stole ${take} ${loot} from ${n.name}` });
        log(w, a.name, `stole ${take} ${loot} from ${n.name}`, a, {
          kind: 'theft',
          because: { what: `${cause}; the pick succeeded (${Math.round(chance * 100)}% chance)` },
          text: `Bosse stole ${take} ${loot} from ${n.name} because ${cause}.`,
        });
      } else {
        a.hp = Math.max(1, a.hp - 8);
        n.suspicion = (n.suspicion || 0) + 3;
        w.rep.notoriety += 2;
        let extra = '';
        if (n.name === 'Grim') {
          w.grudge++;
          w.grudgeOrigin = { what: 'Bosse tried to rob him' };
          extra = ' Grim now holds a grudge.';
        }
        if (n.name === 'Sten' && n.ally) {
          n.ally = false;
          extra = ' Sten is no longer your ally.';
        }
        w.choices.push({ tick: w.tick, type: 'steal', what: `caught stealing from ${n.name}` });
        log(w, a.name, `was caught stealing from ${n.name}`, a, {
          kind: 'theft',
          because: { what: `${cause}; only a ${Math.round(chance * 100)}% chance${witnesses ? ', with witnesses nearby' : ''}` },
          text: `Bosse was caught stealing from ${n.name} and took a beating because ${cause}.${extra}`,
        });
      }
      break;
    }
    case 'talk_to':
      if (n) {
        if (n.name === 'Sten') kindness(w, n, 'talk');
        if (n.name === 'Mira') {
          if ((i.scrap || i.wood) && n.inventory.food) {
            let payment = i.scrap ? 'scrap' : 'wood';
            i[payment]--;
            n.inventory[payment]++;
            n.inventory.food--;
            i.food++;
            log(w, 'Mira', `sold Bosse food for ${payment}`, n);
          } else log(w, 'Mira', 'offered Bosse food for scrap or wood, or a tip about Grim for scrap', n);
        }
        if (n.name === 'Grim') {
          w.grudge = 0;
          w.grudgeOrigin = null;
          log(w, 'Grim', 'settled his grudge after talking with Bosse', n);
        }
        for (const memory of a.memories.slice(-2))
          if (!n.memories.some((x) => x.tick === memory.tick && x.what === memory.what))
            n.memories.push(memory);
        if (n.name === 'Viktor' && Object.values(c).reduce((x, y) => x + y, 0) > 5) {
          n.memories.push({ tick: w.tick, what: 'Bosse cabin is full of food', who: 'Bosse' });
          w.delayed.push({ tick: w.tick + 144, type: 'gossip' });
        }
      }
      break;
  }
  for (const k in i) i[k] = Math.min(10, i[k]);
  log(w, a.name, `${s.type === 'trade_with' ? 'traded with ' + s.npc : s.type.replaceAll('_', ' ')}`, a);
}
function kindness(w, n, what) {
  n.kindness = (n.kindness || 0) + 1;
  n.kindnessOrigin ||= { day: Math.floor(w.tick / 144) + 1, what: `Bosse's ${what} with Sten` };
  if (n.kindness >= 2 && !n.ally) {
    n.ally = true;
    w.delayed.push({ tick: w.tick + 24, type: 'ally_food', origin: w.tick });
    w.grudge = 0;
    w.grudgeOrigin = null;
    log(w, 'Sten', 'became Bosse’s ally after two good interactions', n, {
      kind: 'consequence',
      because: n.kindnessOrigin,
    });
  }
}
function routine(w, a) {
  if (
    a.hunger > 65 &&
    (a.inventory.food ||
      a.inventory.fish ||
      (near(a, regions.cabin) && (w.cabin.storage.food || w.cabin.storage.fish)))
  )
    return { type: 'eat' };
  if (a.energy < 20 || (night(w.tick) && a.energy < 55 && !(a.name === 'Bosse' && planActive(w)))) return { type: 'sleep' };
  if (a.name === 'Bosse') return bosseRoutine(w, a, { near, regions, night, planActive });
  const sch = w.schedules || {};
  if (a.name === 'Viktor') {
    const v = sch.Viktor || { day: 'fish', night: 'wait' };
    return { type: night(w.tick) ? v.night : v.day };
  }
  if (a.name === 'Mira') {
    let hour = w.tick % 144;
    const m = sch.Mira || { dests: ['town', 'mountain', 'town'], homeFrom: 105, homeUntil: 15 };
    if (hour >= (m.homeFrom ?? 105) || hour < (m.homeUntil ?? 15)) return { type: 'walk_to', region: 'cabin' };
    let destinations = m.dests || ['town', 'mountain', 'town'];
    let dest = destinations[Math.floor(hour / 24) % destinations.length];
    return near(a, regions[dest])
      ? { type: dest === 'town' ? 'scavenge' : dest === 'lake' ? 'fish' : dest === 'forest' ? 'chop_wood' : 'wait' }
      : { type: 'walk_to', region: dest };
  }
  if (a.name === 'Sten') {
    const st = sch.Sten || { day: 'mine_stone', night: 'sleep' };
    if (night(w.tick)) return { type: st.night || 'sleep' };
    const hour = w.tick % 144;
    if (st.morning && hour < 84) return { type: st.morning };
    if (st.afternoon && hour >= 84) return { type: st.afternoon };
    return { type: st.day || 'mine_stone' };
  }
  const g = sch.Grim || { day: 'town', night: 'cabin' };
  return { type: 'walk_to', region: night(w.tick) ? g.night : g.day };
}
export function ensureState(w) {
  for (const a of w.actors) {
    a.label = a.labelSv = a.name;
    if (a.action) a.action.label = a.action.labelSv = actionLabels[a.action.type] || a.action.type;
  }
  for (const e of w.events || []) {
    e.text ||= e.sv || `${e.who} ${e.what}`;
    e.sv = e.text;
    e.actionLabel = e.actionLabelSv = actionLabels[e.what?.replaceAll(' ', '_')] || e.text || translate('event');
  }
  w.temperament ||= { traits: ['stubborn', 'greedy', 'afraid_of_grim'], text: translate('temperament') };
  w.goal ||= {
    id: 'caravan',
    name: translate('caravan'),
    arrivesTick: 480,
    arrivesClock: clock(480),
    foodNeeded: 10,
    goodsNeeded: 6,
    status: 'waiting',
  };
  w.choices ||= [];
  w.skills ||= [];
  w.rep ||= { notoriety: 0 };
  w.title ||= { path: null, title: null };
  w.skillOffer ??= null;
  w.nightPlan ??= null;
  ensureBuild(w);
  refreshUsage(w);
  for (const sk of w.skills) {
    sk.level = levelFor(sk.uses || 0) || 1;
    sk.triggerText = describeTrigger(sk.trigger);
  }
  if (w.thread === undefined) w.thread = null;
  w.regionNames = w.regionNamesSv = regionNamesSv;
  w.goal.arrivesClock = clock(w.goal.arrivesTick);
  if (w.thread) w.thread.expiresClock = clock(w.thread.expiresTick);
  updateGoal(w);
  return w;
}
function updateGoal(w) {
  let b = w.actors[0].inventory,
    c = w.cabin.storage,
    g = w.goal;
  let foodRaw = b.food + b.fish + c.food + c.fish,
    goodsRaw = Math.min(3, b.wood + c.wood) + b.stone + c.stone + b.scrap + c.scrap;
  g.foodTotal = foodRaw;
  g.goodsTotal = goodsRaw;
  g.foodHave = Math.min(g.foodNeeded, foodRaw);
  g.goodsHave = Math.min(g.goodsNeeded, goodsRaw);
  g.progress = g.status === 'waiting' ? caravanProgress(w, g) : null;
  if (g.next) {
    g.next.have = { food: foodRaw, firewood: b.wood + c.wood, wallLevel: w.cabin.walls };
    w.nextGoal = g.next;
  }
}
// ---------- skills runtime (data lives in w.skills; validation in skills.js) ----------
const skillById = (w, id) => (w.skills || []).find((s) => s.id === id);
const GATHER = new Set(['chop_wood', 'mine_stone', 'fish', 'scavenge', 'build_wall', 'repair_wall', 'craft_axe']);
const resTotals = (w, a) => {
  const t = {};
  for (const k of ['wood', 'stone', 'food', 'fish', 'scrap']) t[k] = a.inventory[k] + w.cabin.storage[k];
  return t;
};
function skillSteps(w, a, sk, cause) {
  sk.run = { id: (w.nextRunId = (w.nextRunId || 0) + 1), fails: 0, start: resTotals(w, a), tick: w.tick };
  sk.lastTick = w.tick;
  return sk.steps.map((s, i) => ({ ...s, skillId: sk.id, skillName: sk.name, cause, last: i === sk.steps.length - 1 }));
}
function chooseSkill(w, a) {
  const isNight = night(w.tick);
  for (const sk of w.skills || []) {
    if (!sk.trigger.length) continue;
    if (sk.lastTick !== undefined && w.tick - sk.lastTick < sk.cooldown) continue;
    if (!triggerHolds(sk.trigger, w, a, isNight)) continue;
    const east = sk.steps.some(
      (s) => ['mountain', 'town'].includes(s.region) || ['mine_stone', 'scavenge'].includes(s.type),
    );
    if (w.grudge > 0 && east) {
      if (w.tick - (sk.fearTick ?? -999) > 36) {
        sk.fearTick = w.tick;
        log(w, 'Bosse', `skipped skill ${sk.name}`, a, {
          kind: 'trait',
          because: { what: `afraid_of_grim: Grim holds a grudge and the skill you taught him, "${sk.name}", goes east`, skillId: sk.id },
          text: `Bosse skipped "${sk.name}" because he is afraid of Grim while the grudge lasts.`,
        });
      }
      continue;
    }
    if (!sk.uses && !sk.grumbled) {
      sk.grumbled = true;
      sk.lastTick = w.tick - sk.cooldown + 3;
      log(w, 'Bosse', `grumbled about new skill ${sk.name}`, a, {
        kind: 'trait',
        because: { what: `stubborn: he distrusts the new skill you taught him, "${sk.name}", until he has tried it once`, skillId: sk.id },
        text: `Bosse grumbled about the new "${sk.name}" skill, but will try it next time because he is stubborn.`,
      });
      continue;
    }
    const steps = skillSteps(w, a, sk, `you taught him the skill "${sk.name}", which fired: ${describeTrigger(sk.trigger)}`);
    const first = steps.shift();
    a.plan.push(...steps);
    return first;
  }
  return null;
}
/** Player orders a skill by name ("use Lake fishing"). Counts as an order. */
export function useSkillNow(w, query) {
  ensureState(w);
  const q = String(query || '').toLowerCase().trim();
  const sk = w.skills.find((s) => s.name.toLowerCase() === q) || w.skills.find((s) => q && s.name.toLowerCase().includes(q));
  if (!sk) return { ok: false, message: `Bosse does not know a skill called "${query}".` };
  const b = w.actors[0];
  if (new Set(b.plan.map((s) => s.orderId).filter(Boolean)).size >= 3)
    return { ok: false, message: 'Three pending orders already queued.' };
  const orderId = (w.nextOrderId = (w.nextOrderId || 0) + 1);
  const steps = skillSteps(w, b, sk, 'you told him to use it');
  b.plan.push(...steps.map((s) => ({ ...s, orderId })));
  w.choices.push({ tick: w.tick, type: 'order', id: orderId, what: `use skill ${sk.name}`, plan: steps });
  return { ok: true, message: `Using ${sk.name}.`, plan: steps, skill: sk.name };
}
export function addSkill(w, validated, source = 'written') {
  ensureState(w);
  if (validated.replaces) {
    const old = skillById(w, validated.replaces);
    Object.assign(old, validated.skill, { run: null });
    return old;
  }
  const sk = {
    id: 'sk' + (w.nextSkillId = (w.nextSkillId || 0) + 1),
    ...validated.skill,
    uses: 0,
    level: 1,
    source,
    taughtTick: w.tick,
  };
  w.skills.push(sk);
  w.choices.push({ tick: w.tick, type: 'skill', skillId: sk.id, what: `taught ${sk.name}` });
  updateTitle(w);
  return sk;
}
export function forgetSkill(w, id) {
  const before = (w.skills || []).length;
  w.skills = (w.skills || []).filter((s) => s.id !== id && s.name.toLowerCase() !== String(id).toLowerCase());
  updateTitle(w);
  return before !== w.skills.length;
}
function updateTitle(w) {
  const t = computeTitle(w.skills);
  const prev = w.title?.path;
  w.title = { path: t.path, title: t.title, score: t.score };
  const b = w.actors[0];
  if (t.path && t.path !== prev) {
    log(w, 'Bosse', `became known as ${t.title}`, b, {
      kind: 'consequence',
      because: { what: 'he keeps using the skills you taught him' },
      text: `${t.title} is how people now describe Bosse, because he keeps using the skills you taught him.`,
    });
  }
  if (t.path === 'thief' && !w.miraTeam) {
    w.miraTeam = true;
    const mira = w.actors.find((a) => a.name === 'Mira');
    b.inventory.scrap = Math.min(10, b.inventory.scrap + 2);
    log(w, 'Mira', 'offered to team up with Bosse', mira, {
      kind: 'consequence',
      because: { what: 'Bosse now has the reputation of a thief' },
      text: 'Mira offered to team up and handed Bosse 2 scrap because he now has the reputation of a thief.',
    });
  }
}
function completeStep(w, a, s) {
  const sk = s.skillId && skillById(w, s.skillId);
  if (!sk || !sk.run) return complete(w, a, s);
  if (GATHER.has(s.type)) {
    const lv = levelFor(sk.uses || 0) || 1;
    const p = successChance(lv);
    if (rand(w) >= p) {
      sk.run.fails++;
      const why = `practice level ${lv} is only ${Math.round(p * 100)}% reliable`;
      sk.run.failWhy = why;
      log(w, a.name, `${sk.name}: ${s.type.replaceAll('_', ' ')} failed`, a, {
        kind: 'skillfail',
        because: skillBecause(sk, why),
        text: `Bosse fumbled ${s.type.replaceAll('_', ' ')} during "${sk.name}" because ${why}.`,
      });
    } else complete(w, a, s);
  } else complete(w, a, s);
  finishSkillRun(w, a, s);
}
function finishSkillRun(w, a, s) {
  const sk = s.skillId && skillById(w, s.skillId);
  if (!sk || !sk.run) return;
  if (s.last) {
    const now = resTotals(w, a);
    const gain = {};
    for (const k in now) if (now[k] > sk.run.start[k]) gain[k] = now[k] - sk.run.start[k];
    const before = levelFor(sk.uses || 0) || 1;
    sk.uses = (sk.uses || 0) + 1;
    sk.level = levelFor(sk.uses) || 1;
    log(w, 'Bosse', `finished skill ${sk.name}`, a, {
      kind: 'skill',
      skillId: sk.id,
      skillName: sk.name,
      runGain: gain,
      runFails: sk.run.fails,
      runFailWhy: sk.run.failWhy,
      because: skillBecause(sk, s.cause || 'it was triggered'),
      text: `Used ${sk.name}${Object.keys(gain).length ? ': ' + Object.entries(gain).map(([k, v]) => `+${v} ${k}`).join(', ') : ''}`,
    });
    if (sk.level > before)
      log(w, 'Bosse', `${sk.name} reached level ${sk.level}`, a, {
        kind: 'consequence',
        because: skillBecause(sk, `he has used it ${sk.uses} times`),
        text: `Bosse's "${sk.name}" reached practice level ${sk.level} because he has used it ${sk.uses} times.`,
      });
    sk.run = null;
    updateTitle(w);
  }
}
// ---------- raids and the night plan ----------
function planRaid(w) {
  if (w.raidHold && w.tick < w.raidHold)
    return (w.raidPlan = { tick: w.tick, held: true, holdWhy: w.raidHoldWhy || 'a truce is in force', holdText: `Grim held back from raiding tonight because ${w.raidHoldWhy || 'a truce is in force'}.` });
  if (w.title?.path === 'thief' && w.rep.notoriety >= 3 && w.grudge === 0 && rand(w) < 0.5)
    return (w.raidPlan = { tick: w.tick, held: true });
  const r = nextRaid(w, () => rand(w), w.nightPlan?.side);
  return (w.raidPlan = { tick: w.tick, ...r });
}
function takeLoss(w, n) {
  const losses = {};
  for (let i = 0; i < n; i++) {
    const k = ['food', 'wood', 'scrap'].find((k) => w.cabin.storage[k] > 0);
    if (!k) break;
    w.cabin.storage[k]--;
    losses[k] = (losses[k] || 0) + 1;
  }
  return losses;
}
const lossText = (l) => Object.entries(l).map(([k, v]) => `${v} ${k}`).join(' and ') || 'nothing';
const onDuty = (w, b) => b.action?.type === 'guard_cabin' || (planActive(w) && !b.action && !w.nightFled && !!w.nightPlan);
function resolveRaid(w, leader, rp) {
  const b = w.actors[0];
  const size = w.raidSize || rp.size || 1;
  const side = rp.side;
  const sten = w.actors.find((a) => a.name === 'Sten');
  for (const r of w.actors.filter((a) => a.raiding)) {
    r.raiding = false;
    r.action = null;
  }
  // The tick between two 6-tick guard shifts has no action; he is still on duty then (same rule in nightWatch).
  const guarding = onDuty(w, b) && dist(b, regionsObj('cabin')) <= 4;
  const post = guarding ? b.action?.post || (b.action ? 'cabin' : w.nightPlan?.side || 'cabin') : null;
  const fled = !!w.nightFled;
  const trap = trapOnSide(w, side);
  const nWalls = wallsOnSide(w, side).length;
  let outcome, losses = {}, hp = 0, text, why;
  if (trap && rand(w) < 0.75) {
    trap.spent = true;
    outcome = 'trapped';
    why = `a trap on the ${side} side caught them`;
    text = `${leader.name} stepped into a trap on the ${side} side and turned back.`;
  } else if (nWalls >= 2 && rand(w) < Math.min(0.9, 0.25 * nWalls)) {
    smashWall(w, side);
    outcome = 'walled';
    why = `${nWalls} wall segments on the ${side} side held them off`;
    text = `${leader.name} turned back at the ${side} wall, but one segment was smashed.`;
  } else if (fled) {
    outcome = 'fled';
    losses = takeLoss(w, 2);
    why = `Bosse fled from ${size} raiders as the plan said`;
    text = `${leader.name} took ${lossText(losses)} while Bosse hid in the forest.`;
  } else if (post && post !== 'cabin' && post !== side) {
    outcome = 'wrongside';
    losses = takeLoss(w, 1);
    why = `the raiders came from the ${side} but Bosse stood on the ${post} side`;
    text = `${leader.name} came from the ${side} and took ${lossText(losses)} because Bosse stood on the ${post} side.`;
  } else if (post && size >= 3 && !sten.ally) {
    outcome = 'overwhelmed';
    losses = takeLoss(w, 1);
    hp = 15;
    b.hp = Math.max(1, b.hp - hp);
    why = `${size} raiders outnumbered Bosse and the plan had no flee rule that fit`;
    text = `${leader.name} and ${size - 1} others overwhelmed Bosse, hurt him and took ${lossText(losses)}.`;
  } else if (post || sten.ally) {
    outcome = 'defended';
    why = post ? `Bosse guarded the ${post === 'cabin' ? 'cabin' : post + ' side'}` : 'Sten defended the cabin';
    text = `${leader.name} turned back because ${why.replace(/^Bosse/, 'Bosse')}.`;
  } else {
    outcome = 'unguarded';
    losses = takeLoss(w, 1);
    why = becauseOf(w, 'the cabin was unguarded', 'unguarded').what;
    text = `${leader.name} reached the cabin and took ${lossText(losses)} because ${why}.`;
  }
  if (['defended', 'trapped', 'walled'].includes(outcome)) {
    w.grudge++;
    w.grudgeOrigin = { what: 'the raid was stopped' };
  }
  w.lastRaid = { tick: w.tick, side, size, outcome, why, losses, hp, reason: rp.reason };
  recordRaid(w, outcome, side, size, post);
  if (w.nightStats) w.nightStats.raid = w.lastRaid;
  log(w, leader.name, ['defended', 'trapped', 'walled'].includes(outcome) ? 'turned back at the guarded cabin' : 'raided the cabin', leader, {
    kind: 'raid',
    losses,
    because: becauseOf(w, why, outcome === 'unguarded' ? 'unguarded' : 'raid'),
    sv: text,
  });
}
// Counts how well Bosse kept his post and writes the morning verdict on the night plan.
function nightWatch(w) {
  const b = w.actors[0];
  const t = w.tick % 144;
  if (planActive(w)) {
    if (!w.nightStats || w.nightStats.planId !== w.nightPlan.id)
      w.nightStats = { planId: w.nightPlan.id, plan: { ...w.nightPlan }, onPost: 0, total: 0, why: null, raid: null };
    const s = w.nightStats;
    s.total++;
    const at = POST[w.nightPlan.side];
    const guarding = onDuty(w, b);
    const onPost =
      !!w.nightFled || (guarding && (!at || (b.x === at[0] && b.y === at[1]) || w.nightPlan.side === 'cabin'));
    if (onPost) s.onPost++;
    else if (!s.why) s.why = b.hunger > 85 ? 'he was starving' : b.energy < 20 ? 'he collapsed from exhaustion' : null;
  }
  if (t === 36) {
    const h = harvestFields(w, w.cabin.chest ? 30 : 20, !!w.winter?.frozen);
    if (h && h.food > 0)
      log(w, 'Bosse', 'fields yielded food', regionsObj('cabin'), {
        kind: 'consequence',
        because: { what: `you planted ${h.n > 1 ? 'fields' : 'a field'} on day ${Math.floor(h.since / 144) + 1}` },
        text: `${h.n} field${h.n > 1 ? 's' : ''} yielded ${h.food} food because you planted ${h.n > 1 ? 'them' : 'it'} near the cabin.`,
      });
    if (w.nightStats && w.nightStats.total > 6) writeVerdict(w);
    threatMorning(w);
    w.nightStats = null;
    w.nightFled = null;
    w.raidForecast = null;
    w.raidPlan = null;
  }
}
function writeVerdict(w) {
  const s = w.nightStats,
    p = s.plan,
    r = s.raid;
  const post = p.side === 'cabin' ? 'the cabin' : `the ${p.side} side`;
  let held = true,
    partly = false,
    text,
    why;
  if (r) {
    if (r.outcome === 'defended') {
      why = `the raiders came from the ${r.side}${p.side === 'cabin' ? ' and Bosse was guarding the cabin' : ', where you posted him'}`;
      text = `Your plan held: Bosse guarded ${post} and the raid turned back.`;
    } else if (r.outcome === 'walled') {
      why = `${wallsOnSide(w, r.side).length + 1} wall segments on the ${r.side} side held them off`;
      text = `Your plan held: the ${r.side} wall turned the raid back (one segment was smashed).`;
    } else if (r.outcome === 'trapped') {
      why = `a trap on the ${r.side} side caught them`;
      text = `Your plan held: a trap on the ${r.side} side turned the raid back.`;
    } else if (r.outcome === 'fled') {
      if (r.size < p.fleeAt) {
        held = false;
        why = `he is afraid of Grim and ran from ${r.size} raiders although your rule said flee at ${p.fleeAt}+`;
        text = `Plan broke because Bosse is afraid of Grim: he ran from ${r.size} raider${r.size > 1 ? 's' : ''} although your rule said flee at ${p.fleeAt}+. We lost ${lossText(r.losses)}.`;
      } else {
        held = false;
        partly = true;
        why = `${r.size} raiders came, your rule said flee at ${p.fleeAt}+, and the stores paid for it`;
        const run = (w.threat?.history || []).slice().reverse().findIndex((h) => h.outcome !== 'fled');
        const streak = run === -1 ? (w.threat?.history || []).length : run;
        text = `Your plan partly held: ${r.size} raiders came from the ${r.side}, so Bosse fled as ordered and was unharmed, but we lost ${lossText(r.losses)}.${streak >= 2 ? ` That is ${streak} nights in a row of running; ${r.reason ? r.reason.charAt(0).toLowerCase() + r.reason.slice(1) : 'Grim is learning'}.` : r.reason ? ` ${r.reason}.` : ''}`;
      }
    } else if (r.outcome === 'wrongside') {
      held = false;
      why = r.why;
      text = `Plan broke because the raiders came from the ${r.side} but Bosse guarded ${post}. We lost ${lossText(r.losses)}.`;
    } else if (r.outcome === 'overwhelmed') {
      held = false;
      why = `${r.size} raiders outnumbered him and ${p.fleeAt ? `your flee rule only kicks in at ${p.fleeAt}+` : 'the plan had no flee rule'}`;
      text = `Plan broke because ${r.size} raiders outnumbered Bosse and ${p.fleeAt ? `your flee rule only kicks in at ${p.fleeAt}+` : 'the plan had no flee rule'}. He took ${r.hp} damage and we lost ${lossText(r.losses)}.`;
    } else {
      held = false;
      why = r.why;
      text = `Plan broke because ${r.why}. We lost ${lossText(r.losses)}.`;
    }
  } else if (s.onPost / s.total >= 0.6) {
    why = 'no raiders came and Bosse kept his post';
    text = `Your plan held: Bosse watched ${post} all night and nothing came.`;
  } else if (s.onPost / s.total >= 0.3) {
    held = false;
    partly = true;
    why = `no raiders came, but Bosse only kept his post for ${s.onPost} of ${s.total} night hours`;
    text = `Your plan partly held: nothing came, but Bosse only watched ${post} for ${s.onPost} of ${s.total} night hours.`;
  } else {
    held = false;
    why = s.why ? `${s.why} and left his post after ${s.onPost} of ${s.total} night hours` : `he only kept his post for ${s.onPost} of ${s.total} night hours`;
    text = `Plan broke because ${why}.`;
  }
  w.lastVerdict = { tick: w.tick, held, grade: held ? 'held' : partly ? 'partly' : 'broke', text, why };
  log(w, 'Bosse', held ? 'night plan held' : partly ? 'night plan partly held' : 'night plan broke', regionsObj('cabin'), {
    kind: 'plan',
    because: becauseOf(w, why, 'plan'),
    text,
  });
}
// Dusk (or a plan set after dusk) interrupts a long routine job so Bosse is really on his post.
function interruptForPlan(w) {
  const b = w.actors[0], act = b.action;
  if (!planActive(w) || !act || ['sleep', 'eat', 'guard_cabin', 'hide'].includes(act.type) || (act.type === 'walk_to' && act.post)) return;
  if (!act.routine && !['walk_to', 'wait'].includes(act.type) && act.orderId) b.plan.unshift({ ...act, remaining: undefined });
  b.action = null;
}
export function setNightPlan(w, plan, source = 'written', text = '') {
  ensureState(w);
  if (!plan) {
    w.nightPlan = null;
    w.nightFled = null;
    return null;
  }
  w.nightPlan = { id: 'np' + (w.nextPlanId = (w.nextPlanId || 0) + 1), ...plan, text, source, createdTick: w.tick, summary: describePlan(plan) };
  log(w, 'Bosse', 'night plan set', regionsObj('cabin'), { text: `Night plan: ${w.nightPlan.summary}` });
  w.choices.push({ tick: w.tick, type: 'nightplan', planId: w.nightPlan.id, what: text || w.nightPlan.summary });
  interruptForPlan(w);
  return w.nightPlan;
}

export function tick(w, count = 1) {
  ensureState(w);
  curW = w;
  w.pois ||= [];
  w.grudge ||= 0;
  for (const a of w.actors) {
    a.rules ||= { avoid: [], trust: {} };
    a.rules.avoid ||= [];
    a.rules.trust ||= {};
  }
  for (let z = 0; z < count; z++) {
    w.tick++;
    if (w.thread && w.tick >= w.thread.expiresTick) resolveThread(w, 'ignore');
    // A live thread is left open (default 40 game-hours) so a ~40-hour absence still finds the hook.
    // A new card is only dealt at 08:00 when the previous one has already expired (issue #19).
    if (w.tick % 144 === 48 && !w.season?.over && !w.thread) createDilemma(w);
    if (w.focus && w.tick - w.focus.tick >= 30) w.focus = null;
    for (const d of w.delayed.filter((d) => d.tick <= w.tick)) {
      if (d.type === 'thread_food') {
        w.cabin.storage.food += 2;
        log(w, 'Sten', 'delivered food', regionsObj('cabin'), {
          kind: 'thread',
          because: d.because,
          sv: 'Sten brought 2 food because I gave him stone.',
        });
      }
      if (d.type === 'thread_favor') {
        w.cabin.storage.food++;
        log(w, 'Viktor', 'returned favor', regionsObj('cabin'), {
          kind: 'thread',
          because: d.because,
          sv: 'Viktor gave me 1 food because I settled the debt.',
        });
      }
      if (d.type === 'ally_food') {
        w.cabin.storage.food += 2;
        log(w, 'Sten', 'brought 2 food to the cabin', regionsObj('cabin'), {
          kind: 'consequence',
          because: {
            day: Math.floor(d.origin / 144) + 1,
            what: 'Bosse helped Sten through two friendly interactions',
          },
          sv: 'Sten brought 2 food because Bosse helped him twice.',
        });
      }
      if (d.type === 'later') applyLater(w, d);
      if (d.type === 'cheat')
        log(
          w,
          d.who,
          `noticed Viktor cheated because of the trade on ${clock(d.origin).split(' ').slice(0, 2).join(' ')}`,
          regionsObj('lake'),
          {
            kind: 'consequence',
            because: becauseOf(w, 'you traded with Viktor', 'event', { day: Math.floor(d.origin / 144) + 1 }),
            sv: 'Viktor cheated because Bosse traded with him earlier.',
          },
        );
      if (d.type === 'favor') {
        let v = w.actors.find((a) => a.name === 'Viktor');
        log(w, 'Viktor', 'remembered the trade and offered Bosse a future favor', v, {
          kind: 'consequence',
          because: becauseOf(w, 'you traded with Viktor', 'event', { day: Math.floor(d.origin / 144) + 1 }),
          sv: 'Viktor offered a favor because Bosse traded with him.',
        });
      }
      if (d.type === 'gossip') {
        let g = w.actors.find((a) => a.name === 'Grim'),
          v = w.actors.find((a) => a.name === 'Viktor');
        g.memories.push({ tick: w.tick, who: 'Viktor', what: 'Bosse cabin is full of food' });
        log(w, 'Viktor', 'told Grim that Bosse’s cabin is full of food', g);
      }
    }
    w.delayed = w.delayed.filter((d) => d.tick > w.tick);
    if (w.tick % 144 === 138) {
      let m = w.actors.find((a) => a.name === 'Mira'),
        b = w.actors[0];
      if (
        near(m, regions.cabin) &&
        !w.cabin.lock &&
        !(near(b, regions.cabin) && b.action?.type === 'guard_cabin') &&
        w.cabin.storage.food > 0
      ) {
        w.cabin.storage.food--;
        m.inventory.food = Math.min(10, m.inventory.food + 1);
        let find = m.memories.find((x) => /found .* at the/.test(x.what));
        const because = becauseOf(
          w,
          find ? `${find.who} ${find.what}; the cabin was unguarded` : 'the cabin had food and was unguarded',
          'theft',
          { day: Math.floor((find ? find.tick : w.tick) / 144) + 1 },
        );
        log(
          w,
          'Mira',
          `stole 1 food from the unguarded cabin${find ? ` because of the loot found on ${clock(find.tick).split(' ').slice(0, 2).join(' ')}` : ''}`,
          regionsObj('cabin'),
          {
            kind: 'consequence',
            because,
            text: `Mira stole 1 food because ${because.what}.`,
          },
        );
      }
    }
    if (w.cabin.walls > 0 && w.tick - (w.cabin.lastWallCare ?? (w.cabin.lastWallCare = w.tick)) >= 360) {
      w.cabin.walls--;
      w.cabin.lastWallCare = w.tick;
      log(w, 'Cabin', 'walls decayed by one level', regionsObj('cabin'));
    }
    for (let i = 0; i < w.actors.length; i++)
      for (let j = i + 1; j < w.actors.length; j++) {
        let a = w.actors[i],
          b = w.actors[j];
        if (dist(a, b) <= 1 && w.tick % 12 === 0) {
          for (let [from, to] of [
            [a, b],
            [b, a],
          ]) {
            let memory = from.memories.find(
              (m) =>
                /^found .* at the/.test(m.what) &&
                !to.memories.some((x) => x.tick === m.tick && x.what === m.what),
            );
            if (memory) {
              to.memories.push(memory);
              log(w, from.name, `told ${to.name} that ${memory.who} ${memory.what} because they met`, from, {
                kind: 'consequence',
              });
            }
          }
        }
      }
    for (const a of w.actors) {
      a.hunger = Math.min(100, a.hunger + 0.16);
      a.energy = Math.max(0, a.energy - (w.goal.next && night(w.tick) ? 0.24 : 0.12));
      if (a.hunger >= 100) {
        a.hp = Math.max(0, a.hp - 0.12);
        a.lastDamage = { what: 'hunger', because: 'of hunger because the stores ran dry' };
      }
      if (a.dead) continue;
      if (!a.action) {
        let next = a.plan.shift();
        if (
          next &&
          ((a.hunger > 85 &&
            (a.inventory.food || a.inventory.fish || (near(a, regions.cabin) && w.cabin.storage.food))) ||
            a.energy < 10)
        ) {
          a.plan.unshift(next);
          log(w, a.name, 'postponed orders to survive', a);
          next = routine(w, a);
        }
        let first = next || routine(w, a);
        if (!next && a.name === 'Bosse' && !['eat', 'sleep'].includes(first.type)) first = chooseSkill(w, a) || first;
        start(w, a, first);
      }
      let s = a.action;
      if (s) s.label = s.labelSv = actionLabels[s.type] || s.type;
      if (!s) continue;
      if (s.type === 'walk_to') {
        walkStep(a, s);
        if (s.remaining <= 0) {
          a.action = null;
          log(w, a.name, `arrived at ${s.region || s.npc || 'his post'}`, a);
          finishSkillRun(w, a, s);
        }
      } else if (--s.remaining <= 0) {
        a.action = null;
        completeStep(w, a, s);
      }
    }
    // Raids: decided at 16:40 (forecast: tracks from one side), launched at dusk, resolved when raiders arrive
    // at the approach tile on that side. A night plan changes how Bosse meets them.
    if (w.tick % 144 === 100) {
      planRaid(w);
      const rp = w.raidPlan;
      if (rp?.raid) {
        w.raidForecast = { side: rp.side, size: rp.size, tick: w.tick };
        log(w, 'Grim', 'left tracks near the cabin', regionsObj('cabin'), {
          kind: 'forecast',
          because: becauseOf(w, rp.reason || 'Grim is short on supplies', 'raid'),
          text: `Fresh tracks lead in from the ${rp.side}: ${rp.size} set${rp.size > 1 ? 's' : ''} of footprints. ${rp.reason || 'Grim is short on supplies'}.`,
        });
      }
    }
    if (w.tick % 144 === 120) {
      let grim = w.actors.find((a) => a.name === 'Grim');
      if (!w.raidPlan || w.raidPlan.tick < w.tick - 40) planRaid(w);
      const rp = w.raidPlan;
      if (rp.held) {
        log(w, 'Grim', 'held back from raiding the cabin', grim, {
          kind: 'consequence',
          because: { what: rp.holdWhy || 'he respects Bosse the Thief' },
          text: rp.holdText || 'Grim held back from raiding because he respects Bosse the Thief.',
        });
      } else if (rp.raid) {
        grim.raiding = true;
        grim.action = null;
        grim.plan = [];
        if (w.grudge > 0) {
          let mira = w.actors.find((a) => a.name === 'Mira');
          mira.raiding = true;
          mira.action = null;
          mira.plan = [];
        }
        w.raidSize = rp.size;
        log(w, 'Grim', 'set out toward the cabin', grim, {
          kind: 'raid',
          because: { what: 'Grim seeks supplies' },
          sv: `Grim is heading to the cabin from the ${rp.side} for supplies${rp.size > 1 ? ` with ${rp.size - 1} other${rp.size > 2 ? 's' : ''}` : ''}.`,
        });
      }
    }
    const raiders = w.actors.filter((a) => a.raiding);
    if (raiders.length) {
      const rp = w.raidPlan || { side: 'east', size: 1 };
      const [ax, ay] = nearestWalkable(gridFor(w), ...(POST[rp.side] || POST.east)) || POST.east;
      const b = w.actors[0];
      // Bosse reads the plan when raiders come into view.
      if (w.nightPlan?.fleeAt && !w.nightFled && planActive(w) && raiders.some((r) => dist(r, b) <= 14)) {
        const afraid = w.grudge > 0;
        const threshold = Math.max(1, w.nightPlan.fleeAt - (afraid ? 1 : 0));
        if ((w.raidSize || 1) >= threshold) {
          w.nightFled = { tick: w.tick, size: w.raidSize || 1, threshold, bent: afraid && threshold < w.nightPlan.fleeAt };
          b.action = null;
          log(w, 'Bosse', 'fled to the forest', b, {
            kind: 'trait',
            because: { what: `${w.raidSize} raiders came and the plan said flee at ${threshold}+` },
            text: `Bosse fled to the forest because ${w.raidSize} raiders were coming.`,
          });
        }
      }
      let arrived = null;
      for (const raider of raiders) {
        if (dist(raider, { x: ax, y: ay }) > 1) {
          raider.action = {
            type: 'walk_to',
            region: 'cabin',
            x: ax,
            y: ay,
            remaining: Math.ceil(dist(raider, { x: ax, y: ay }) / 2),
            label: 'Heading to the cabin',
            labelSv: 'Heading to the cabin',
            path: raider.action?.path,
            pathKey: raider.action?.pathKey,
          };
          walkStep(raider, raider.action);
        } else if (!arrived) arrived = raider;
      }
      if (arrived) resolveRaid(w, arrived, rp);
    }
    if (w.tick % 144 === 108) interruptForPlan(w);
    nightWatch(w);
    seasonStep(w, log, regionsObj);
    fnStep(w, log);
    refreshUsage(w);
    if (w.tick % 288 === 0 && w.rep.notoriety > 0) w.rep.notoriety = Math.max(0, w.rep.notoriety - 1);
    updateGoal(w);
    let g = w.goal;
    for (const [key, met] of [
      ['foodMilestone', g.foodHave >= g.foodNeeded],
      ['goodsMilestone', g.goodsHave >= g.goodsNeeded],
    ])
      if (met && !g[key]) {
        g[key] = true;
        log(w, 'Bosse', `caravan ${key} reached`, regionsObj('cabin'), {
          kind: 'goal',
          because: { day: Math.floor(w.tick / 144) + 1, what: 'gathering and trade orders' },
          sv: `The caravan's ${key === 'foodMilestone' ? 'food' : 'goods'} target was reached because of your orders.`,
        });
      }
    if (w.tick >= g.arrivesTick && g.status === 'waiting') {
      let full = g.foodHave >= g.foodNeeded && g.goodsHave >= g.goodsNeeded,
        partial = g.foodHave >= g.foodNeeded || g.goodsHave >= g.goodsNeeded;
      g.status = full ? 'joined' : 'missed';
      g.outcome = full ? 'full' : partial ? 'partial' : 'missed';
      g.reward = full ? 'Stone axe and seeds' : partial ? 'Seeds and a debt' : 'No reward';
      let b = w.actors[0],
        c = w.cabin.storage;
      if (full) {
        b.stoneAxe = true;
        b.axe = true;
        c.seeds = (c.seeds || 0) + 1;
      } else if (partial) {
        c.seeds = (c.seeds || 0) + 1;
        g.debt = true;
      } else {
        let k = ['food', 'wood', 'scrap'].find((k) => c[k] > 0);
        if (k) c[k]--;
        b.hunger = Math.min(100, b.hunger + 15);
      }
      let because = { what: `${g.foodHave} food and ${g.goodsHave} goods on arrival` };
      let text = full
        ? `The caravan gave me a stone axe and seeds because we had ${g.foodHave} food and ${g.goodsHave} goods.`
        : partial
          ? `The caravan gave me seeds and a debt because we had only ${g.foodHave} food and ${g.goodsHave} goods.`
          : `The caravan took a share and I went hungry because we had only ${g.foodHave} food and ${g.goodsHave} goods.`;
      g.dramatic = {
        kind: 'caravan',
        outcome: g.outcome,
        title: 'The caravan has arrived',
        text,
        reward: g.reward,
        because,
      };
      g.next = {
        id: 'winter',
        name: translate('winter'),
        hint: translate('winterHint'),
        deadlineTick: 1296,
        deadlineClock: clock(1296),
        needs: { food: 20, firewood: 20, wallLevel: 3 },
        have: {},
      };
      w.nextGoal = g.next;
      log(w, 'Bosse', `caravan ${g.outcome}`, regionsObj('cabin'), {
        kind: 'caravan',
        because,
        sv: text,
        dramatic: g.dramatic,
      });
      log(w, 'Bosse', 'first frost', regionsObj('cabin'), {
        kind: 'good',
        because: { what: 'winter is approaching' },
        sv: 'The first frost arrived because winter is approaching; cold nights drain more energy.',
      });
      updateGoal(w);
    }
  }
  return w;
}
function regionsObj(name) {
  let [x, y] = regions[name];
  return { x, y };
}
export function queueOrder(w, plan, rules = {}) {
  let b = w.actors[0];
  b.rules ||= { avoid: [], trust: {} };
  b.rules.avoid ||= [];
  b.rules.trust ||= {};
  if (rules.curfew !== undefined) b.rules.curfew = rules.curfew;
  if (rules.keepFood !== undefined) b.rules.keepFood = rules.keepFood;
  for (let n of rules.unavoid || [])
    b.rules.avoid = b.rules.avoid.filter((x) => x.toLowerCase() !== n.toLowerCase());
  for (let [name, v] of Object.entries(rules.trust || {})) b.rules.trust[name] = v;
  for (let n of rules.avoid || []) if (!b.rules.avoid.includes(n)) b.rules.avoid.push(n);
  if (w.thread?.kind === 'dilemma') {
    const option = optionFor(w.thread, rules._text || '');
    if (option) {
      const resolution = resolveThread(w, option[0]);
      return { ok: true, message: 'Dilemma resolved.', plan: [], deviations: [], dilemmaReply: resolution };
    }
  }
  if (new Set(b.plan.map((s) => s.orderId).filter(Boolean)).size >= 3)
    return { ok: false, message: 'Three pending orders already queued.' };
  ensureState(w);
  // Temperament rules (issue #6). Each trait has ONE clear trigger, says it in the reply and in the because, and
  // can be beaten: repeat the order, or insist / give a reason ("now", "please", "because ...").
  const insisted = w.lastOrderText === rules._text || /\b(because|please|right now|i mean it|trust me|that.s an order)\b/i.test(rules._text || '');
  w.lastOrderText = rules._text;
  const repeated = insisted;
  const hours = (ticks) => (ticks <= 1 ? 'under an hour' : ticks <= 3 ? 'about an hour' : `about ${Math.round((ticks * 10) / 60)} hours`);
  const beat = 'Repeat the order or give me a reason ("because...") and I will do it.';
  let deviations = [], notes = [];
  const dev = (trait, why, say) => { deviations.push(`${trait}: ${why}`); notes.push({ trait, why, say }); };
  if (/\b(gift|give away|give .* to)\b/i.test(rules._text || '')) {
    plan = [];
    dev('greedy', 'refuses to give away supplies: he never hands out free supplies, trade them instead', "I'm greedy: I never give supplies away for free. Trade them instead.");
    w.choices.push({ tick: w.tick, type: 'refusal', what: 'refused gift order' });
  }
  // stubborn: only when he is mid-job with 4+ ticks left on something you did not queue. Shorter jobs, walks and
  // routine chores are dropped at once, so most orders start immediately.
  const cur = b.action;
  const ownJob = cur && !b.plan.length && !cur.orderId && !cur.skillId;
  const left = cur?.remaining || 0;
  if (ownJob && cur.type !== 'walk_to' && left >= 4 && !repeated) {
    const label = actionLabels[cur.type]?.toLowerCase() || cur.type.replaceAll('_', ' ');
    dev('stubborn', `finishes the current task first: ${label} still has ${left} ticks (${hours(left)}) left and he never drops a job with 4+ ticks left`, `I'm stubborn: I won't drop a job that still has ${hours(left)} left, so I'll finish ${label} first, then do this. ${beat}`);
  } else if (ownJob && !['sleep', 'guard_cabin'].includes(cur.type)) {
    b.action = null; // routine work is interrupted so the order starts now
  }
  const sten = w.actors.find((a) => a.name === 'Sten');
  plan = plan.filter((s) => {
    if (s.type === 'pay_tribute' && !repeated) {
      dev('stubborn', 'refuses tribute until ordered twice: his pride will not let him grovel to Grim the first time', `I'm stubborn: I won't grovel to Grim the first time. ${beat}`);
      return false;
    }
    if (s.type === 'guard_cabin' && s.tonight && w.grudge >= 2 && !sten.ally && !repeated) {
      dev('afraid_of_grim', `refuses to guard alone at night until ordered twice: Grim's grudge is ${w.grudge} (he is bringing friends) and Sten is not on your side`, `I'm afraid of Grim: his grudge is at ${w.grudge}, he will bring friends, and Sten isn't backing us. ${beat} Befriending Sten or paying Grim tribute also settles me.`);
      return false;
    }
    if ((s.region === 'mountain' || s.region === 'town' || s.type === 'mine_stone' || s.type === 'scavenge') && w.grudge >= 2 && !repeated) {
      dev('afraid_of_grim', `avoids the east: Grim's grudge is ${w.grudge} and the mountain and town roads pass his camp`, `I'm afraid of Grim: his grudge is at ${w.grudge} and that road passes his camp. ${beat} Paying him tribute calms me too.`);
      return false;
    }
    if (s.type === 'trade_with' && s.want === 'food' && s.give === 'fish' && b.inventory.wood > 0) {
      s.give = 'wood';
      dev('greedy', 'offers wood instead of fish: greedy, he keeps the fish and pays in wood when he has it', "I'm greedy: I'll offer wood instead of fish.");
    }
    if (s.type === 'trade_with' && s.give === 'food') {
      dev('greedy', 'hoards food: he will not trade away food (greedy); offer fish, wood or scrap', "I'm greedy: I won't trade away food. Offer fish, wood or scrap instead.");
      return false;
    }
    return true;
  });
  for (const n of notes)
    log(w, 'Bosse', `${n.trait}: ${n.why}`, b, {
      kind: 'trait',
      text: `Bosse (${n.trait}) ${n.why}.`,
      because: { day: Math.floor(w.tick / 144) + 1, what: `${n.trait}: ${n.why}`, trigger: n.trait },
    });
  let orderId = (w.nextOrderId = (w.nextOrderId || 0) + 1);
  b.plan.push(...plan.map((s) => ({ ...s, orderId })));
  w.choices.push({ tick: w.tick, type: 'order', id: orderId, what: rules._text, plan });
  if (w.thread) {
    let t = w.thread,
      decline = /tacka? nej|avböj|neka|decline|refuse/i.test(rules._text || '');
    if (decline) resolveThread(w, 'decline');
    else if (
      plan.some(
        (s) =>
          (['trade_with', 'talk_to'].includes(s.type) && s.npc?.toLowerCase() === t.npc.toLowerCase()) ||
          (s.type === 'pay_tribute' && t.npc === 'Grim'),
      )
    )
      resolveThread(w, 'accept');
  }
  return { ok: true, message: 'Order queued.', plan, deviations, deviationSay: notes.map((n) => n.say).filter(Boolean) };
}

export function resolveThread(w, choice) {
  let t = w.thread;
  if (!t) return;
  if (t.kind === 'dilemma') return resolveDilemma(w, choice);
  const because = { threadId: t.id, choice, playerChoice: choice, text: choice === 'ignore' ? 'you did not answer' : `you chose ${choice}`, what: choice === 'ignore' ? 'you did not answer before the deadline' : `you chose ${choice}` };
  const text = `${t.npc}'s offer ended because ${because.what}.`;
  w.resolvedLast = { id: t.id, npc: t.npc, choice, tick: w.tick, text };
  log(w, t.npc, `thread ${choice}`, t.where || regionsObj('cabin'), { kind: 'thread', because, text });
  w.thread = null;
  return text;
}

function createDilemma(w, forced) {
  const d = forced || fnFollowup(w) || pickDilemma(w);
  w.dilemmaHistory ||= [];
  w.dilemmaHistory.push(d.id);
  const location = regionsObj('cabin');
  w.thread = { id: `dilemma-${w.tick}`, dilemmaId: d.id, kind: 'dilemma', npc: d.npc,
    title: d.title, text: d.textFor ? d.textFor(w) : d.text, short: d.shortFor ? d.shortFor(w) : d.short || null, createdTick: w.tick, expiresTick: w.tick + (d.ttl || 240),
    expiresClock: clock(w.tick + (d.ttl || 240)), where: location,
    options: d.options.map(([id,label,order,hint,,,,short]) => ({ id, label, short: short || null, order, hint: hint + (laterFor(d.id, id)?.hint ? ' ' + laterFor(d.id, id).hint : '') })),
    stakes: { answer: d.fn ? '' : d.options.map(o => o[3] + (laterFor(d.id, o[0])?.hint ? ' ' + laterFor(d.id, o[0]).hint : '')).join(' '), ignore: d.ignore.text + (laterFor(d.id, 'ignore') ? ' It may get worse.' : '') },
    resolvedLast: w.resolvedLast || null };
  log(w, d.npc, 'dilemma appeared', location, { kind:'thread', text: w.thread.text,
    because: { what: `day ${Math.floor(w.tick / 144) + 1} brought "${d.title}"` } });
}
function resolveDilemma(w, choice) {
  const thread = w.thread, d = definition(thread);
  const option = d.options.find(o => o[0] === choice);
  const effect = option ? option[5] : d.ignore;
  const b = w.actors[0], storage = w.cabin.storage;
  const costs = ['food','wood','stone','scrap'].filter(k => (effect[k] || 0) < 0);
  const canPay = costs.every(k => storage[k] + b.inventory[k] >= -effect[k]);
  let text;
  if (!canPay && option) {
    text = `I could not ${option[1].toLowerCase()} because I lacked the supplies; the opportunity passed.`;
  } else {
    const before = { ...storage, carriedFood: b.inventory.food, walls: w.cabin.walls };
    for (const k of ['food','wood','stone','scrap']) {
      let amount = effect[k] || 0;
      if (amount < 0) {
        const fromStorage = Math.min(storage[k], -amount);
        storage[k] -= fromStorage;
        b.inventory[k] = Math.max(0, b.inventory[k] + amount + fromStorage);
      } else storage[k] = Math.min(30, storage[k] + amount);
    }
    if (effect.wall) w.cabin.walls = Math.max(0, Math.min(5, w.cabin.walls + effect.wall));
    if (effect.grudge) w.grudge = Math.max(0, w.grudge + effect.grudge);
    if (effect.ally) w.actors.find(a => a.name === effect.ally).ally = true;
    if (effect.unally) w.actors.find(a => a.name === effect.unally).ally = false;
    if (effect.debt) w.actors.find(a => a.name === 'Viktor').debtOutstanding = true;
    text = option ? option[6] : effect.text;
    if (!option && !canPay) text = `I ignored ${thread.title.toLowerCase()}; the situation cost whatever supplies were available.`;
    if (effect.wall < 0 && before.walls === 0) text = `The ${thread.title.toLowerCase()} could not damage the already ruined wall because I ${option ? 'chose ' + option[1].toLowerCase() : 'did not answer'}.`; 
  }
  fnResolve(w, d, choice);
  const reaction = choice === 'ignore' ? 'I should have made up my mind.' :
    d.id === 'truce' ? 'Grim scares me, but I heard your decision.' :
    costs.length ? 'I hate parting with supplies, but I will do it.' : '';
  const because = { threadId: thread.id, choiceId: choice, playerChoice: choice,
    text: option ? option[1] : 'Ignored until expiry', what: option ? `you chose to ${option[1][0].toLowerCase()}${option[1].slice(1)}` : 'you did not answer before the deadline' };
  w.choices.push({ tick:w.tick, type:'response', threadId:thread.id, choice });
  const later = canPay || !option ? laterFor(d.id, choice) : null;
  if (later) w.delayed.push({ tick: w.tick + later.after, type: 'later', later, threadId: thread.id, choice, origin: w.tick });
  w.ignoredStreak = choice === 'ignore' ? (w.ignoredStreak || 0) + 1 : 0;
  w.resolvedLast = { id:thread.id, npc:thread.npc, choice, tick:w.tick, text };
  log(w, thread.npc, `dilemma ${choice}`, thread.where, { kind:'thread', because, text: `${text} ${reaction}`.trim() });
  w.thread = null;
  return `${text} ${reaction}`.trim();
}

// A delayed consequence of a dilemma answer; its log line names the player's choice (see followups.js).
function applyLater(w, d) {
  const { later } = d, e = later.effect, c = w.cabin.storage, b = w.actors[0];
  for (const k of ['food', 'wood', 'stone', 'scrap']) {
    const n = e[k] || 0;
    if (n > 0) c[k] = Math.min(30, c[k] + n);
    if (n < 0) {
      const fromStore = Math.min(c[k], -n);
      c[k] -= fromStore;
      b.inventory[k] = Math.max(0, b.inventory[k] - (-n - fromStore));
    }
  }
  if (e.grudge) w.grudge = Math.max(0, w.grudge + e.grudge);
  if (e.wall) w.cabin.walls = Math.max(0, Math.min(5, w.cabin.walls + e.wall));
  if (e.settleDebt) {
    const v = w.actors.find((a) => a.name === 'Viktor');
    if (v) v.debtOutstanding = false;
    b.rules.trust.viktor = 'low';
  }
  if (e.raidHold) {
    w.raidHold = w.tick + e.raidHold;
    w.raidHoldWhy = later.because;
  }
  log(w, later.who, `follow-up: ${d.choice}`, regionsObj('cabin'), {
    kind: 'consequence',
    because: { what: later.because, choice: d.choice, threadId: d.threadId, playerChoice: d.choice },
    text: later.text,
  });
}

// "Caravan: 4/10 food, 3/6 goods, 1.5 days left. Still short: 6 food, 3 goods." (issue #5)
function caravanProgress(w, g) {
  const left = Math.max(0, g.arrivesTick - w.tick);
  const t = left >= 144 ? `${(left / 144).toFixed(1)} days` : `${Math.max(1, Math.round(left / 6))} hours`;
  const short = [g.foodNeeded - g.foodHave > 0 && `${g.foodNeeded - g.foodHave} food`, g.goodsNeeded - g.goodsHave > 0 && `${g.goodsNeeded - g.goodsHave} goods`].filter(Boolean);
  return `Caravan: ${g.foodHave}/${g.foodNeeded} food, ${g.goodsHave}/${g.goodsNeeded} goods, ${t} left.${short.length ? ` Still short: ${short.join(', ')}.` : ' Everything is ready.'}`;
}

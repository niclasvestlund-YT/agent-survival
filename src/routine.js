// Bosse's default routine: what he does when nothing is queued and no skill fires (issue #1).
// Pure decision function: reads the world, returns the next step, never mutates state and never uses randomness
// (variety comes from the day/tick, so the same seed + same orders still gives the same world).
// Queued orders, standing rules and skills all override this (see tick() in sim.js).

const ITEMS = ['wood', 'stone', 'food', 'fish', 'scrap'];
const stock = (w, a, k) => a.inventory[k] + w.cabin.storage[k];
const foodTotal = (w, a) => stock(w, a, 'food') + stock(w, a, 'fish');

/**
 * @param ctx {near, regions, night, planActive} helpers from sim.js
 * @returns a step like {type:'fish'} (sim.js start() handles walking and resource checks)
 */
export function bosseRoutine(w, a, ctx) {
  const { near, regions, night } = ctx;
  const c = w.cabin.storage;
  const atCabin = near(a, regions.cabin);
  const isNight = night(w.tick);
  const t = w.tick % 144;
  const dusk = t >= 108 || t < 36; // from 18:00 he heads home and keeps to cabin chores
  const cap = w.cabin.chest ? 30 : 20;
  const keep = a.rules?.keepFood || 0;
  // Survival basics only: the caravan and other goals are for the player's orders and skills to chase.
  const foodTarget = Math.max(4, keep + 3);
  // Far trips only when he can be home before dusk (round trip in ticks: lake 26, town 28, mountain 44).
  const tripOk = (cost) => t >= 36 && t + cost <= 106;
  const afraidEast = w.grudge > 0; // afraid_of_grim: stays away from the mountain and town while Grim holds a grudge
  const carried = ITEMS.reduce((n, k) => n + a.inventory[k], 0);

  // 1. curfew rule: stay at the cabin at night
  if (a.rules?.curfew && isNight) return { type: atCabin ? 'wait' : 'walk_to', region: 'cabin' };

  // 2. hungry with an empty bag and food at the cabin: go home so he can eat
  if (a.hunger > 65 && !a.inventory.food && !a.inventory.fish && (c.food || c.fish) && !atCabin)
    return { type: 'walk_to', region: 'cabin' };

  // 3. bring the haul home before it fills the bag (bag holds 10 of each)
  const full =
    a.inventory.wood >= 6 ||
    a.inventory.stone >= 4 ||
    a.inventory.scrap >= 3 ||
    a.inventory.food + a.inventory.fish >= 3 ||
    (carried >= 4 && dusk);
  const room = ITEMS.some((k) => a.inventory[k] > 0 && c[k] < cap);
  if (full && room) return { type: 'store_items', region: 'cabin' };

  // 4. keep the pantry stocked: fish when food is below target and he can be home before dusk
  if (foodTotal(w, a) < foodTarget && tripOk(26)) return { type: 'fish' };

  // 5. wall upkeep and cabin projects use stored wood, so they are the sink once wood piles up
  if (c.wood >= 2 && w.cabin.walls < 2) return { type: 'repair_wall' };
  if (c.wood >= 8 && w.cabin.walls < 4) return { type: 'repair_wall' };
  // Stone is caravan "goods" while the caravan waits: projects that burn stone only run if the goal keeps its margin.
  const goal = w.goal && w.goal.status === 'waiting' ? w.goal : null;
  const slack = goal ? (goal.goodsTotal ?? 0) - goal.goodsNeeded : 99;
  if (c.wood >= 10 && c.stone >= 3 && w.cabin.walls < 5 && slack >= 1) return { type: 'build_wall' };
  if (!a.axe && c.wood >= 2 && c.stone >= 1 && slack >= 1) return { type: 'craft_axe' };
  if (c.wood >= 6 && c.stone >= 2 && slack >= 2 && !(w.cabin.lock && w.cabin.chest && w.cabin.strongWalls))
    return { type: 'upgrade_cabin' };

  // 6. night: stay close to home (wood, then sleep or rest)
  if (isNight) {
    if (a.energy < 95) return { type: 'sleep', region: 'cabin' };
    if (stock(w, a, 'wood') < cap - 2) return { type: 'chop_wood' };
    return { type: atCabin ? 'wait' : 'walk_to', region: 'cabin' };
  }

  // 7. vary the work by the hour so he is never stuck on one chore at a cap
  const wanted = [];
  if (stock(w, a, 'wood') < cap - 2) wanted.push('chop_wood');
  if (stock(w, a, 'stone') < 8 && !afraidEast && tripOk(44)) wanted.push('mine_stone');
  if (foodTotal(w, a) < 16 && tripOk(26)) wanted.push('fish');
  if (!afraidEast && stock(w, a, 'scrap') < 6 && tripOk(28)) wanted.push('scavenge');
  if (!wanted.length) {
    // nothing useful left before dusk: rest at the cabin (a real rest if he is tired, else just wait)
    if (!atCabin) return { type: 'walk_to', region: 'cabin' };
    return { type: a.energy < 95 ? 'sleep' : 'wait', region: 'cabin' };
  }
  return { type: wanted[Math.floor(w.tick / 6) % wanted.length] };
}

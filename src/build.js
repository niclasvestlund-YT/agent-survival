// Online building: wall segments, traps and fields on tiles near the cabin. Pathfinding-aware:
// walls block movement (dynamic A* grid) and may never wall Bosse off from the places he needs.
import { worldGrid, findPath, isWalkable } from './path.js';
import { POST } from './nightplan.js';

export const COSTS = { wall: { wood: 2 }, trap: { wood: 2, stone: 1 }, field: { wood: 2 } };
export const LIMITS = { wall: 24, trap: 4, field: 4 };
export const AREA = { x0: 2, x1: 12, y0: 9, y1: 21 }; // within ~6 tiles of the cabin
const KEEP_OPEN = [[4, 17], [5, 17], [4, 18], [7, 16], [7, 17], [6, 16], [8, 16], [6, 17], [8, 17], ...Object.values(POST)];
const DESTINATIONS = [[7, 6], [27, 13], [24, 23], [34, 5], [12, 15]]; // forest, lake, town, mountain, meadow
const DOOR = [7, 16];

export const ensureBuild = (w) => (w.build ||= { walls: [], traps: [], fields: [], version: 0 });
const cell = (s) => s.x + ',' + s.y;

let cache = { key: null, grid: null };
/** A* grid = static world + placed wall segments. */
export function gridFor(w) {
  const b = ensureBuild(w);
  const key = b.walls.map(cell).join(';');
  if (cache.key !== key) {
    const base = worldGrid();
    const blocked = new Uint8Array(base.blocked);
    for (const s of b.walls) blocked[s.y * base.w + s.x] = 1;
    cache = { key, grid: { ...base, blocked } };
  }
  return cache.grid;
}
export const buildKey = (w) => ensureBuild(w).walls.length + ':' + ensureBuild(w).version;

export function sideOf(x, y) {
  const dx = x - 7,
    dy = y - 14.5;
  return Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'east' : 'west') : dy > 0 ? 'south' : 'north';
}
export const wallsOnSide = (w, side) => ensureBuild(w).walls.filter((s) => sideOf(s.x, s.y) === side);
export const trapOnSide = (w, side) => ensureBuild(w).traps.find((t) => !t.spent && sideOf(t.x, t.y) === side);

const have = (w, k) => w.cabin.storage[k] + w.actors[0].inventory[k];
function pay(w, cost) {
  const b = w.actors[0];
  for (const [k, n] of Object.entries(cost)) {
    const fromStore = Math.min(n, w.cabin.storage[k]);
    w.cabin.storage[k] -= fromStore;
    b.inventory[k] -= n - fromStore;
  }
}
const costText = (c) => Object.entries(c).map(([k, n]) => `${n} ${k}`).join(' + ');

/** Validate (and unless dry, place) a structure. Returns {ok, reason?, cost, type, x, y}. */
export function placeStructure(w, type, x, y, { dry = false } = {}) {
  const b = ensureBuild(w);
  const cost = COSTS[type];
  x = Math.round(Number(x));
  y = Math.round(Number(y));
  const fail = (reason) => ({ ok: false, reason, type, x, y, cost });
  if (!cost) return fail(`Unknown structure "${type}" (wall, trap, field)`);
  if (!Number.isFinite(x) || !Number.isFinite(y)) return fail('Pick a tile');
  if (x < AREA.x0 || x > AREA.x1 || y < AREA.y0 || y > AREA.y1) return fail('Too far from the cabin: build within 6 tiles');
  const g = worldGrid();
  if (!isWalkable(g, x, y)) return fail('That tile is blocked by water, trees, rocks or a building');
  if ([...b.walls, ...b.traps, ...b.fields].some((s) => s.x === x && s.y === y)) return fail('Something is already built there');
  if (KEEP_OPEN.some(([kx, ky]) => kx === x && ky === y)) return fail('Keep the cabin door and the guard posts clear');
  if (w.actors.some((a) => a.x === x && a.y === y)) return fail('Someone is standing there');
  if (b[type + 's'].length >= LIMITS[type]) return fail(`You can only have ${LIMITS[type]} ${type}s`);
  for (const [k, n] of Object.entries(cost))
    if (have(w, k) < n) return fail(`Not enough ${k}: need ${costText(cost)}, have ${have(w, k)} ${k}`);
  if (type === 'wall') {
    // pathfinding-aware: the new wall must not seal the door off from anywhere Bosse and the others need to go
    const blocked = new Uint8Array(g.blocked);
    for (const s of b.walls) blocked[s.y * g.w + s.x] = 1;
    blocked[y * g.w + x] = 1;
    const test = { ...g, blocked };
    for (const d of DESTINATIONS)
      if (!findPath(test, DOOR, d)) return fail('That wall would block the way out of the cabin');
  }
  if (dry) return { ok: true, dry: true, type, x, y, cost };
  pay(w, cost);
  const base = { x, y, tick: w.tick, id: type[0] + (w.nextBuildId = (w.nextBuildId || 0) + 1) };
  if (type === 'field') base.readyTick = w.tick + 72;
  b[type + 's'].push(base);
  b.version++;
  return { ok: true, type, x, y, cost, structure: base };
}

export function removeStructure(w, x, y) {
  const b = ensureBuild(w);
  x = Math.round(Number(x));
  y = Math.round(Number(y));
  for (const t of ['walls', 'traps', 'fields']) {
    const i = b[t].findIndex((s) => s.x === x && s.y === y);
    if (i >= 0) {
      b[t].splice(i, 1);
      b.version++;
      return { ok: true, removed: t.slice(0, -1), x, y };
    }
  }
  return { ok: false, reason: 'Nothing built there' };
}

export function smashWall(w, side) {
  const b = ensureBuild(w);
  const i = b.walls.findIndex((s) => sideOf(s.x, s.y) === side);
  if (i >= 0) {
    b.walls.splice(i, 1);
    b.version++;
  }
}

/** Fields: mature after 12 hours, then yield 2 food each at dawn. Returns {n, food} for the log. */
export function harvestFields(w, cap, frozen = false) {
  const ready = ensureBuild(w).fields.filter((f) => w.tick >= f.readyTick);
  if (!ready.length || frozen) return null;
  let food = 0;
  for (const f of ready) {
    const room = cap - w.cabin.storage.food;
    const add = Math.max(0, Math.min(2, room));
    w.cabin.storage.food += add;
    food += add;
    f.yielded = (f.yielded || 0) + add;
  }
  return { n: ready.length, food, since: Math.min(...ready.map((f) => f.tick)) };
}

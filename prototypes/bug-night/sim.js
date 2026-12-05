// Bug Night: pure game logic (no DOM). Tile units; 1 tile = 16 art px. Deterministic given the seed.
// The renderer (game.js) and the test bot (bot.mjs) drive the same API: step, order, place, upgrade, ability, startNight, choose.
export const W = 40, H = 24;
export const CORE = { x: 20, y: 12, tiles: [[19, 11], [20, 11], [19, 12], [20, 12]] };
export const COST = { wall: 2, stone: 4, turret: 6, t2: 8, t3: 14 };
export const TURRET = [null, { range: 5, dmg: 2.5, rate: 1.4 }, { range: 6, dmg: 4, rate: 1.7 }, { range: 7, dmg: 6, rate: 2.2 }];
export const WALL = { wood: 30, stone: 90 };
export const BUG = {
  grunt: { hp: 7, speed: 1.5, dmg: 2.5, rate: 0.9, wallDmg: 1 },
  fast: { hp: 4, speed: 2.9, dmg: 1.5, rate: 0.7, wallDmg: 0.6 },
  tank: { hp: 48, speed: 0.95, dmg: 8, rate: 1.2, wallDmg: 3.2 },
};
export const DAY_SECONDS = 60;
const ABILITY = { cd: [0, 14, 12, 10], cdW: [0, 11, 9, 7] };

export function mulberry(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const key = (x, y) => y * W + x;
const inb = (x, y) => x >= 0 && y >= 0 && x < W && y < H;
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

// ---------- map ----------
function buildStatic(seed) {
  const r = mulberry(seed * 7 + 1);
  const solid = new Uint8Array(W * H); // 1 tree/rock, 2 water
  const near = (x, y, c, d) => Math.abs(x - c[0]) < d && Math.abs(y - c[1]) < d;
  for (let i = 0; i < 70; i++) {
    const x = 1 + Math.floor(r() * (W - 2)), y = 1 + Math.floor(r() * (H - 2));
    if (!near(x, y, [20, 12], 6)) solid[key(x, y)] = 1;
  }
  // a pond
  const px = 8 + Math.floor(r() * 5), py = 14 + Math.floor(r() * 4);
  for (let y = py - 2; y <= py + 2; y++) for (let x = px - 3; x <= px + 3; x++) if (inb(x, y) && Math.hypot((x - px) / 3, (y - py) / 2) <= 1) solid[key(x, y)] = 2;
  for (let x = 0; x < W; x++) { solid[key(x, 0)] = 0; solid[key(x, H - 1)] = 0; }
  for (let y = 0; y < H; y++) { solid[key(0, y)] = 0; solid[key(W - 1, y)] = 0; }
  // keep every edge reachable from the core
  const seen = new Uint8Array(W * H), q = [[20, 13]];
  seen[key(20, 13)] = 1;
  while (q.length) {
    const [x, y] = q.pop();
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = x + dx, ny = y + dy;
      if (inb(nx, ny) && !seen[key(nx, ny)] && !solid[key(nx, ny)]) { seen[key(nx, ny)] = 1; q.push([nx, ny]); }
    }
  }
  for (let i = 0; i < W * H; i++) if (solid[i] === 1 && !seen[i]) solid[i] = 1; // islands are harmless
  for (let i = 0; i < W * H; i++) if (!seen[i] && solid[i] === 0 && !CORE.tiles.some(([x, y]) => key(x, y) === i)) solid[i] = 1;
  return solid;
}

// ---------- state ----------
const TRAITS = {
  Bosse: { trait: 'Leader', hp: 40, dmg: 5, speed: 3.4 },
  Mira: { trait: 'Quick', hp: 22, dmg: 3, speed: 4.4 },
  Sten: { trait: 'Tough', hp: 38, dmg: 3.5, speed: 3.1 },
  Viktor: { trait: 'Thief', hp: 24, dmg: 3, speed: 3.3 },
};
const EXTRA = [['Nora', 'Handy'], ['Jonas', 'Sharp'], ['Elin', 'Quick'], ['Otto', 'Tough']];
function mkUnit(g, name, trait, x, y) {
  const base = TRAITS[name] || { hp: 24, dmg: 3, speed: 3.3 };
  const u = { id: g.nextId++, name, trait: TRAITS[name]?.trait || trait, x, y, hp: base.hp, max: base.hp, dmg: base.dmg, speed: base.speed, alive: true, hero: name === 'Bosse', order: null, path: [], cd: 0, hurt: 0, xp: 0, level: 1, bite: false };
  if (trait === 'Quick') u.speed *= 1.3;
  if (trait === 'Tough') { u.max += 14; u.hp = u.max; }
  if (trait === 'Sharp') u.dmg += 2;
  return u;
}
export function createGame(seed = 1) {
  const g = {
    seed, rng: mulberry(seed), t: 0, solid: buildStatic(seed), phase: 'day', night: 1, phaseT: 0, chips: 14,
    units: [], bugs: [], structures: new Map(), pickups: [], core: { hp: 140, max: 140 }, events: [], nextId: 1,
    over: false, nightsSurvived: 0, kills: 0, selected: null, field: null, fieldDirty: true, spawnQueue: [], event: null, abil: { q: 0, w: 0 },
    taunt: 0, wave: null, stats: { chipsGathered: 0, built: 0, upgrades: 0 },
  };
  g.units.push(mkUnit(g, 'Bosse', 'Leader', 20, 14.5), mkUnit(g, 'Mira', 'Quick', 18.5, 14.5), mkUnit(g, 'Sten', 'Tough', 21.5, 14.5), mkUnit(g, 'Viktor', 'Thief', 22.5, 13.5));
  g.selected = g.units[0].id;
  g.wave = planWave(g, 1);
  spawnPickups(g);
  return g;
}
export const hero = (g) => g.units.find((u) => u.hero);
export const unitById = (g, id) => g.units.find((u) => u.id === id);
const emit = (g, type, o = {}) => g.events.push({ type, t: g.t, ...o });

// ---------- tiles ----------
export const structAt = (g, x, y) => g.structures.get(key(x, y));
export const isCore = (x, y) => x >= 19 && x <= 20 && y >= 11 && y <= 12;
const staticBlocked = (g, x, y) => !inb(x, y) || g.solid[key(x, y)] > 0 || isCore(x, y);
const blocked = (g, x, y) => staticBlocked(g, x, y) || g.structures.has(key(x, y));

// ---------- waves ----------
export function planWave(g, n) {
  const total = Math.round(6 + 7 * (n - 1) + 2 * (n - 1) * (n - 1));
  const tanks = n >= 3 ? Math.floor((n - 1) / 2) + (n >= 6 ? 1 : 0) : 0;
  const fast = n >= 2 ? Math.round((total - tanks) * 0.28) : 0;
  const grunt = total - tanks - fast;
  const sides = ['N', 'E', 'S', 'W'];
  const r = mulberry(g.seed * 31 + n * 17);
  const first = sides[Math.floor(r() * 4)];
  const nSides = n >= 6 ? 3 : n >= 3 ? 2 : 1;
  const chosen = [first];
  while (chosen.length < nSides) { const s = sides[Math.floor(r() * 4)]; if (!chosen.includes(s)) chosen.push(s); }
  return { n, total, grunt, fast, tank: tanks, sides: chosen, hpMul: 1 + 0.22 * (n - 1) };
}
function edgeTile(g, side) {
  for (let tries = 0; tries < 50; tries++) {
    const a = g.rng();
    let x, y;
    if (side === 'N') { x = 1 + Math.floor(a * (W - 2)); y = 0; }
    else if (side === 'S') { x = 1 + Math.floor(a * (W - 2)); y = H - 1; }
    else if (side === 'W') { x = 0; y = 1 + Math.floor(a * (H - 2)); }
    else { x = W - 1; y = 1 + Math.floor(a * (H - 2)); }
    if (!blocked(g, x, y)) return [x, y];
  }
  return [side === 'W' ? 0 : W - 1, 6];
}
function mkBug(g, kind, x, y, mul, dormant = false) {
  const b = BUG[kind];
  return { id: g.nextId++, kind, x: x + 0.5, y: y + 0.5, hp: b.hp * mul * (kind === 'tank' ? 1 : 1), max: b.hp * mul, cd: 0, hurt: 0, dormant, taunted: 0, wob: g.rng() * 6.28, spd: 0.9 + g.rng() * 0.2 };
}

// ---------- pickups ----------
function spawnPickups(g) {
  const want = 11 + Math.min(g.night, 6);
  let tries = 0;
  while (g.pickups.length < want && tries++ < 400) {
    const x = 1 + Math.floor(g.rng() * (W - 2)), y = 1 + Math.floor(g.rng() * (H - 2));
    if (blocked(g, x, y) || g.pickups.some((p) => p.x === x && p.y === y)) continue;
    const d = Math.hypot(x - 20, y - 12);
    if (d < 3) continue;
    const far = d > 13, mid = d > 7;
    const need = g.pickups.filter((p) => p.tier === (far ? 2 : mid ? 1 : 0)).length;
    const cap = far ? 4 : mid ? 5 : 6;
    if (need >= cap) continue;
    g.pickups.push({ id: g.nextId++, x, y, v: far ? 6 : mid ? 3 : 2, tier: far ? 2 : mid ? 1 : 0 });
  }
}

// ---------- path fields ----------
function computeField(g) {
  // Dijkstra from the core: free tile 1, structure tile 1 + hp/5 (bugs break through only if the detour is longer)
  const d = new Float64Array(W * H).fill(1e9);
  const open = [];
  for (const [x, y] of CORE.tiles) { d[key(x, y)] = 0; open.push([0, x, y]); }
  const push = (e) => { open.push(e); let i = open.length - 1; while (i > 0) { const p = (i - 1) >> 1; if (open[p][0] <= open[i][0]) break; [open[p], open[i]] = [open[i], open[p]]; i = p; } };
  const pop = () => { const top = open[0], last = open.pop(); if (open.length) { open[0] = last; let i = 0; for (;;) { let l = 2 * i + 1, r = l + 1, m = i; if (l < open.length && open[l][0] < open[m][0]) m = l; if (r < open.length && open[r][0] < open[m][0]) m = r; if (m === i) break; [open[m], open[i]] = [open[i], open[m]]; i = m; } } return top; };
  // heapify initial
  const init = open.splice(0); init.forEach(push);
  while (open.length) {
    const [c, x, y] = pop();
    if (c > d[key(x, y)]) continue;
    for (let dy = -1; dy <= 1; dy++)
      for (let dx = -1; dx <= 1; dx++) {
        if (!dx && !dy) continue;
        const nx = x + dx, ny = y + dy;
        if (!inb(nx, ny) || g.solid[key(nx, ny)] > 0) continue;
        if (dx && dy && (staticBlocked(g, x + dx, y) || staticBlocked(g, x, y + dy) || g.structures.has(key(x + dx, y)) || g.structures.has(key(x, y + dy)))) continue;
        const s = g.structures.get(key(nx, ny));
        const step = (dx && dy ? 1.41 : 1) + (s ? 1 + s.hp / 5 : 0);
        const nd = c + step;
        if (nd < d[key(nx, ny)]) { d[key(nx, ny)] = nd; push([nd, nx, ny]); }
      }
  }
  g.field = d;
  g.fieldDirty = false;
}
export function flowDir(g, x, y) {
  if (g.fieldDirty || !g.field) computeField(g);
  const tx = Math.floor(x), ty = Math.floor(y);
  let best = null, bd = g.field[key(tx, ty)];
  for (let dy = -1; dy <= 1; dy++)
    for (let dx = -1; dx <= 1; dx++) {
      if (!dx && !dy) continue;
      const nx = tx + dx, ny = ty + dy;
      if (!inb(nx, ny) || g.solid[key(nx, ny)] > 0) continue;
      if (dx && dy && (staticBlocked(g, tx + dx, ty) || staticBlocked(g, tx, ty + dy) || g.structures.has(key(tx + dx, ty)) || g.structures.has(key(tx, ty + dy)))) continue;
      const v = g.field[key(nx, ny)];
      if (v < bd) { bd = v; best = [nx, ny]; }
    }
  return best;
}
// predicted route of a bug from a spawn tile, for the chokepoint preview (list of tile coordinates)
export function routeFrom(g, x, y, max = 80) {
  const out = [];
  let cx = x, cy = y;
  for (let i = 0; i < max; i++) {
    const n = flowDir(g, cx + 0.5, cy + 0.5);
    if (!n) break;
    out.push(n);
    if (isCore(n[0], n[1])) break;
    cx = n[0]; cy = n[1];
  }
  return out;
}

// ---------- unit pathing (A*, structures are solid for the crew) ----------
function astar(g, sx, sy, tx, ty) {
  const goal = key(tx, ty);
  const gs = new Map(), came = new Map(), open = [[0, sx, sy]];
  gs.set(key(sx, sy), 0);
  let iter = 0;
  while (open.length && iter++ < 3000) {
    open.sort((a, b) => a[0] - b[0]);
    const [, x, y] = open.shift();
    if (key(x, y) === goal) {
      const path = [];
      let k = goal;
      while (k !== key(sx, sy)) { path.unshift([k % W, Math.floor(k / W)]); k = came.get(k); }
      return path;
    }
    for (let dy = -1; dy <= 1; dy++)
      for (let dx = -1; dx <= 1; dx++) {
        if (!dx && !dy) continue;
        const nx = x + dx, ny = y + dy;
        if (!inb(nx, ny) || (blocked(g, nx, ny) && key(nx, ny) !== goal)) continue;
        if (dx && dy && (blocked(g, x + dx, y) || blocked(g, x, y + dy))) continue;
        const ng = gs.get(key(x, y)) + (dx && dy ? 1.41 : 1);
        if (ng < (gs.get(key(nx, ny)) ?? 1e9)) {
          gs.set(key(nx, ny), ng); came.set(key(nx, ny), key(x, y));
          open.push([ng + Math.hypot(tx - nx, ty - ny), nx, ny]);
        }
      }
  }
  return null;
}
function pathTo(g, u, tx, ty, adjacent = false) {
  let gx = tx, gy = ty;
  if (blocked(g, gx, gy) || adjacent) {
    // go to the free neighbour tile closest to the unit
    let best = null, bd = 1e9;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1], [1, -1], [-1, 1]]) {
      const nx = tx + dx, ny = ty + dy;
      if (!inb(nx, ny) || blocked(g, nx, ny)) continue;
      const d = Math.hypot(nx + 0.5 - u.x, ny + 0.5 - u.y);
      if (d < bd) { bd = d; best = [nx, ny]; }
    }
    if (!best) return false;
    [gx, gy] = best;
  }
  const p = astar(g, Math.floor(u.x), Math.floor(u.y), gx, gy);
  if (!p) return false;
  u.path = p;
  return true;
}
function moveAlong(g, u, dt) {
  let left = u.speed * dt;
  while (left > 0 && u.path.length) {
    const [px, py] = u.path[0];
    const tx = px + 0.5, ty = py + 0.5, d = Math.hypot(tx - u.x, ty - u.y);
    if (d <= left) { u.x = tx; u.y = ty; u.path.shift(); left -= d; }
    else { u.x += ((tx - u.x) / d) * left; u.y += ((ty - u.y) / d) * left; left = 0; }
  }
  return u.path.length > 0;
}
function slide(g, e, tx, ty, speed, dt) {
  const d = Math.hypot(tx - e.x, ty - e.y);
  if (d < 0.01) return;
  const mx = ((tx - e.x) / d) * Math.min(d, speed * dt), my = ((ty - e.y) / d) * Math.min(d, speed * dt);
  if (!blocked(g, Math.floor(e.x + mx), Math.floor(e.y))) e.x += mx;
  if (!blocked(g, Math.floor(e.x), Math.floor(e.y + my))) e.y += my;
}

// ---------- commands ----------
export function select(g, id) { if (unitById(g, id)?.alive) g.selected = id; }
export function order(g, id, o) {
  const u = unitById(g, id ?? g.selected);
  if (!u || !u.alive) return false;
  u.order = o;
  u.path = [];
  if (o.type === 'move') return pathTo(g, u, o.x, o.y) || (u.order = null, false);
  if (o.type === 'build' || o.type === 'repair') return pathTo(g, u, o.x, o.y, true) || true;
  return true;
}
export function canPlace(g, kind, x, y) {
  if (!inb(x, y) || blocked(g, x, y)) return false;
  if (g.units.some((u) => u.alive && Math.floor(u.x) === x && Math.floor(u.y) === y)) return false;
  if (Math.abs(x + 0.5 - 20) < 2.2 && Math.abs(y + 0.5 - 12) < 2.2 && false) return false;
  return g.chips >= (kind === 'turret' ? COST.turret : COST.wall);
}
export function place(g, kind, x, y, builderId) {
  if (!canPlace(g, kind, x, y)) return false;
  g.chips -= kind === 'turret' ? COST.turret : COST.wall;
  const max = kind === 'turret' ? 36 : WALL.wood;
  const s = { kind, x, y, hp: 6, max, level: 1, mat: 'wood', built: false, prog: 0, cd: 0, hurt: 0 };
  g.structures.set(key(x, y), s);
  g.fieldDirty = true;
  g.stats.built++;
  emit(g, 'place', { x, y, kind });
  const u = unitById(g, builderId ?? g.selected);
  if (u?.alive && !(u.order?.type === 'build')) order(g, u.id, { type: 'build', x, y });
  return s;
}
export function upgradeCost(s) {
  if (!s || !s.built) return null;
  if (s.kind === 'wall') return s.mat === 'wood' ? COST.stone : null;
  return s.level === 1 ? COST.t2 : s.level === 2 ? COST.t3 : null;
}
export function upgrade(g, x, y) {
  const s = structAt(g, x, y), c = upgradeCost(s);
  if (!c || g.chips < c) return false;
  g.chips -= c;
  if (s.kind === 'wall') { s.mat = 'stone'; s.max = WALL.stone; s.hp = s.max; }
  else { s.level++; s.max += 18; s.hp = Math.min(s.max, s.hp + 18); }
  g.fieldDirty = true;
  g.stats.upgrades++;
  emit(g, 'upgrade', { x, y, kind: s.kind, level: s.level });
  return true;
}
export function ability(g, which) {
  const h = hero(g);
  if (!h?.alive || g.over) return false;
  if (which === 'q') {
    if (g.abil.q > 0) return false;
    g.abil.q = ABILITY.cd[h.level > 3 ? 3 : h.level];
    const R = 4 + h.level * 0.8;
    for (const b of g.bugs) if (!b.dormant && dist(b, h) <= R) b.taunted = 3 + h.level * 0.8;
    emit(g, 'taunt', { x: h.x, y: h.y, r: R });
    return true;
  }
  if (which === 'w') {
    if (g.abil.w > 0) return false;
    g.abil.w = ABILITY.cdW[h.level > 3 ? 3 : h.level];
    const R = 4.5, frac = 0.35 + 0.1 * h.level;
    let n = 0;
    for (const s of g.structures.values()) if (s.built && Math.hypot(s.x + 0.5 - h.x, s.y + 0.5 - h.y) <= R) { s.hp = Math.min(s.max, s.hp + s.max * frac); n++; }
    if (Math.hypot(20 - h.x, 12 - h.y) <= R + 1) g.core.hp = Math.min(g.core.max, g.core.hp + g.core.max * frac * 0.5);
    h.hp = Math.min(h.max, h.hp + 6);
    emit(g, 'repair', { x: h.x, y: h.y, r: R, n });
    return true;
  }
  return false;
}
export function startNight(g) {
  if (g.phase !== 'day' || g.over) return false;
  g.phase = 'night';
  g.phaseT = 0;
  const w = g.wave;
  const list = [];
  for (let i = 0; i < w.grunt; i++) list.push('grunt');
  for (let i = 0; i < w.fast; i++) list.push('fast');
  for (let i = 0; i < w.tank; i++) list.push('tank');
  // shuffle, tanks come late
  for (let i = list.length - 1; i > 0; i--) { const j = Math.floor(g.rng() * (i + 1)); [list[i], list[j]] = [list[j], list[i]]; }
  list.sort((a, b) => (a === 'tank') - (b === 'tank'));
  const span = Math.min(34, 14 + w.total * 0.6);
  g.spawnQueue = list.map((kind, i) => ({ kind, at: (i / list.length) * span + g.rng() * 0.6, side: w.sides[i % w.sides.length] }));
  for (const b of g.bugs) b.dormant = false;
  emit(g, 'night', { n: w.n, sides: w.sides });
  return true;
}
export function choose(g, i) {
  const ev = g.event;
  if (!ev) return;
  g.event = null;
  const o = ev.opts[i] ?? ev.opts[ev.opts.length - 1];
  ev.apply(g, o.id);
  emit(g, 'eventDone', { id: ev.id });
}

// ---------- drama (rule-based, one line + two buttons) ----------
function makeEvent(g) {
  const crew = g.units.filter((u) => u.alive && !u.hero);
  const pool = [];
  const thief = crew.find((u) => u.trait === 'Thief');
  if (thief && g.chips >= 6)
    pool.push({
      id: 'theft', who: thief.name, line: `${thief.name} is pocketing chips.`, opts: [{ id: 'stop', label: 'Stop him' }, { id: 'let', label: 'Let it go' }],
      apply(g, o) {
        if (o === 'stop' && g.rng() < 0.6) emit(g, 'float', { x: thief.x, y: thief.y, text: 'caught!', color: '#ffd34d' });
        else if (o === 'stop') { g.chips -= 4; thief.alive = false; emit(g, 'float', { x: thief.x, y: thief.y, text: '-4 and he ran', color: '#ff8f78' }); emit(g, 'left', { id: thief.id }); }
        else { g.chips = Math.max(0, g.chips - 4); emit(g, 'float', { x: thief.x, y: thief.y, text: '-4', color: '#ff8f78' }); }
      },
    });
  if (crew.length >= 2) {
    const v = crew[Math.floor(g.rng() * crew.length)];
    pool.push({
      id: 'bite', who: v.name, line: `${v.name} was bitten.`, opts: [{ id: 'treat', label: 'Treat (5)' }, { id: 'cast', label: 'Cast out' }],
      apply(g, o) {
        if (o === 'treat' && g.chips >= 5) { g.chips -= 5; v.hp = v.max; emit(g, 'float', { x: v.x, y: v.y, text: 'saved', color: '#a8e08a' }); }
        else { v.alive = false; emit(g, 'float', { x: v.x, y: v.y, text: 'left camp', color: '#ff8f78' }); emit(g, 'left', { id: v.id }); }
      },
    });
  }
  if (g.units.filter((u) => u.alive).length < 6) {
    const [name, trait] = EXTRA[Math.floor(g.rng() * EXTRA.length)];
    if (!g.units.some((u) => u.name === name))
      pool.push({
        id: 'stranger', who: name, line: `${name} asks to join.`, opts: [{ id: 'in', label: 'Let in' }, { id: 'out', label: 'Turn away' }],
        apply(g, o) {
          if (o === 'in') { const u = mkUnit(g, name, trait, 20, 14.5); g.units.push(u); emit(g, 'float', { x: 20, y: 14, text: `${name} joined`, color: '#a8e08a' }); }
        },
      });
  }
  if (!pool.length) return null;
  const e = pool[Math.floor(g.rng() * pool.length)];
  return { ...e, ttl: 18 };
}

// ---------- simulation ----------
function xpFor(l) { return [0, 6, 16, 30, 50, 80][l] ?? 999; }
function addXp(g, amount) {
  const h = hero(g);
  if (!h?.alive) return;
  h.xp += amount;
  while (h.level < 5 && h.xp >= xpFor(h.level)) {
    h.level++; h.max += 12; h.hp = Math.min(h.max, h.hp + 18); h.dmg += 1.5;
    emit(g, 'levelup', { x: h.x, y: h.y, level: h.level });
  }
}
function hitBug(g, b, dmg, by) {
  b.hp -= dmg; b.hurt = 0.12;
  emit(g, 'hit', { x: b.x, y: b.y, big: dmg > 5 });
  if (b.hp <= 0 && !b.dead) {
    b.dead = true; g.kills++;
    emit(g, 'kill', { x: b.x, y: b.y, kind: b.kind });
    const h = hero(g);
    if (by === 'hero') addXp(g, b.kind === 'tank' ? 4 : 1);
    else if (h?.alive && dist(h, b) < 6) addXp(g, b.kind === 'tank' ? 2 : 0.5);
  }
}
function damageStruct(g, s, dmg) {
  s.hp -= dmg; s.hurt = 0.12;
  if (s.hp <= 0) { g.structures.delete(key(s.x, s.y)); g.fieldDirty = true; emit(g, 'break', { x: s.x, y: s.y, kind: s.kind }); }
}
function hurtUnit(g, u, dmg) {
  u.hp -= dmg; u.hurt = 0.15;
  emit(g, 'hurtUnit', { x: u.x, y: u.y, hero: u.hero });
  if (u.hp <= 0) {
    u.hp = 0; u.alive = false; u.path = []; u.order = null;
    emit(g, 'death', { x: u.x, y: u.y, name: u.name, hero: u.hero });
  }
}
export function lockedUnits(g) { return g.units.filter((u) => u.alive); }

export function step(g, dt) {
  if (g.over) return;
  g.t += dt; g.phaseT += dt;
  g.abil.q = Math.max(0, g.abil.q - dt); g.abil.w = Math.max(0, g.abil.w - dt);
  if (g.fieldDirty) computeField(g);
  // day: timer, event timeout
  if (g.phase === 'day') {
    if (g.phaseT >= DAY_SECONDS + (g.night === 1 ? 20 : 0)) startNight(g);
    if (g.event) { g.event.ttl -= dt; if (g.event.ttl <= 0) choose(g, 1); }
  } else {
    while (g.spawnQueue.length && g.spawnQueue[0].at <= g.phaseT) {
      const s = g.spawnQueue.shift();
      const [x, y] = edgeTile(g, s.side);
      g.bugs.push(mkBug(g, s.kind, x, y, g.wave.hpMul));
      emit(g, 'spawn', { x, y });
    }
    if (!g.spawnQueue.length && g.bugs.every((b) => b.dead)) dawn(g);
  }
  // units
  for (const u of g.units) {
    if (!u.alive) continue;
    u.cd = Math.max(0, u.cd - dt); u.hurt = Math.max(0, u.hurt - dt);
    const o = u.order;
    const bugNear = nearestBug(g, u, 1.35);
    const busy = o && (o.type === 'move' || o.type === 'build' || o.type === 'repair');
    if (bugNear && (!o || o.type === 'attack' || (o.type !== 'move' && u.cd <= 0 && false) || !busy)) {
      // melee
      if (u.cd <= 0) { hitBug(g, bugNear, u.dmg, u.hero ? 'hero' : 'crew'); u.cd = 0.65; emit(g, 'swing', { x: u.x, y: u.y, tx: bugNear.x, ty: bugNear.y }); }
      continue;
    }
    if (o?.type === 'attack') {
      const t = g.bugs.find((b) => b.id === o.id && !b.dead);
      if (!t) { u.order = null; continue; }
      if (dist(u, t) > 1.2) { if (!u.path.length || g.t % 0.4 < dt) pathTo(g, u, Math.floor(t.x), Math.floor(t.y)); moveAlong(g, u, dt); }
      continue;
    }
    if (o?.type === 'move') { if (!moveAlong(g, u, dt)) u.order = null; continue; }
    if (o?.type === 'build' || o?.type === 'repair') {
      const s = structAt(g, o.x, o.y);
      const coreTarget = o.type === 'repair' && o.core;
      if (!s && !coreTarget) { u.order = null; continue; }
      const tx = coreTarget ? 20 : o.x + 0.5, ty = coreTarget ? 12 : o.y + 0.5;
      if (Math.hypot(u.x - tx, u.y - ty) > (coreTarget ? 2.6 : 1.7)) { if (!u.path.length) pathTo(g, u, coreTarget ? 20 : o.x, coreTarget ? 14 : o.y, true); moveAlong(g, u, dt); continue; }
      if (coreTarget) { g.core.hp = Math.min(g.core.max, g.core.hp + 6 * dt); if (g.core.hp >= g.core.max) u.order = null; }
      else if (!s.built) {
        const rate = (s.kind === 'turret' ? 1 / 2.4 : 1 / 1.1) * (u.trait === 'Handy' ? 2 : 1);
        s.prog += rate * dt; s.hp = Math.max(s.hp, 6 + (s.max - 6) * Math.min(1, s.prog));
        if (s.prog >= 1) { s.built = true; s.hp = s.max; emit(g, 'built', { x: s.x, y: s.y, kind: s.kind }); u.order = null; }
      } else { s.hp = Math.min(s.max, s.hp + 9 * dt * (u.trait === 'Handy' ? 1.6 : 1)); if (s.hp >= s.max) u.order = null; }
      continue;
    }
    // idle behaviour: finish blueprints, repair, chase a bug that is close
    const chase = nearestBug(g, u, 9);
    if (chase && g.phase === 'night') { slide(g, u, chase.x, chase.y, u.speed, dt); continue; }
    const pend = [...g.structures.values()].find((s) => !s.built);
    if (pend) { u.order = { type: 'build', x: pend.x, y: pend.y }; u.path = []; pathTo(g, u, pend.x, pend.y, true); continue; }
    if (g.phase === 'day') {
      const dmg = [...g.structures.values()].find((s) => s.built && s.hp < s.max * 0.6);
      if (dmg) { u.order = { type: 'repair', x: dmg.x, y: dmg.y }; u.path = []; }
    }
  }
  // turrets
  for (const s of g.structures.values()) {
    s.hurt = Math.max(0, s.hurt - dt);
    if (s.kind !== 'turret' || !s.built) continue;
    s.cd -= dt;
    if (s.cd > 0) continue;
    const T = TURRET[s.level], cx = s.x + 0.5, cy = s.y + 0.5;
    let best = null, bd = T.range;
    for (const b of g.bugs) { if (b.dead || b.dormant) continue; const d = Math.hypot(b.x - cx, b.y - cy); if (d <= bd) { bd = d; best = b; } }
    if (best) { s.cd = 1 / T.rate; hitBug(g, best, T.dmg, 'turret'); emit(g, 'shot', { x: cx, y: cy, tx: best.x, ty: best.y, level: s.level }); }
  }
  // bugs
  const alive = g.units.filter((u) => u.alive);
  for (const b of g.bugs) {
    if (b.dead) continue;
    b.cd = Math.max(0, b.cd - dt); b.hurt = Math.max(0, b.hurt - dt); b.taunted = Math.max(0, b.taunted - dt);
    const T = BUG[b.kind];
    if (b.dormant) {
      if (alive.some((u) => dist(u, b) < 4.2)) b.dormant = false;
      else continue;
    }
    // fight a crew member within reach
    let victim = null, vd = 0.95;
    for (const u of alive) { const d = dist(u, b); if (d < vd) { vd = d; victim = u; } }
    if (victim) {
      if (b.cd <= 0) { hurtUnit(g, victim, T.dmg); b.cd = T.rate; emit(g, 'bugbite', { x: victim.x, y: victim.y }); }
      continue;
    }
    // turrets in reach get chewed
    let tur = null;
    for (let dy = -1; dy <= 1 && !tur; dy++) for (let dx = -1; dx <= 1; dx++) { const st = structAt(g, Math.floor(b.x) + dx, Math.floor(b.y) + dy); if (st && st.kind === 'turret' && Math.hypot(st.x + 0.5 - b.x, st.y + 0.5 - b.y) < 1.15) { tur = st; break; } }
    if (tur) { if (b.cd <= 0) { b.cd = T.rate; damageStruct(g, tur, T.wallDmg * 4); emit(g, 'wallHit', { x: tur.x + 0.5, y: tur.y + 0.5, tank: b.kind === 'tank' }); } continue; }
    if (b.taunted > 0) {
      const h = hero(g);
      if (h?.alive) { slide(g, b, h.x, h.y, T.speed * b.spd, dt); continue; }
    }
    const n = flowDir(g, b.x, b.y);
    if (!n) continue;
    const ns = structAt(g, n[0], n[1]);
    if (isCore(n[0], n[1]) || ns) {
      if (b.cd <= 0) {
        b.cd = T.rate;
        if (isCore(n[0], n[1])) { g.core.hp -= T.dmg * 1.0; emit(g, 'coreHit', { x: b.x, y: b.y, tank: b.kind === 'tank' }); if (g.core.hp <= 0) { g.core.hp = 0; g.over = true; emit(g, 'lose', { reason: 'core' }); } }
        else { damageStruct(g, ns, T.wallDmg * 4); emit(g, 'wallHit', { x: n[0] + 0.5, y: n[1] + 0.5, tank: b.kind === 'tank' }); }
      }
      continue;
    }
    slide(g, b, n[0] + 0.5 + Math.sin(g.t * 3 + b.wob) * 0.12, n[1] + 0.5, T.speed * b.spd, dt);
  }
  g.bugs = g.bugs.filter((b) => !b.dead);
  // pickups
  for (const u of alive) {
    for (let i = g.pickups.length - 1; i >= 0; i--) {
      const p = g.pickups[i];
      if (Math.hypot(p.x + 0.5 - u.x, p.y + 0.5 - u.y) < 0.85) { g.pickups.splice(i, 1); g.chips += p.v; g.stats.chipsGathered += p.v; emit(g, 'chip', { x: p.x + 0.5, y: p.y + 0.5, v: p.v }); }
    }
  }
  // lose: everyone dead
  if (!g.over && g.units.every((u) => !u.alive || false)) {
    g.over = true; emit(g, 'lose', { reason: 'crew' });
  }
  if (!g.over && !hero(g).alive && g.units.every((u) => !u.alive)) g.over = true;
}
function nearestBug(g, u, r) {
  let best = null, bd = r;
  for (const b of g.bugs) { if (b.dead || b.dormant) continue; const d = dist(u, b); if (d < bd) { bd = d; best = b; } }
  return best;
}
function dawn(g) {
  g.nightsSurvived = g.night;
  g.night++;
  g.phase = 'day'; g.phaseT = 0;
  g.wave = planWave(g, g.night);
  g.chips += 4;
  const h = hero(g);
  if (h && !h.alive) { h.alive = true; h.hp = h.max * 0.7; h.x = 20; h.y = 14.5; emit(g, 'float', { x: 20, y: 14, text: 'Bosse is back', color: '#a8e08a' }); }
  for (const u of g.units) if (u.alive) u.hp = Math.min(u.max, u.hp + u.max * 0.4);
  for (const s of g.structures.values()) if (s.built) s.hp = Math.min(s.max, s.hp + s.max * 0.15);
  spawnPickups(g);
  // lurkers: dormant bugs far from camp, riskier chips
  if (g.night >= 2) {
    const n = Math.min(5, g.night - 1);
    for (let i = 0; i < n; i++) {
      const [x, y] = edgeTile(g, ['N', 'E', 'S', 'W'][Math.floor(g.rng() * 4)]);
      const inx = x === 0 ? 4 : x === W - 1 ? W - 5 : x, iny = y === 0 ? 3 : y === H - 1 ? H - 4 : y;
      if (!blocked(g, inx, iny)) g.bugs.push(mkBug(g, 'grunt', inx, iny, g.wave.hpMul, true));
    }
  }
  g.event = g.night > 1 && g.rng() < 0.75 ? makeEvent(g) : null;
  emit(g, 'dawn', { n: g.night });
}

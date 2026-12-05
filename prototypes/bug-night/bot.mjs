// Headless bots for tuning: node prototypes/bug-night/bot.mjs  (idle vs active, seeds 1-8)
import * as S from './sim.js';

const SIDE_DIR = { N: [0, -1], S: [0, 1], W: [-1, 0], E: [1, 0] };
function ringSpots(g, sides, r) {
  const out = [];
  for (const s of sides) {
    const [dx, dy] = SIDE_DIR[s];
    for (let k = -4; k <= 4; k++) {
      if (Math.abs(k) <= 1) continue; // leave a gap at the axis: the chokepoint
      const x = Math.round(20 + dx * r + (dy ? k : 0)), y = Math.round(12 + dy * r + (dx ? k : 0));
      out.push([x, y]);
    }
  }
  return out;
}
function turretSpots(g, sides) {
  const out = [];
  for (const s of sides) {
    const [dx, dy] = SIDE_DIR[s];
    for (const k of [-2, 2, -4, 4]) out.push([Math.round(20 + dx * 3 + (dy ? k : 0)), Math.round(12 + dy * 3 + (dx ? k : 0))]);
  }
  return out;
}
export function activeBotDay(g, cfg = {}) {
  const crew = g.units.filter((u) => u.alive);
  const claimed = new Set();
  const free = crew.filter((u) => !u.order || u.order.type === 'move' && !u.path.length);
  // gather: nearest safe pickups first, Bosse + Mira go far
  for (const u of crew) {
    if (u.order && u.path.length) continue;
    const list = [...g.pickups].filter((p) => !claimed.has(p.id) && !(cfg.near && p.tier > 0)).sort((a, b) => Math.hypot(a.x - u.x, a.y - u.y) / a.v - Math.hypot(b.x - u.x, b.y - u.y) / b.v);
    const p = list[0];
    if (p && !(g.bugs.some((b) => b.dormant && Math.hypot(b.x - p.x, b.y - p.y) < 6) && !u.hero)) { claimed.add(p.id); S.order(g, u.id, { type: 'move', x: p.x, y: p.y }); }
  }
  // spend
  const sides = g.wave.sides;
  const turrets = [...g.structures.values()].filter((s) => s.kind === 'turret');
  const want = cfg.want ? cfg.want(g.night) : Math.min(8, 2 + g.night);
  const builder = crew.find((u) => u.trait === 'Handy') || crew[0];
  for (let guard = 0; guard < 6; guard++) {
    const placedT = turrets.length;
    const upT = turrets.find((t) => t.built && S.upgradeCost(t) && S.upgradeCost(t) <= g.chips && t.level < Math.min(3, 1 + Math.floor(g.night / 2)));
    if (upT && g.chips >= S.upgradeCost(upT) + (placedT < want ? 0 : 0)) { S.upgrade(g, upT.x, upT.y); continue; }
    if (placedT < want && g.chips >= S.COST.turret) {
      const spot = turretSpots(g, sides).concat(turretSpots(g, ['N', 'E', 'S', 'W'])).find(([x, y]) => S.canPlace(g, 'turret', x, y));
      if (spot) { const s = S.place(g, 'turret', spot[0], spot[1], builder.id); if (s) turrets.push(s); continue; }
    }
    if (g.chips >= S.COST.wall) {
      const walls = [...g.structures.values()].filter((s) => s.kind === 'wall');
      const stoneUp = walls.find((w) => w.built && w.mat === 'wood' && g.night >= 3 && g.chips >= S.COST.stone + 6);
      if (stoneUp) { S.upgrade(g, stoneUp.x, stoneUp.y); continue; }
      if (walls.length < (cfg.walls ? cfg.walls(g.night) : 8 + g.night * 4)) {
        const spot = ringSpots(g, sides, 5).find(([x, y]) => S.canPlace(g, 'wall', x, y));
        if (spot) { S.place(g, 'wall', spot[0], spot[1], builder.id); continue; }
      }
    }
    break;
  }
}
export function activeBotNight(g, cfg = {}) {
  const h = S.hero(g);
  if (h?.alive && !cfg.noAbil) {
    const near = g.bugs.filter((b) => !b.dormant && Math.hypot(b.x - h.x, b.y - h.y) < 4.5).length;
    if (near >= 4) S.ability(g, 'q');
    const hurtS = [...g.structures.values()].some((s) => s.built && s.hp < s.max * 0.5 && Math.hypot(s.x - h.x, s.y - h.y) < 4.5);
    if (hurtS) S.ability(g, 'w');
    // Bosse holds the gap on the wave side
    const side = g.wave.sides[0], [dx, dy] = SIDE_DIR[side];
    if (!h.order && !h.path.length) S.order(g, h.id, { type: 'move', x: Math.round(20 + dx * 3), y: Math.round(12 + dy * 3) });
  }
  for (const u of g.units) if (u.alive && !u.hero && !u.order) {
    // crew stands near the core
    S.order(g, u.id, { type: 'move', x: 18 + (u.id % 5), y: 14 });
  }
}
export function run(seed, mode, maxNights = 15) {
  const g = S.createGame(seed);
  let acc = 0, last = 0;
  while (!g.over && g.night <= maxNights && g.t < 3000) {
    S.step(g, 0.05);
    acc += 0.05;
    g.events.length = 0;
    if (acc >= 0.5) {
      acc = 0;
      if (mode !== 'idle') { const cfg = mode === 'casual' ? { want: (n) => 1 + Math.floor(n / 2), walls: (n) => 2 + n, near: true, noAbil: true } : {}; if (g.phase === 'day') { activeBotDay(g, cfg); if (g.phaseT > 52 && g.night > 1 && g.pickups.every((p) => p.tier === 2)) S.startNight(g); } else activeBotNight(g, cfg); }
    }
  }
  return { seed, nights: g.nightsSurvived, over: g.over, alive: g.units.filter((u) => u.alive).length, core: Math.round(g.core.hp), kills: g.kills, chips: g.stats.chipsGathered };
}
if (typeof process !== 'undefined' && process.argv[1]?.endsWith('bot.mjs')) {
  for (const mode of ['idle', 'casual', 'active']) {
    const rows = [1, 2, 3, 4, 5, 6, 7, 8].map((s) => run(s, mode));
    console.log(mode.padEnd(7), 'nights survived:', rows.map((r) => r.nights).join(' '), '| avg', (rows.reduce((a, r) => a + r.nights, 0) / rows.length).toFixed(1), '| crew alive at end', rows.map((r) => r.alive).join(' '));
  }
}

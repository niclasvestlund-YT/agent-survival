// Standalone grid pathfinding (A*, 4-connected, binary heap). No sim imports: pure functions.
// A grid is {w,h,blocked:Uint8Array(w*h)}; coordinates are integer tiles [x,y].
import { buildMap, W, H } from '../web/render/map.js';

export function makeGrid(w, h, blockedRows) {
  const blocked = new Uint8Array(w * h);
  if (blockedRows)
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (blockedRows[y][x]) blocked[y * w + x] = 1;
  return { w, h, blocked };
}
export const inBounds = (g, x, y) => x >= 0 && y >= 0 && x < g.w && y < g.h;
export const isWalkable = (g, x, y) => inBounds(g, x, y) && !g.blocked[y * g.w + x];

// Walkability that matches the art map: water, trees/rocks/ruins/buildings and cliff walls block; paths, grass and flowers do not.
let cached;
export function worldGrid() {
  if (cached) return cached;
  const m = buildMap();
  const rows = Array.from({ length: H }, (_, y) => Array.from({ length: W }, (_, x) => m.water[y][x] || m.solid[y][x]));
  return (cached = makeGrid(W, H, rows));
}

// Nearest walkable tile to (x,y) by BFS over all tiles (used when a target sits on a blocked tile).
export function nearestWalkable(g, x, y, from) {
  x = Math.max(0, Math.min(g.w - 1, x));
  y = Math.max(0, Math.min(g.h - 1, y));
  if (isWalkable(g, x, y)) return [x, y];
  let best = null,
    bd = Infinity;
  for (let r = 1; r < Math.max(g.w, g.h) && !best; r++) {
    for (let yy = y - r; yy <= y + r; yy++)
      for (let xx = x - r; xx <= x + r; xx++) {
        if (Math.max(Math.abs(xx - x), Math.abs(yy - y)) !== r || !isWalkable(g, xx, yy)) continue;
        const d =
          Math.abs(xx - x) + Math.abs(yy - y) + (from ? (Math.abs(xx - from[0]) + Math.abs(yy - from[1])) * 0.001 : 0);
        if (d < bd) {
          bd = d;
          best = [xx, yy];
        }
      }
  }
  return best;
}

class Heap {
  constructor() {
    this.a = [];
  }
  push(k, v) {
    const a = this.a;
    a.push([k, v]);
    let i = a.length - 1;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (a[p][0] <= a[i][0]) break;
      [a[p], a[i]] = [a[i], a[p]];
      i = p;
    }
  }
  pop() {
    const a = this.a,
      top = a[0],
      last = a.pop();
    if (a.length) {
      a[0] = last;
      let i = 0;
      for (;;) {
        let l = 2 * i + 1,
          r = l + 1,
          s = i;
        if (l < a.length && a[l][0] < a[s][0]) s = l;
        if (r < a.length && a[r][0] < a[s][0]) s = r;
        if (s === i) break;
        [a[s], a[i]] = [a[i], a[s]];
        i = s;
      }
    }
    return top;
  }
  get size() {
    return this.a.length;
  }
}

// Returns an array of [x,y] steps from `from` (exclusive) to `to` (inclusive), [] if already there, or null if unreachable.
// The start tile may be blocked (old saves / actors nudged onto props); a blocked goal is snapped to the nearest walkable tile.
export function findPath(g, from, to) {
  let [sx, sy] = from;
  let [tx, ty] = to;
  if (!inBounds(g, sx, sy)) return null;
  if (!isWalkable(g, tx, ty)) {
    const n = nearestWalkable(g, tx, ty, from);
    if (!n) return null;
    [tx, ty] = n;
  }
  if (sx === tx && sy === ty) return [];
  const n = g.w * g.h,
    gs = new Float64Array(n).fill(Infinity),
    prev = new Int32Array(n).fill(-1),
    closed = new Uint8Array(n);
  const h = (x, y) => Math.abs(x - tx) + Math.abs(y - ty),
    idx = (x, y) => y * g.w + x;
  const open = new Heap();
  gs[idx(sx, sy)] = 0;
  open.push(h(sx, sy), idx(sx, sy));
  const D = [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
  ];
  while (open.size) {
    const [, cur] = open.pop();
    if (closed[cur]) continue;
    closed[cur] = 1;
    const cx = cur % g.w,
      cy = (cur / g.w) | 0;
    if (cx === tx && cy === ty) {
      const out = [];
      for (let c = cur; c !== idx(sx, sy); c = prev[c]) out.push([c % g.w, (c / g.w) | 0]);
      return out.reverse();
    }
    for (const [dx, dy] of D) {
      const nx = cx + dx,
        ny = cy + dy;
      if (!isWalkable(g, nx, ny)) continue;
      const ni = idx(nx, ny),
        ng = gs[cur] + 1;
      if (ng < gs[ni]) {
        gs[ni] = ng;
        prev[ni] = cur;
        open.push(ng + h(nx, ny), ni);
      }
    }
  }
  return null;
}

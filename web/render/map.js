// Static world layout for the art renderer. Pure data + deterministic generation.
// Sim grid is 40x28 tiles; one sim tile = one 16px art tile.
export const T = 16,
  W = 40,
  H = 28;
// Mirrors src/sim.js regions (kept here so the renderer only depends on the API).
export const REGIONS = {
  cabin: [7, 16],
  forest: [7, 6],
  lake: [27, 13],
  mountain: [34, 5],
  town: [24, 23],
  meadow: [12, 15],
};

function rng(seed) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const hash = (x, y) => {
  let h = Math.imul(x * 374761393 + y * 668265263, 1274126177);
  h ^= h >>> 13;
  h = Math.imul(h, 1103515245);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};

const grid = () => Array.from({ length: H }, () => new Uint8Array(W));
const inb = (x, y) => x >= 0 && y >= 0 && x < W && y < H;

// Remove 1-wide features the 13-piece blob tileset cannot draw.
function cleanMask(m, keepEdge = true) {
  for (let pass = 0; pass < 6; pass++) {
    let changed = false;
    for (let y = 0; y < H; y++)
      for (let x = 0; x < W; x++) {
        if (!m[y][x]) continue;
        const g = (dx, dy) => {
          const X = x + dx,
            Y = y + dy;
          return inb(X, Y) ? m[Y][X] : keepEdge ? 1 : 0;
        };
        if ((!g(0, -1) && !g(0, 1)) || (!g(-1, 0) && !g(1, 0))) {
          m[y][x] = 0;
          changed = true;
          continue;
        }
        // diagonal-only gaps between two inner corners also can't be drawn: fill the gap
      }
    for (let y = 0; y < H; y++)
      for (let x = 0; x < W; x++) {
        if (m[y][x]) continue;
        const g = (dx, dy) => {
          const X = x + dx,
            Y = y + dy;
          return inb(X, Y) ? m[Y][X] : 0;
        };
        // out tile with "in" on two opposite sides -> fill (keeps shapes 2+ wide and avoids pinches)
        if ((g(0, -1) && g(0, 1)) || (g(-1, 0) && g(1, 0))) {
          m[y][x] = 1;
          changed = true;
        }
      }
    if (!changed) break;
  }
  return m;
}

// Blob piece for an "in" tile, as [col,row] offset in a 13-piece block (3x3 + ring inner corners).
export function blobPiece(m, x, y, edgeIn = true) {
  const g = (dx, dy) => {
    const X = x + dx,
      Y = y + dy;
    return inb(X, Y) ? !!m[Y][X] : edgeIn;
  };
  const n = g(0, -1),
    s = g(0, 1),
    w = g(-1, 0),
    e = g(1, 0);
  if (!n && !w) return [0, 0];
  if (!n && !e) return [2, 0];
  if (!s && !w) return [0, 2];
  if (!s && !e) return [2, 2];
  if (!n) return [1, 0];
  if (!s) return [1, 2];
  if (!w) return [0, 1];
  if (!e) return [2, 1];
  if (!g(1, 1)) return [5, 1];
  if (!g(-1, 1)) return [6, 1];
  if (!g(1, -1)) return [5, 2];
  if (!g(-1, -1)) return [6, 2];
  return null; // full
}

export function buildMap() {
  const R = rng(7);
  const water = grid(),
    dirt = grid(),
    block = grid(), // block = no trees/props
    solid = grid(); // impassable props (trees, rocks, ruins, cliffs) for pathfinding
  // Lake: organic blob east of Viktor's fishing spot (27,13 stays on the shore).
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const dx = (x + 0.5 - 33.2) / 5.4,
        dy = (y + 0.5 - 14.4) / 3.7,
        wob = Math.sin(x * 1.3 + y * 0.7) * 0.08 + Math.cos(y * 1.9) * 0.06;
      if (dx * dx + dy * dy < 1 + wob && x >= 28) water[y][x] = 1;
    }
  cleanMask(water, false);
  // Paths (2 wide) and plazas.
  const rect = (m, x0, y0, x1, y1, v = 1) => {
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) if (inb(x, y)) m[y][x] = v;
  };
  const disc = (m, cx, cy, r, v = 1) => {
    for (let y = 0; y < H; y++)
      for (let x = 0; x < W; x++) if ((x + 0.5 - cx) ** 2 + (y + 0.5 - cy) ** 2 < r * r) m[y][x] = v;
  };
  rect(dirt, 6, 16, 8, 18); // cabin yard
  rect(dirt, 9, 17, 22, 18); // road east
  rect(dirt, 21, 13, 22, 21); // road north-south
  rect(dirt, 22, 13, 26, 14); // to the lake shore
  rect(dirt, 6, 8, 7, 15); // up to the forest
  disc(dirt, 7.5, 6.5, 2.2); // chopping clearing
  rect(dirt, 25, 6, 26, 12); // trail up to the mountain
  rect(dirt, 25, 6, 33, 7); // trail to the mine
  disc(dirt, 34.5, 6.5, 1.8); // mine yard
  rect(dirt, 19, 21, 37, 24); // town street
  disc(dirt, 24.5, 23.5, 2.6); // town square
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (water[y][x]) dirt[y][x] = 0;
  cleanMask(dirt, false);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (water[y][x] || dirt[y][x]) block[y][x] = 1;

  const objs = [],
    decals = [];
  const occupy = (x0, y0, w, h, isSolid = true) => {
    rect(block, x0, y0, x0 + w - 1, y0 + h - 1);
    if (isSolid) rect(solid, x0, y0, x0 + w - 1, y0 + h - 1);
  };
  const free = (x0, y0, w, h) => {
    for (let y = y0; y < y0 + h; y++)
      for (let x = x0; x < x0 + w; x++) if (!inb(x, y) || block[y][x]) return false;
    return true;
  };
  // sprite: [sheet, col, row, wTiles, hTiles]; placed with top-left tile (tx,ty); sorts by its bottom edge.
  const put = (sprite, tx, ty, opts = {}) => {
    const [sheet, c, r, w, h] = sprite;
    objs.push({
      sheet,
      sx: c * T,
      sy: r * T,
      sw: w * T,
      sh: h * T,
      x: tx * T + (opts.dx || 0),
      y: ty * T + (opts.dy || 0),
      sortY: (ty + h) * T + (opts.sort || 0),
      tag: opts.tag,
    });
  };

  // Mountain: snowy mesas with cliff walls, a mine where Sten works.
  const mesas = [
    { x0: 29, y0: 0, x1: 39, y1: 2, wall: 2 },
    { x0: 37, y0: 3, x1: 39, y1: 7, wall: 2 },
    { x0: 24, y0: 0, x1: 28, y1: 1, wall: 2 },
  ];
  for (const m of mesas) occupy(m.x0, m.y0, m.x1 - m.x0 + 1, m.y1 - m.y0 + 1 + m.wall);
  // Buildings (also block).
  const S = {
    cabin: ['house', 26, 0, 3, 3],
    ruinA: ['village', 0, 0, 4, 3],
    ruinB: ['village', 11, 3, 3, 3],
    ruinC: ['village', 11, 0, 3, 3],
    ruinD: ['village', 0, 0, 4, 3],
    ruinE: ['village', 11, 3, 3, 3],
    ruinBig: ['village', 13, 6, 4, 5],
    ruinTall: ['village', 17, 5, 3, 6],
    ruinWall: ['village', 17, 3, 3, 2],
    grave: ['village', 8, 0, 3, 3],
    mine: ['reliefd', 0, 7, 3, 3],
    treeRound: ['nature', 0, 0, 2, 2],
    treePine: ['nature', 2, 0, 2, 2],
    treeDead: ['nature', 4, 0, 2, 2],
    treeBush: ['nature', 6, 0, 2, 2],
    treeTwin: ['nature', 16, 0, 2, 2],
    treeTwin2: ['nature', 18, 0, 2, 2],
    pineCluster: ['nature', 0, 2, 4, 3],
    roundCluster: ['nature', 4, 2, 4, 3],
    roundCluster2: ['nature', 16, 2, 4, 3],
    roundCluster3: ['nature', 20, 2, 4, 3],
    bigTree: ['village', 0, 6, 4, 3],
    bigTree2: ['village', 0, 9, 4, 3],
    midTree: ['village', 4, 6, 2, 2],
    rocksGrey: ['nature', 16, 5, 4, 3],
    rocksBrown: ['nature', 12, 5, 4, 3],
    boulderB: ['nature', 17, 10, 4, 3],
    boulderG: ['nature', 17, 14, 4, 3],
    boulderG2: ['nature', 21, 14, 2, 3],
    rockG1: ['nature', 15, 14, 2, 2],
    rockG2: ['nature', 15, 16, 2, 2],
    pebble: ['nature', 17, 17, 1, 1],
    pebble2: ['nature', 18, 17, 1, 1],
    stump: ['nature', 0, 8, 2, 2],
    stump2: ['nature', 2, 8, 2, 2],
    smallRockG: ['nature', 18, 8, 2, 2],
    pebblesG: ['nature', 18, 17, 3, 1],
    bush: ['nature', 0, 10, 1, 1],
    bush2: ['nature', 1, 10, 1, 1],
    bush3: ['nature', 2, 10, 1, 1],
    fern: ['nature', 3, 10, 1, 1],
    fern2: ['nature', 4, 10, 1, 1],
    flowerY: ['nature', 0, 11, 1, 1],
    flowerO: ['nature', 1, 11, 1, 1],
    clover: ['nature', 2, 11, 1, 1],
    flowerW: ['nature', 6, 11, 1, 1],
    logs: ['camp', 0, 0, 3, 1],
    logStack: ['camp', 0, 1, 2, 1],
    tent: ['camp', 4, 0, 3, 3],
    firepit: ['camp', 11, 3, 2, 2],
    firepitB: ['camp', 13, 3, 2, 2],
    barrel: ['camp', 4, 5, 1, 1],
    crate: ['element', 0, 0, 1, 1],
    pots: ['element', 1, 0, 1, 1],
    well: ['house', 22, 9, 1, 1],
  };
  const tryPut = (key, tx, ty, opts) => {
    const s = S[key];
    const fw = opts?.foot || [0, s[4] - 1, s[3], 1];
    if (!free(tx + fw[0], ty + fw[1], fw[2], fw[3])) return false;
    put(s, tx, ty, opts);
    occupy(tx + fw[0], ty + fw[1], fw[2], fw[3]);
    return true;
  };

  // Cabin (house occupying 6..8 x 13..15, door at 7,15; Bosse stands at 7,16).
  put(S.cabin, 6, 13, { tag: 'cabin' });
  occupy(6, 13, 3, 3);
  // Mine entrance in front of the cliff; Sten mines at (34,5).
  put(S.mine, 33, 2, { tag: 'mine' });
  occupy(33, 2, 3, 3);
  // Town ruins.
  const town = [
    ['ruinC', 18, 18],
    ['ruinA', 26, 18],
    ['ruinE', 31, 17],
    ['ruinBig', 34, 16],
    ['ruinB', 16, 23],
    ['ruinD', 29, 25],
    ['ruinTall', 37, 21],
    ['ruinWall', 21, 25],
    ['grave', 33, 25],
  ];
  for (const [k, x, y] of town) {
    const s = S[k];
    put(s, x, y, { tag: 'ruin' });
    occupy(x, y, s[3], s[4]);
  }
  // Keep key spots clear (cabin yard + palisade ring 3..11 x 12..19).
  rect(block, 2, 11, 12, 20);
  for (const [x, y] of Object.values(REGIONS)) rect(block, x - 1, y - 1, x + 1, y + 1);
  rect(block, 13, 9, 15, 11);
  rect(block, 31, 6, 33, 8);
  rect(block, 19, 21, 21, 23);
  rect(block, 34, 22, 36, 24);

  // Forest: big clusters first, then single trees, density falls off from the north-west.
  const forest = (x, y) => {
    let d = 0;
    if (x < 19 && y < 13) d = 1 - Math.max(0, (x - 13) / 6) * 0.6 - Math.max(0, (y - 9) / 4) * 0.5;
    if (x < 4 || y < 2) d = Math.max(d, 0.85);
    if (x > 36 && y > 9) d = Math.max(d, 0.5);
    if (y > 25 && x < 16) d = Math.max(d, 0.7);
    if (x < 3) d = Math.max(d, 0.8);
    if (x > 13 && x < 20 && y > 19) d = Math.max(d, 0.45);
    return d;
  };
  const clusters = [
    'pineCluster',
    'roundCluster',
    'roundCluster2',
    'pineCluster',
    'roundCluster3',
    'bigTree',
    'bigTree2',
  ];
  for (let i = 0; i < 260; i++) {
    const x = Math.floor(R() * W) - 1,
      y = Math.floor(R() * H) - 1;
    if (R() < forest(x + 2, y + 2) * 0.9) {
      const k = clusters[Math.floor(R() * clusters.length)];
      const s = S[k];
      tryPut(k, x, y, { foot: [0, s[4] - 2, s[3], 2] });
    }
  }
  const singles = [
    'treeRound',
    'treePine',
    'treePine',
    'treeBush',
    'treeTwin',
    'treeTwin2',
    'midTree',
    'treeRound',
  ];
  for (let i = 0; i < 1400; i++) {
    const x = Math.floor(R() * (W + 1)) - 1,
      y = Math.floor(R() * (H + 1)) - 1;
    const d = forest(x + 1, y + 1);
    if (R() < d * 0.95 || R() < 0.025) {
      const k = singles[Math.floor(R() * singles.length)];
      const s = S[k];
      tryPut(k, x, y, { foot: s[3] > 2 ? [0, s[4] - 2, s[3], 2] : [0, s[4] - 1, 2, 1] });
    }
  }
  // A few dead trees and stumps at the forest edge (Bosse's chopping).
  for (const [x, y] of [
    [9, 5],
    [5, 8],
    [10, 8],
    [4, 5],
  ])
    tryPut('stump', x, y, { foot: [0, 1, 2, 1] });
  // Mountain clutter.
  for (const [k, x, y] of [
    ['rocksGrey', 28, 2],
    ['boulderG', 36, 9],
    ['rockG1', 29, 8],
    ['boulderG2', 22, 1],
    ['smallRockG', 30, 4],
    ['rockG2', 24, 4],
    ['rockG1', 31, 9],
    ['pebble', 33, 9],
    ['pebble2', 28, 5],
    ['pebble', 36, 7],
    ['rockG2', 13, 13],
    ['pebble2', 17, 8],
  ])
    tryPut(k, x, y, { foot: [0, S[k][4] - 1, S[k][3], 1] });
  // Lakeside reeds and small bushes; meadow flowers.
  for (let i = 0; i < 230; i++) {
    const x = Math.floor(R() * W),
      y = Math.floor(R() * H);
    if (block[y][x]) continue;
    const meadow = (x - 13) ** 2 / 30 + (y - 15) ** 2 / 10 < 1;
    const shore = [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ].some(([dx, dy]) => inb(x + dx, y + dy) && water[y + dy][x + dx]);
    const r = R();
    let k = null;
    if (meadow && r < 0.6) k = ['flowerY', 'flowerO', 'clover', 'flowerW', 'flowerY'][Math.floor(R() * 5)];
    else if (shore && r < 0.7) k = ['fern', 'fern2', 'bush2'][Math.floor(R() * 3)];
    else if (r < 0.22) k = ['bush', 'bush2', 'bush3', 'fern', 'fern2', 'clover'][Math.floor(R() * 6)];
    if (k) {
      put(S[k], x, y, { flat: true });
      occupy(x, y, 1, 1, false);
    }
  }
  // Pines and rocks on the grassy plateaus (they are blocked for normal placement).
  for (const [k, x, y] of [
    ['treePine', 30, -1],
    ['treePine', 36, -1],
    ['treeRound', 38, 0],
    ['treePine', 37, 4],
    ['smallRockG', 26, -1],
    ['treePine', 32, 0],
    ['treePine', 24, -1],
    ['treeBush', 38, 5],
    ['rockG1', 34, -1],
  ])
    put(S[k], x, y);
  // Small static props.
  put(S.barrel, 20, 20);
  put(S.pots, 27, 21);
  put(S.barrel, 31, 21);
  put(S.crate, 36, 20);

  // Ground decals (drawn into the static layer): grass tufts, pebbles.
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const h = hash(x, y);
      if (water[y][x]) continue;
      if (dirt[y][x]) {
        if (h < 0.06) decals.push({ sheet: 'floor', c: h < 0.03 ? 0 : 1, r: 11, x, y });
        continue;
      }
      if (h < 0.16) decals.push({ sheet: 'floor', c: 1 + (Math.floor(h * 25) % 4), r: 12, x, y });
      else if (h > 0.985) decals.push({ sheet: 'fdetail', c: Math.floor(h * 1000) % 3, r: 2, x, y });
    }

  return { water, dirt, solid, mesas, objs, decals, S };
}

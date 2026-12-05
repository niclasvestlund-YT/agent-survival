// Canvas renderer: static terrain is baked once; objects + actors are y-sorted every frame.
import { T, W, H, blobPiece, REGIONS } from './map.js';

const SHEETS = {
  floor: 'tiles/TilesetFloor.png',
  water: 'tiles/TilesetWater.png',
  nature: 'tiles/TilesetNature.png',
  house: 'tiles/TilesetHouse.png',
  village: 'tiles/TilesetVillageAbandoned.png',
  camp: 'tiles/tileset_camp.png',
  element: 'tiles/TilesetElement.png',
  relief: 'tiles/TilesetReliefGrass.png',
  reliefd: 'tiles/TilesetReliefDetail.png',
  fdetail: 'tiles/TilesetFloorDetail.png',
  fire: 'fx/Fire.png',
  smoke: 'fx/Smoke.png',
  ripples: 'fx/Ripples.png',
  shadow: 'chars/Shadow.png',
  Hunter: 'chars/Hunter.png',
  Noble: 'chars/Noble.png',
  Cavegirl2: 'chars/Cavegirl2.png',
  Villager2: 'chars/Villager2.png',
  Monk: 'chars/Monk.png',
  Villager: 'chars/Villager.png',
  log: 'icons/Log.png',
  rock: 'icons/Rock.png',
  fish: 'icons/Fish.png',
  meat: 'icons/Meat.png',
  bar: 'icons/BarIron.png',
};
export const CAST = { Bosse: 'Hunter', Viktor: 'Noble', Mira: 'Cavegirl2', Grim: 'Villager2', Sten: 'Monk' };
export const castOf = (n) => CAST[n] || 'Villager';

export async function loadImages(base) {
  const out = {};
  await Promise.all(
    Object.entries(SHEETS).map(
      ([k, p]) =>
        new Promise((res) => {
          const im = new Image();
          im.onload = () => {
            out[k] = im;
            res();
          };
          im.onerror = () => res();
          im.src = base + p;
        }),
    ),
  );
  return out;
}

const WORK = new Set([
  'chop_wood',
  'mine_stone',
  'build_wall',
  'repair_wall',
  'upgrade_cabin',
  'craft_axe',
  'scavenge',
]);

export class Renderer {
  constructor(canvas, img, map) {
    this.c = canvas;
    this.ctx = canvas.getContext('2d');
    this.img = img;
    this.map = map;
    this.Z = 3;
    this.cam = { x: REGIONS.cabin[0] * T, y: REGIONS.cabin[1] * T };
    this.camPx = { x: 0, y: 0 };
    this.light = document.createElement('canvas');
    this.lctx = this.light.getContext('2d');
    this.particles = [];
    this.bake();
  }
  bake() {
    const { img, map } = this,
      c = document.createElement('canvas');
    c.width = W * T;
    c.height = H * T;
    const g = c.getContext('2d');
    g.imageSmoothingEnabled = false;
    const tile = (sheet, col, row, x, y) =>
      g.drawImage(img[sheet], col * T, row * T, T, T, x * T, y * T, T, T);
    // grass everywhere
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) tile('floor', 0, 12, x, y);
    for (const d of map.decals) if (!map.dirt[d.y][d.x] || d.r === 11) tile(d.sheet, d.c, d.r, d.x, d.y);
    // dirt paths (blob autotile, TilesetFloor yellow set at 0,7)
    for (let y = 0; y < H; y++)
      for (let x = 0; x < W; x++)
        if (map.dirt[y][x]) {
          const p = blobPiece(map.dirt, x, y, false);
          tile('floor', p ? p[0] : 1, 7 + (p ? p[1] : 1), x, y);
        }
    for (const d of map.decals) if (map.dirt[d.y][d.x] && d.r === 11) tile(d.sheet, d.c, d.r, d.x, d.y);
    // water (TilesetWater grass set at 0,6)
    for (let y = 0; y < H; y++)
      for (let x = 0; x < W; x++)
        if (map.water[y][x]) {
          const p = blobPiece(map.water, x, y, false);
          tile('water', p ? p[0] : 1, 6 + (p ? p[1] : 1), x, y);
        }
    // pier at Viktor's fishing spot
    tile('water', 0, 15, 28, 13);
    tile('water', 1, 15, 29, 13);
    tile('water', 2, 15, 30, 13);
    // snowy mesas with cliff walls
    for (const m of map.mesas) {
      for (let y = m.y0; y <= m.y1; y++)
        for (let x = m.x0; x <= m.x1; x++) {
          const L = x === m.x0 && x > 0,
            Rr = x === m.x1 && x < W - 1,
            top = y === m.y0 && y > 0,
            bot = y === m.y1;
          const col = L ? 1 : Rr ? 3 : 2,
            row = top ? 0 : bot ? 2 : 1;
          tile('relief', col, row, x, y);
        }
      for (let k = 1; k <= m.wall; k++)
        for (let x = m.x0; x <= m.x1; x++) {
          const L = x === m.x0 && x > 0,
            Rr = x === m.x1 && x < W - 1;
          tile('relief', L ? 4 : Rr ? 6 : 5, k === m.wall ? 2 : 1, x, m.y1 + k);
        }
    }
    for (const m of map.mesas)
      for (let y = m.y0; y <= m.y1; y++)
        for (let x = m.x0; x <= m.x1; x++) {
          const h = ((x * 73856093) ^ (y * 19349663)) >>> 0;
          if (h % 5 === 0 && y < m.y1 && x > m.x0 && x < m.x1) tile('floor', 1 + (h % 4), 12, x, y);
        }
    this.ground = c;
    // minimap source (same canvas)
  }
  resize(w, h, dpr) {
    dpr = Math.max(1, Math.round(dpr));
    this.vw = w;
    this.vh = h;
    this.c.width = Math.round(w * dpr);
    this.c.height = Math.round(h * dpr);
    this.dpr = dpr;
    this.Z = Math.max(2, Math.round(Math.min(w, h * 1.6) / 420)) * Math.max(1, Math.round(dpr)); // 3x on 1280x800, 2x on phones (in CSS px)
    this.light.width = Math.ceil(this.c.width / this.Z) + 2;
    this.light.height = Math.ceil(this.c.height / this.Z) + 2;
  }
  screenOf(wx, wy) {
    return {
      x: (Math.round(wx) * this.Z - this.camPx.x) / this.dpr,
      y: (Math.round(wy) * this.Z - this.camPx.y) / this.dpr,
    };
  }
  worldOf(sx, sy) {
    return { x: (sx * this.dpr + this.camPx.x) / this.Z, y: (sy * this.dpr + this.camPx.y) / this.Z };
  }
  frame(S) {
    const { ctx, img, Z } = this,
      cw = this.c.width,
      ch = this.c.height,
      t = S.now;
    // camera: smooth follow, clamp, snap to art pixels
    const k = 1 - Math.pow(0.0015, S.dt);
    this.cam.x += (S.camTarget.x - this.cam.x) * k;
    this.cam.y += (S.camTarget.y - this.cam.y) * k;
    let cx = Math.round(this.cam.x * Z - cw / 2),
      cy = Math.round(this.cam.y * Z - ch / 2);
    cx = Math.max(0, Math.min(W * T * Z - cw, cx));
    cy = Math.max(0, Math.min(H * T * Z - ch, cy));
    if (W * T * Z < cw) cx = Math.round((W * T * Z - cw) / 2);
    if (H * T * Z < ch) cy = Math.round((H * T * Z - ch) / 2);
    cx -= cx % Z;
    cy -= cy % Z;
    this.camPx = { x: cx, y: cy };
    ctx.imageSmoothingEnabled = false;
    ctx.fillStyle = '#1a2a1a';
    ctx.fillRect(0, 0, cw, ch);
    ctx.drawImage(this.ground, 0, 0, W * T, H * T, -cx, -cy, W * T * Z, H * T * Z);
    const D = (im, sx, sy, sw, sh, x, y) =>
      ctx.drawImage(im, sx, sy, sw, sh, Math.round(x) * Z - cx, Math.round(y) * Z - cy, sw * Z, sh * Z);
    // animated water ripples on a few deep tiles
    const rf = Math.floor(t / 260) % 4;
    for (const [x, y, o] of [
      [32, 14, 0],
      [34, 15, 1],
      [31, 16, 2],
      [35, 13, 3],
      [33, 12, 1],
    ])
      if (this.map.water[y]?.[x]) D(img.ripples, ((rf + o) % 4) * 16, 0, 16, 16, x * T, y * T);
    // y-sorted drawables
    const list = [];
    const vx0 = cx / Z - 64,
      vx1 = (cx + cw) / Z + 64,
      vy0 = cy / Z - 64,
      vy1 = (cy + ch) / Z + 64;
    for (const o of this.map.objs)
      if (o.x + o.sw > vx0 && o.x < vx1 && o.y + o.sh > vy0 && o.y < vy1) list.push(o);
    for (const o of S.dynamic) list.push(o);
    for (const a of S.actors) list.push({ actor: a, sortY: a.py * 1 + 15 });
    list.sort((a, b) => a.sortY - b.sortY);
    for (const o of list) {
      if (o.actor) {
        this.drawActor(o.actor, D, t, S);
        continue;
      }
      if (o.draw) {
        o.draw(D, ctx, Z, cx, cy, t);
        continue;
      }
      D(img[o.sheet], o.sx, o.sy, o.sw, o.sh, o.x, o.y);
    }
    // particles
    this.particles = this.particles.filter((p) => (p.life -= S.dt) > 0);
    for (const p of this.particles) {
      p.x += p.vx * S.dt;
      p.y += p.vy * S.dt;
      p.vy += (p.g ?? 60) * S.dt;
      ctx.fillStyle = p.c;
      ctx.fillRect(Math.round(p.x) * Z - cx, Math.round(p.y) * Z - cy, Z * (p.s || 1), Z * (p.s || 1));
    }
    // selection/hover ring is drawn by drawActor; night lighting last
    this.drawLight(S);
  }
  drawActor(a, D, t, S) {
    const { img } = this,
      sheet = img[castOf(a.name)] || img.Villager,
      Z = this.Z;
    const x = a.px,
      y = a.py; // world px of the 16x16 cell's top-left
    D(img.shadow, 0, 0, 12, 7, x + 2, y + 11);
    let col = a.dir,
      row = 0;
    if (a.moving) row = Math.floor(a.walkT * 7) % 4;
    else if (a.state === 'work') {
      row = Math.floor(t / 280) % 2 ? 4 : 0;
      if (row === 4 && Math.random() < S.dt * 6) this.spark(a);
    } else if (a.state === 'sleep') {
      col = 0;
      row = 0;
    }
    const bob = !a.moving && a.state !== 'sleep' && Math.floor(t / 600 + a.seed) % 2 ? 0 : 0;
    D(sheet, col * 16, row * 16, 16, 16, x, y - 2 + bob);
    if (a.state === 'sleep') {
      const ctx = this.ctx;
      ctx.fillStyle = '#e8f0ff';
      for (let i = 0; i < 3; i++) {
        const ph = (t / 1400 + i / 3) % 1;
        const zx = x + 10 + ph * 6 + Math.sin(ph * 6) * 2,
          zy = y - 2 - ph * 12;
        this.zGlyph(zx, zy, 1 + (i === 2 ? 1 : 0), 1 - ph);
      }
    }
    if (a.name === 'Bosse') {
      // small bobbing marker
      const by = y - 9 + (Math.floor(t / 400) % 2);
      const ctx = this.ctx;
      ctx.fillStyle = '#ffe27a';
      const px = Math.round(x + 6) * Z - this.camPx.x,
        py = Math.round(by) * Z - this.camPx.y;
      ctx.fillStyle = '#2a1a0e';
      ctx.fillRect(px - Z, py - Z, Z * 6, Z * 2);
      ctx.fillRect(px, py + Z, Z * 4, Z);
      ctx.fillRect(px + Z, py + Z * 2, Z * 2, Z);
      ctx.fillStyle = '#ffd34d';
      ctx.fillRect(px, py - 0, Z * 4, Z);
      ctx.fillRect(px + Z, py + Z, Z * 2, Z);
    }
    if (a.hover || a.selected) {
      const ctx = this.ctx;
      ctx.strokeStyle = a.selected ? '#ffd34d' : '#fff3c4';
      ctx.lineWidth = Z;
      ctx.beginPath();
      ctx.ellipse((x + 8) * Z - this.camPx.x, (y + 14.5) * Z - this.camPx.y, 7 * Z, 3 * Z, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
  }
  zGlyph(x, y, s, alpha) {
    const ctx = this.ctx,
      Z = this.Z,
      X = Math.round(x) * Z - this.camPx.x,
      Y = Math.round(y) * Z - this.camPx.y,
      u = Z * s;
    ctx.globalAlpha = Math.max(0, alpha);
    ctx.fillStyle = '#dfe8ff';
    ctx.fillRect(X, Y, u * 3, u);
    ctx.fillRect(X + u, Y + u, u, u);
    ctx.fillRect(X, Y + u * 2, u * 3, u);
    ctx.globalAlpha = 1;
  }
  spark(a) {
    const wood = a.action === 'chop_wood';
    for (let i = 0; i < 2; i++)
      this.particles.push({
        x: a.px + 8 + (a.dir === 2 ? -6 : a.dir === 3 ? 10 : 2),
        y: a.py + 8,
        vx: (Math.random() - 0.5) * 40,
        vy: -30 - Math.random() * 30,
        life: 0.45,
        c: wood ? '#c8874a' : a.action === 'mine_stone' ? '#b9c2c0' : '#e8d9a8',
      });
  }
  drawLight(S) {
    const dark = S.darkness;
    if (dark <= 0.01 && !S.dusk) return;
    const { lctx, light, Z, ctx } = this,
      ox = this.camPx.x / Z,
      oy = this.camPx.y / Z;
    lctx.globalCompositeOperation = 'source-over';
    lctx.clearRect(0, 0, light.width, light.height);
    if (S.dusk > 0.01) {
      lctx.fillStyle = `rgba(255,120,40,${S.dusk * 0.18})`;
      lctx.fillRect(0, 0, light.width, light.height);
    }
    lctx.fillStyle = `rgba(8,14,44,${dark * 0.72})`;
    lctx.fillRect(0, 0, light.width, light.height);
    lctx.globalCompositeOperation = 'destination-out';
    for (const L of S.lights) {
      const fl = 1 + Math.sin(S.now / 90 + L.x) * 0.04 + Math.sin(S.now / 37 + L.y) * 0.03;
      const r = L.r * fl,
        g = lctx.createRadialGradient(L.x - ox, L.y - oy, 0, L.x - ox, L.y - oy, r);
      g.addColorStop(0, `rgba(0,0,0,${(L.a ?? 1) * 0.85})`);
      g.addColorStop(0.45, `rgba(0,0,0,${(L.a ?? 1) * 0.5})`);
      g.addColorStop(1, 'rgba(0,0,0,0)');
      lctx.fillStyle = g;
      lctx.fillRect(L.x - ox - r, L.y - oy - r, r * 2, r * 2);
    }
    lctx.globalCompositeOperation = 'source-over';
    for (const L of S.lights)
      if (L.warm) {
        const r = L.r * 1.05,
          g = lctx.createRadialGradient(L.x - ox, L.y - oy, 0, L.x - ox, L.y - oy, r);
        g.addColorStop(0, `rgba(255,150,70,${0.22 * dark})`);
        g.addColorStop(0.6, `rgba(255,120,60,${0.14 * dark})`);
        g.addColorStop(1, 'rgba(255,120,60,0)');
        lctx.fillStyle = g;
        lctx.fillRect(L.x - ox - r, L.y - oy - r, r * 2, r * 2);
      }
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(light, 0, 0, light.width, light.height, 0, 0, light.width * Z, light.height * Z);
    // warm glow on top
    ctx.globalCompositeOperation = 'lighter';
    for (const L of S.lights)
      if (L.warm) {
        const fl = 1 + Math.sin(S.now / 70 + L.x) * 0.06;
        const X = L.x * Z - this.camPx.x,
          Y = L.y * Z - this.camPx.y,
          r = L.r * 0.7 * Z * fl;
        const g = ctx.createRadialGradient(X, Y, 0, X, Y, r);
        g.addColorStop(0, `rgba(255,140,50,${0.22 * dark})`);
        g.addColorStop(0.5, `rgba(255,110,40,${0.07 * dark})`);
        g.addColorStop(1, 'rgba(255,100,30,0)');
        ctx.fillStyle = g;
        ctx.fillRect(X - r, Y - r, r * 2, r * 2);
      }
    ctx.globalCompositeOperation = 'source-over';
    ctx.imageSmoothingEnabled = false;
  }
}

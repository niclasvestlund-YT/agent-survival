// Entry for the pixel-art renderer (/art.html). Only consumes the public API:
// GET /api/state, GET /api/report, POST /api/order. Everything visual is derived client-side.
import { buildMap, T, W, H, REGIONS } from './map.js';
import { Renderer, loadImages, castOf } from './renderer.js';
import { AudioWorld } from './audio.js';
import { Juice } from './juice.js';
import { initSkills, renderSkills } from './skills.js';
import { initBuild, buildObjects } from './build.js';

const $ = (s) => document.querySelector(s);
const params = new URLSearchParams(location.search);
const A = '/render/assets/';
const img = await loadImages(A);
await document.fonts.load('16px Ninja').catch(() => {});
const map = buildMap();
const R = new Renderer($('#view'), img, map);
window.__R = R; // for scripted screenshots/tests
const audio = new AudioWorld('/render/assets/audio/');
const juice = new Juice();
audio.installUnlock(document);
audio.bindControls({ muteBtn: $('#muteBtn'), slider: $('#vol'), hint: $('#audioHint') });
document.addEventListener('click', e => {
  if (e.target.closest('#muteBtn') || e.target.closest('#vol') || e.target.closest('#say button') || e.target.closest('#words')) return;
  if (e.target.closest('button') || e.target.closest('#jump') || e.target.closest('#reportBtn')) audio.play('click');
});

let world = null,
  lastTick = null,
  tickAt = performance.now(),
  tickMs = 5000,
  follow = true,
  selected = null,
  hover = null;
const actors = new Map(); // name -> view state
const chat = JSON.parse(localStorage.getItem('artChat') || '[]');
let bubble = JSON.parse(localStorage.getItem('artBubble') || 'null');
if (params.get('say')) bubble = { text: params.get('say'), at: Date.now() };

// ---------- layout ----------
function resize() {
  R.resize(innerWidth, innerHeight, devicePixelRatio || 1);
  const c = $('#view');
  c.style.width = innerWidth + 'px';
  c.style.height = innerHeight + 'px';
}
addEventListener('resize', resize);
resize();
const forceZoom = Number(params.get('zoom'));
if (forceZoom) {
  R.Z = forceZoom * R.dpr;
  R.light.width = Math.ceil(R.c.width / R.Z) + 2;
  R.light.height = Math.ceil(R.c.height / R.Z) + 2;
}

// ---------- state ----------
const night = (t) => t % 144 < 36 || t % 144 >= 120;
const clock = (t) => {
  const n = t * 10;
  return `Day ${Math.floor(n / 1440) + 1} ${String(Math.floor((n % 1440) / 60)).padStart(2, '0')}:${String(n % 60).padStart(2, '0')}`;
};
const VERB = { chop_wood: 'chopping wood', walk_to: 'walking', store_items: 'storing supplies', mine_stone: 'mining stone', trade_with: 'trading', talk_to: 'talking', guard_cabin: 'guarding the cabin', build_wall: 'building the wall', scavenge: 'scavenging', sleep: 'sleeping', fish: 'fishing', eat: 'eating', wait: 'waiting', craft_axe: 'crafting an axe', repair_wall: 'repairing the wall', upgrade_cabin: 'upgrading the cabin', pay_tribute: 'paying tribute', hide: 'hiding' };
const REGIONS_EN = { cabin: 'the cabin', forest: 'the forest', lake: 'the lake', mountain: 'the mountain', town: 'town', meadow: 'the meadow' };
const verb = (a) => !a ? 'resting' : (a.label || a.actionLabel || a.labelSv || a.actionLabelSv || VERB[a.type] || (a.type || '').replaceAll('_', ' ')) + (a.type === 'walk_to' && (a.region || a.npc) ? ' to ' + (REGIONS_EN[a.region] || a.npc || a.region) : a.npc ? ' with ' + a.npc : '');

// Camera visits are transient and never change actor positions.
const validWhere = (p) => p && Number.isFinite(p.x) && Number.isFinite(p.y);
let lastDrag = 0, cameraVisit = null, pendingEvent = null, seenEvents = null, seenThread = null, seenFocus = null, replayTimer = null, replaying = false;
const autoCamera = $('#autoCamera');
autoCamera.checked = localStorage.getItem('autoCamera') !== 'off';
autoCamera.onchange = () => { localStorage.setItem('autoCamera', autoCamera.checked ? 'on' : 'off'); };
function finishVisit(resume = true) {
  if (!cameraVisit) return;
  R.Z = cameraVisit.zoom;
  R.light.width = Math.ceil(R.c.width / R.Z) + 2; R.light.height = Math.ceil(R.c.height / R.Z) + 2;
  cameraVisit = null; $('#toast').hidden = true;
  if (resume) follow = true;
}
function visit(where, label, duration = 4200) {
  if (!validWhere(where)) return;
  finishVisit(false);
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  cameraVisit = { start: performance.now(), duration, from: { ...R.cam }, to: { x: where.x * T + 8, y: where.y * T + 8 }, zoom: R.Z, reduced };
  follow = false; $('#toast').textContent = label || 'Event'; $('#toast').hidden = false;
}
function updateCamera(now) {
  if (!cameraVisit) return;
  const v = cameraVisit, elapsed = now - v.start;
  if (elapsed >= v.duration) { finishVisit(!replaying); return; }
  const p = v.reduced ? 1 : Math.min(1, elapsed / 1200), ease = 1 - (1 - p) ** 3;
  camTarget = { x: v.from.x + (v.to.x - v.from.x) * ease, y: v.from.y + (v.to.y - v.from.y) * ease };
  const zoomFactor = v.reduced ? 1 : 1 + .12 * Math.min(1, elapsed / 1200, (v.duration - elapsed) / 500);
  R.Z = v.zoom * zoomFactor;
  R.light.width = Math.ceil(R.c.width / R.Z) + 2; R.light.height = Math.ceil(R.c.height / R.Z) + 2;
}
function offerEvent(where, label) {
  pendingEvent = { where, label };
  if (!autoCamera.checked || Date.now() - lastDrag < 10000 || replaying || $('#away').open) { $('#showEvent').hidden = false; return; }
  $('#showEvent').hidden = true; visit(where, label);
}
$('#log').onclick = () => { logOpen = !logOpen; renderChat(); $('#log').scrollTop = 1e9; };
$('#showEvent').onclick = () => { if (pendingEvent) visit(pendingEvent.where, pendingEvent.label); $('#showEvent').hidden = true; };
function observeEvents(w) {
  const events = (w.events || []).filter((e) => ['raid', 'consequence', 'goal'].includes(e.kind) && validWhere(e.where));
  const keys = new Set(events.map((e) => `${e.tick}:${e.kind}:${e.who}:${e.what}`));
  let candidate = null;
  if (seenEvents) { const e = events.findLast((e) => !seenEvents.has(`${e.tick}:${e.kind}:${e.who}:${e.what}`)); if (e) candidate = { where: e.where, label: e.text || e.sv || 'A notable event' }; }
  const threadKey = w.thread?.kind === 'dilemma' ? String(w.thread.id || w.thread.createdTick) : null;
  if (seenEvents && threadKey && threadKey !== seenThread && validWhere(w.thread.where)) candidate = { where: w.thread.where, label: w.thread.title || w.thread.text || 'A dilemma' };
  const f = w.focus, focusKey = f && validWhere(f) ? `${f.tick}:${f.kind}:${f.x}:${f.y}` : null;
  if (seenEvents && focusKey && focusKey !== seenFocus) candidate = { where: f, label: f.label || 'A notable event' };
  seenEvents = keys; seenThread = threadKey; seenFocus = focusKey;
  if (candidate) offerEvent(candidate.where, candidate.label);
}
// Text diet: first sentence, clipped to n words.
const brief = (text, n = 8) => {
  const first = String(text || '').trim().split(/(?<=[.!?])\s+/)[0] || '';
  const ws = first.split(/\s+/);
  return ws.length <= n ? first : ws.slice(0, n).join(' ').replace(/[,;:]$/, '') + '…';
};
const hoursLeft = (left) => (left >= 6 ? Math.ceil(left / 6) + 'h' : left * 10 + 'm');
function threadCard(t, tick) {
  const left = t.expiresTick != null && Number.isFinite(tick) ? Math.max(0, t.expiresTick - tick) : null;
  const tip = [t.expiresClock && `Reply before ${t.expiresClock}`, t.stakes?.ignore && `If ignored: ${t.stakes.ignore}`].filter(Boolean).join('. ');
  const cd = left != null ? `<span class="cd${left <= 36 ? ' soon' : ''}" title="${esc(tip)}"><img src="${A}icons/Hourglass.png" alt="time left">${hoursLeft(left)}</span>` : '';
  const opts = (t.options || []).map((o) => {
    const label = typeof o === 'string' ? o : o.label || o.text || o.order || '';
    const order = typeof o === 'string' ? o : o.order || o.text || o.label || '';
    const short = (typeof o === 'object' && o.short) || label.split(/\s+/).slice(0, 4).join(' ');
    return `<button data-say="${esc(order)}" title="${esc(typeof o === 'object' ? o.hint || label : label)}">${esc(short)}</button>`;
  }).join('');
  return `<div class="thread ${t.kind === 'dilemma' ? 'dilemma' : ''}"><div class="th-head">${t.title ? `<strong>${esc(t.title)}</strong>` : '<strong>Bosse asks</strong>'}${cd}${validWhere(t.where) ? '<button class="where" data-show-thread title="Show where" aria-label="Show where">◎</button>' : ''}</div><div class="th-line" title="${esc(t.text)}">${esc(t.short || brief(t.text, 12))}</div>${opts ? `<div class="opts">${opts}</div>` : ''}</div>`;
}
function wireThread(root) {
  root.querySelectorAll('[data-say]').forEach((b) => b.onclick = () => send(b.dataset.say));
  root.querySelectorAll('[data-show-thread]').forEach((b) => b.onclick = () => { if (world?.thread) visit(world.thread.where, world.thread.title || world.thread.text); });
}
function stopReplay() {
  if (!replaying) return;
  clearTimeout(replayTimer); replaying = false; finishVisit(); follow = true; $('#replayBar').hidden = true;
  if (!$('#away').open) $('#away').showModal();
}
function playReplay(moments) {
  if (!moments.length) return;
  replaying = true; $('#away').close(); $('#replayBar').hidden = false;
  let i = 0;
  function next() {
    if (!replaying) return;
    if (i >= moments.length) { stopReplay(); return; }
    const m = moments[i++], label = m.label || m.text || 'A moment';
    $('#replayCaption').textContent = label; visit(m.where, label, 2500); replayTimer = setTimeout(next, 2500);
  }
  next(); $('#stopReplay').focus();
}
$('#stopReplay').onclick = stopReplay;
addEventListener('keydown', (e) => { if (e.key === 'Escape' && replaying) { e.preventDefault(); stopReplay(); } });

async function refresh() {
  try {
    const w = await (await fetch('/api/state', { cache: 'no-store' })).json();
    if (lastTick !== null && w.tick !== lastTick) {
      const dt = performance.now() - tickAt;
      if (w.tick - lastTick === 1 && dt > 200 && dt < 60000) tickMs = tickMs * 0.6 + dt * 0.4;
      tickAt = performance.now();
    } else if (lastTick === null) tickAt = performance.now();
    lastTick = w.tick;
    observeEvents(w);
    world = w;
    renderSkills(w);
    w.actors.forEach((a, i) => {
      let v = actors.get(a.name);
      if (!v) {
        v = { name: a.name, x: a.x, y: a.y, dir: 0, walkT: 0, seed: i * 1.7, px: a.x * T, py: a.y * T };
        actors.set(a.name, v);
      }
      v.tx = a.x;
      v.ty = a.y;
      v.action = a.action?.type || null;
      v.data = a;
      if (Math.hypot(v.tx - v.x, v.ty - v.y) > 8) {
        v.x = v.tx;
        v.y = v.ty;
      }
    });
    for (const n of [...actors.keys()]) if (!w.actors.some((a) => a.name === n)) actors.delete(n);
    hud();
  } catch (e) {
    console.warn(e);
  }
}

// ---------- dynamic world objects (cabin upgrades, storage, POIs) ----------
const SH = (sheet, c, r, w, h, x, y, sort = 0) => ({
  sheet,
  sx: c * T,
  sy: r * T,
  sw: w * T,
  sh: h * T,
  x,
  y,
  sortY: y + h * T + sort,
});
// Palisade ring around the cabin yard, built in five stages; gates north (forest path) and east (road).
const RING = (() => {
  const s = [],
    x0 = 3,
    x1 = 11,
    y0 = 12,
    y1 = 19,
    gate = (x, y) => (y === y0 && (x === 6 || x === 7)) || (x === x1 && (y === 17 || y === 18));
  for (let x = x1; x >= x0; x--) if (!gate(x, y0)) s.push([x, y0, 'h']);
  for (let y = y0 + 1; y < y1; y++) if (!gate(x0, y)) s.push([x0, y, 'v']);
  for (let x = x0; x <= x1; x++) s.push([x, y1, 'h']);
  for (let y = y1 - 1; y > y0; y--) if (!gate(x1, y)) s.push([x1, y, 'v']);
  // order: start at the east gate and go around, so the first stages protect the road side
  return s;
})();
function dynamicObjects(t) {
  const out = [];
  if (!world) return out;
  out.push(...buildObjects(world));
  const c = world.cabin || {},
    st = c.storage || {};
  const walls = Math.max(0, Math.min(5, c.walls || 0)),
    n = Math.round((RING.length * walls) / 5),
    strong = !!c.strongWalls;
  for (let i = 0; i < n; i++) {
    const [x, y, o] = RING[i];
    const [col, row] = strong
      ? o === 'h'
        ? [11 + (x & 1), 9]
        : [11, 8]
      : o === 'h'
        ? [11 + (x & 1), 5]
        : [11, 4];
    out.push(SH('house', col, row, 1, 1, x * T, y * T));
  }
  // Ruined stubs for the parts not yet built (so the yard reads as "unfinished")
  // Wood pile grows with stored wood, stones, food crates, chest, lock.
  const wood = st.wood || 0;
  if (wood > 0) out.push(SH('camp', 0, 1, 2, 1, 9 * T, 14 * T));
  if (wood >= 8) out.push(SH('camp', 0, 0, 2, 1, 9 * T, 13 * T + 8));
  if (wood >= 16) out.push(SH('camp', 2, 1, 1, 1, 9 * T + 8, 15 * T - 6));
  if ((st.stone || 0) > 0) out.push(SH('nature', 17, 17, 1, 1, 4 * T + 4, 14 * T + 2));
  if ((st.stone || 0) >= 4) out.push(SH('nature', 18, 17, 1, 1, 4 * T + 12, 14 * T + 8));
  if ((st.stone || 0) >= 10) out.push(SH('nature', 15, 14, 2, 2, 3 * T + 12, 13 * T + 4));
  if ((st.food || 0) + (st.fish || 0) > 0) out.push(SH('element', 0, 0, 1, 1, 5 * T, 16 * T + 2));
  if ((st.food || 0) + (st.fish || 0) >= 8) out.push(SH('camp', 4, 5, 1, 1, 4 * T + 2, 16 * T + 6));
  if ((st.scrap || 0) > 0)
    out.push({ sheet: 'bar', sx: 0, sy: 0, sw: 16, sh: 16, x: 9 * T + 2, y: 16 * T + 4, sortY: 17 * T });
  if (c.chest) out.push(SH('element', 3, 1, 1, 1, 5 * T, 15 * T + 2, 2));
  if (c.lock)
    out.push({
      sortY: 16 * T,
      draw: (D, ctx, Z, cx, cy) => {
        const X = (7 * T + 10) * Z - cx,
          Y = (15 * T + 4) * Z - cy;
        ctx.fillStyle = '#1b1b1b';
        ctx.fillRect(X - Z, Y - Z, 6 * Z, 7 * Z);
        ctx.fillStyle = '#ffd34d';
        ctx.fillRect(X, Y + Z, 4 * Z, 4 * Z);
        ctx.fillStyle = '#1b1b1b';
        ctx.fillRect(X + Z, Y - 2 * Z, 2 * Z, Z * 2);
        ctx.fillRect(X + Z * 1.5, Y + 2 * Z, Z, Z);
      },
    });
  // Campfires (POI in the forest + home fire in the yard)
  const fires = [{ x: 4.5, y: 17.5, home: true }];
  for (const p of world.pois || [])
    if (p.name === 'campfire') fires.push({ x: p.x + 0.5, y: p.y + 0.5, lit: (p.amount ?? 1) >= 0 });
  for (const f of fires) {
    const fx = f.x * T,
      fy = f.y * T;
    out.push(SH('camp', 10, 3, 2, 2, fx - 16, fy - 16, -8));
    if (Math.random() < 0.04)
      R.particles.push({
        x: fx + (Math.random() - 0.5) * 4,
        y: fy - 8,
        vx: (Math.random() - 0.5) * 6,
        vy: -18,
        g: -10,
        life: 1.1,
        c: Math.random() < 0.5 ? '#ffb347' : '#ffe08a',
      });
    out.push({
      sortY: fy + 9,
      draw: (D) => {
        const fr = 1 + (Math.floor(t / 120 + f.x * 3) % 4);
        D(img.fire, fr * 8, 0, 8, 12, fx - 4, fy - 11);
      },
    });
  }
  for (const p of world.pois || []) {
    if (p.name === 'crate') out.push(SH('element', 0, 0, 1, 1, p.x * T, p.y * T));
    if (p.name === 'hidden stash') out.push(SH('element', 1, 1, 1, 1, p.x * T, p.y * T));
  }
  return out;
}
function lights(t) {
  const L = [
    { x: 4.5 * T, y: 17.2 * T, r: 62, warm: true },
    { x: 7.5 * T, y: 14.8 * T, r: 40, warm: true },
  ];
  for (const p of world?.pois || [])
    if (p.name === 'campfire') L.push({ x: (p.x + 0.5) * T, y: (p.y + 0.3) * T, r: 58, warm: true });
  const b = actors.get('Bosse');
  if (b) L.push({ x: b.px + 8, y: b.py + 8, r: 30, a: 0.75 });
  for (const v of actors.values())
    if (v.name !== 'Bosse') L.push({ x: v.px + 8, y: v.py + 8, r: 14, a: 0.45 });
  L.push({ x: 34.5 * T, y: 4.6 * T, r: 26, warm: true, a: 0.8 }); // lamp at the mine
  return L;
}

// ---------- per-frame update ----------
function stepActors(dt) {
  for (const v of actors.values()) {
    const dx = v.tx - v.x,
      dy = v.ty - v.y,
      d = Math.hypot(dx, dy);
    const speed = Math.max(0.55, Math.min(3, d / Math.max(1.5, (tickMs / 1000) * 0.9)));
    if (d > 0.01) {
      const s = Math.min(d, speed * dt);
      v.x += (dx / d) * s;
      v.y += (dy / d) * s;
      v.moving = true;
      v.walkT += dt * Math.max(0.8, speed);
      v.dir = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 3 : 2) : dy > 0 ? 0 : 1;
    } else {
      v.moving = false;
      v.x = v.tx;
      v.y = v.ty;
      if (v.action === 'fish') v.dir = 3;
      else if (v.action === 'chop_wood') v.dir = 1;
      else if (v.action === 'mine_stone') v.dir = 1;
      else if (
        ['build_wall', 'repair_wall', 'upgrade_cabin', 'guard_cabin', 'sleep', 'wait'].includes(v.action)
      )
        v.dir = 0;
      else if (v.action === 'talk_to' || v.action === 'trade_with') {
        const o = actors.get(v.data?.action?.npc);
        if (o) v.dir = Math.abs(o.x - v.x) > Math.abs(o.y - v.y) ? (o.x > v.x ? 3 : 2) : o.y > v.y ? 0 : 1;
      }
    }
    v.state = v.moving
      ? 'walk'
      : v.action === 'sleep'
        ? 'sleep'
        : [
              'chop_wood',
              'mine_stone',
              'build_wall',
              'repair_wall',
              'upgrade_cabin',
              'craft_axe',
              'scavenge',
            ].includes(v.action)
          ? 'work'
          : 'idle';
    // Small deterministic offset so people on the same tile don't overlap completely
    const same = [...actors.values()].filter(
      (o) => o !== v && Math.abs(o.tx - v.tx) < 0.5 && Math.abs(o.ty - v.ty) < 0.5,
    );
    const off = same.length ? ([...actors.keys()].indexOf(v.name) % 2 ? 7 : -7) : 0;
    v.off = (v.off || 0) + (off - (v.off || 0)) * Math.min(1, dt * 6);
    v.px = v.x * T + v.off;
    v.py = v.y * T;
    v.hover = hover === v.name;
    v.selected = selected === v.name;
  }
}
function sky() {
  // smooth day/night from tick + interpolated fraction
  if (!world) return { darkness: 0, dusk: 0, minute: 480 };
  const frac = Math.min(1, (performance.now() - tickAt) / tickMs); const m = ((world.tick % 144) + frac) * 10;
  const h = m / 60; let d = 0, dusk = 0;
  if (h >= 18 && h < 20.5) { d = (h - 18) / 2.5; dusk = 1 - Math.abs(h - 19.2) / 1.3; } else if (h >= 20.5 || h < 5) d = 1; else if (h >= 5 && h < 7) { d = 1 - (h - 5) / 2; dusk = 1 - Math.abs(h - 6.2) / 1; }
  if (params.get('demo') === 'night' || params.get('light') === 'night') d = 1, dusk = 0; if (params.get('demo') === 'day' || params.get('demo') === 'juice' || params.get('demo') === 'audio' || params.get('light') === 'day') d = 0, dusk = 0;
  return { darkness: Math.max(0, Math.min(1, d)), dusk: Math.max(0, dusk), minute: m };
}

let last = performance.now(),
  fpsAvg = 60;
function loop(now) {
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  fpsAvg = fpsAvg * 0.95 + (1 / Math.max(dt, 1e-3)) * 0.05;
  if (world) {
    stepActors(dt);
    const b = actors.get('Bosse');
    updateCamera(now);
    if (follow && b) camTarget = { x: b.px + 8, y: b.py + 8 };
    const S = { now, dt, actors: [...actors.values()], dynamic: dynamicObjects(now), camTarget, ...sky() };
    S.lights = lights(now);
    juice.update(dt, { actors, R, world });
    const fires = (S.lights || []).filter((L) => L.warm).map((L) => ({ x: L.x, y: L.y }));
    audio.update({ cam: R.cam, night: S.darkness > 0.5, actors: S.actors, fires, now });
    R.frame(S);
    overlays(S);
    drawMini();
    drawSky(S);
  }
  requestAnimationFrame(loop);
}
let camTarget = { x: REGIONS.cabin[0] * T, y: REGIONS.cabin[1] * T };
if (params.get('focus') && REGIONS[params.get('focus')]) {
  follow = false;
  camTarget = { x: REGIONS[params.get('focus')][0] * T, y: REGIONS[params.get('focus')][1] * T };
}

// ---------- DOM overlays: name tags + speech bubble ----------
const labels = $('#labels');
function overlays(S) {
  const tags = [];
  for (const v of actors.values())
    if (v.hover || v.selected) {
      const p = R.screenOf(v.px + 8, v.py + 16);
      tags.push(
        `<div class="tag" style="left:${p.x}px;top:${p.y + 4}px">${v.name}<small>${verb(v.data?.action)}</small></div>`,
      );
    }
  const html = tags.join('');
  if (labels._h !== html) {
    labels.innerHTML = html;
    labels._h = html;
  }
  const el = $('#bubble'),
    b = actors.get('Bosse');
  const show = bubble && b && (Date.now() - bubble.at < 45000 || params.get('say'));
  el.hidden = !show;
  if (show) {
    $('#bubbleText').textContent = brief(bubble.text, 8);
    const p = R.screenOf(b.px + 8, b.py - 12);
    el.dataset.ax = p.x;
    el.style.left = Math.round(p.x) + 'px';
    el.style.top = Math.round(p.y) + 'px';
    avoidPanels(el, p.x, p.y);
  }
}
// Keep the speech bubble off the HUD panels: try to slide it beside, below or above whatever it overlaps.
const HUD = ['#hero', '#skills', '#clock', '#audioCtrl', '#dilemmaBanner', '#quest', '#mapPanel', '#store', '#chat', '#buildBar', '#eventControls'];
function avoidPanels(el, x, y) {
  const w = el.offsetWidth, h = el.offsetHeight, vw = innerWidth, vh = innerHeight;
  const panels = HUD.map((q) => document.querySelector(q)).filter((n) => n && !n.hidden && n.offsetWidth).map((n) => n.getBoundingClientRect());
  const box = (cx, cy) => ({ left: cx - w / 2, right: cx + w / 2, top: cy - h, bottom: cy });
  const hits = (b) => panels.find((r) => b.left < r.right && b.right > r.left && b.top < r.bottom && b.bottom > r.top);
  let b = box(x, y), hit = hits(b);
  for (let i = 0; hit && i < 6; i++) {
    const cands = [[hit.right + 8 + w / 2, y], [hit.left - 8 - w / 2, y], [x, hit.bottom + 8 + h], [x, hit.top - 8]];
    const ok = cands.find(([cx, cy]) => { const c = box(cx, cy); return c.left >= 4 && c.right <= vw - 4 && c.top >= 4 && c.bottom <= vh - 4 && !hits(c); });
    const pick = ok || cands.find(([cx, cy]) => { const c = box(cx, cy); return c.left >= 4 && c.right <= vw - 4 && c.top >= 4 && c.bottom <= vh - 4; });
    if (!pick) break;
    [x, y] = pick;
    b = box(x, y);
    hit = hits(b);
  }
  el.style.visibility = hit ? 'hidden' : '';
  el.style.left = Math.round(x) + 'px';
  el.style.top = Math.round(y) + 'px';
  el.classList.toggle('detached', Math.abs(x - parseFloat(el.dataset.ax || x)) > 1);
}

// ---------- minimap ----------
const mini = $('#mini'),
  mctx = mini.getContext('2d');
function drawMini() {
  mctx.imageSmoothingEnabled = true;
  mctx.drawImage(R.ground, 0, 0, W * T, H * T, 0, 0, mini.width, mini.height);
  const sx = mini.width / (W * T),
    sy = mini.height / (H * T);
  mctx.imageSmoothingEnabled = false;
  for (const o of map.objs)
    if (o.sw >= 32) {
      mctx.fillStyle = o.sheet === 'village' && o.sw > 32 && o.sy < 96 ? '#8a6a4a' : '#3f6b2a';
      mctx.fillRect((o.x + o.sw * 0.2) * sx, (o.y + o.sh * 0.2) * sy, o.sw * 0.6 * sx, o.sh * 0.6 * sy);
    }
  mctx.fillStyle = '#b5774a';
  mctx.fillRect(6 * T * sx, 13 * T * sy, 3 * T * sx, 3 * T * sy);
  for (const v of actors.values()) {
    mctx.fillStyle = '#000';
    mctx.fillRect((v.px + 8) * sx - 3, (v.py + 8) * sy - 3, 6, 6);
    mctx.fillStyle = v.name === 'Bosse' ? '#ffd34d' : v.name === 'Grim' ? '#ff6a4d' : '#f7ead0';
    mctx.fillRect((v.px + 8) * sx - 2, (v.py + 8) * sy - 2, 4, 4);
  }
  const tl = R.worldOf(0, 0),
    br = R.worldOf(innerWidth, innerHeight);
  mctx.strokeStyle = '#fff3cf';
  mctx.lineWidth = 1.5;
  mctx.strokeRect(tl.x * sx + 0.5, tl.y * sy + 0.5, (br.x - tl.x) * sx, (br.y - tl.y) * sy);
}
mini.onclick = (e) => {
  const r = mini.getBoundingClientRect();
  follow = false;
  camTarget = { x: ((e.clientX - r.left) / r.width) * W * T, y: ((e.clientY - r.top) / r.height) * H * T };
};
for (const b of document.querySelectorAll('#jump button'))
  b.onclick = () => {
    const [x, y] = REGIONS[b.dataset.r];
    if (b.dataset.r === 'cabin') follow = true;
    else {
      follow = false;
      camTarget = { x: x * T + 8, y: y * T + 8 };
    }
  };
$('#face').onclick = () => {
  follow = true;
  selected = 'Bosse';
};

// ---------- clock icon ----------
const skyc = $('#sky').getContext('2d');
function drawSky(S) {
  const n = S.darkness > 0.5;
  skyc.clearRect(0, 0, 12, 12);
  skyc.fillStyle = n ? '#dfe8ff' : '#ffd34d';
  if (n) {
    skyc.fillRect(3, 2, 5, 8);
    skyc.fillRect(2, 3, 1, 6);
    skyc.fillStyle = '#120c09';
    skyc.fillRect(6, 2, 3, 6);
  } else {
    skyc.fillRect(3, 3, 6, 6);
    skyc.fillRect(5, 0, 2, 2);
    skyc.fillRect(5, 10, 2, 2);
    skyc.fillRect(0, 5, 2, 2);
    skyc.fillRect(10, 5, 2, 2);
  }
  $('#clockText').textContent = world
    ? clock(Math.floor(S.minute / 10) + Math.floor(world.tick / 144) * 144)
    : '';
}

// ---------- pointer: hover, select, drag to pan ----------
const view = $('#view');
let drag = null;
function pick(cx, cy) {
  const w = R.worldOf(cx, cy);
  let best = null,
    bd = 14;
  for (const v of actors.values()) {
    const d = Math.hypot(w.x - (v.px + 8), w.y - (v.py + 7));
    if (d < bd) {
      bd = d;
      best = v.name;
    }
  }
  return best;
}
view.addEventListener('pointermove', (e) => {
  if (drag) {
    const dx = ((e.clientX - drag.x) * R.dpr) / R.Z,
      dy = ((e.clientY - drag.y) * R.dpr) / R.Z;
    if (Math.abs(e.clientX - drag.sx) + Math.abs(e.clientY - drag.sy) > 6) {
      drag.moved = true;
      lastDrag = Date.now();
      if (cameraVisit) finishVisit(false);
      follow = false;
      view.classList.add('drag');
    }
    if (drag.moved) {
      camTarget = { x: camTarget.x - dx, y: camTarget.y - dy };
      R.cam.x -= dx;
      R.cam.y -= dy;
    }
    drag.x = e.clientX;
    drag.y = e.clientY;
  }
  hover = pick(e.clientX, e.clientY);
  view.style.cursor = hover ? 'pointer' : '';
});
view.addEventListener('pointerdown', (e) => {
  drag = { x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY, moved: false };
  view.setPointerCapture(e.pointerId);
});
view.addEventListener('pointerup', (e) => {
  if (drag && !drag.moved) {
    const p = pick(e.clientX, e.clientY);
    selected = p;
    if (p === 'Bosse') {
      follow = true;
      if (bubble) bubble.at = Date.now();
    }
  }
  drag = null;
  view.classList.remove('drag');
});
addEventListener('keydown', (e) => {
  if (e.target.tagName === 'INPUT') return;
  if (e.key === 'f' || e.key === ' ') {
    follow = true;
    e.preventDefault();
  }
  if (e.key === '+' || e.key === '=') R.Z = Math.min(6 * R.dpr, R.Z + R.dpr);
  if (e.key === '-') R.Z = Math.max(R.dpr, R.Z - R.dpr);
  R.light.width = Math.ceil(R.c.width / R.Z) + 2;
  R.light.height = Math.ceil(R.c.height / R.Z) + 2;
});
view.addEventListener(
  'wheel',
  (e) => {
    e.preventDefault();
    R.Z = Math.max(R.dpr, Math.min(6 * R.dpr, R.Z + (e.deltaY < 0 ? R.dpr : -R.dpr)));
    R.light.width = Math.ceil(R.c.width / R.Z) + 2;
    R.light.height = Math.ceil(R.c.height / R.Z) + 2;
  },
  { passive: false },
);

// ---------- HUD ----------
const ICON = { wood: 'Log', stone: 'Rock', food: 'Meat', fish: 'Fish', scrap: 'BarIron' };
function hud() {
  const w = world,
    b = w.actors[0],
    c = w.cabin || {},
    st = c.storage || {},
    cap = c.chest ? 30 : 20;
  const us = w.usage || { left: 0, max: 24 };
  $('#usageBar').style.width = Math.round((100 * us.left) / us.max) + '%';
  $('#usageNum').textContent = `${us.left}/${us.max}`;
  $('#usageMeter').classList.toggle('low', us.left <= 3);
  $('#temper').textContent = w.temperament?.text || 'Stubborn survivor';
  const hp = Math.max(0, Math.min(100, b.hp ?? 100));
  let hearts = '';
  for (let i = 0; i < 5; i++) {
    const q = Math.max(0, Math.min(4, Math.round((hp - i * 20) / 5)));
    hearts += `<i style="background-position:${q * 25}% 0"></i>`;
  }
  $('#hearts').innerHTML = hearts;
  $('#hearts').title = `Health ${Math.round(hp)}`;
  const food = 100 - Math.max(0, Math.min(100, b.hunger || 0)),
    en = Math.max(0, Math.min(100, b.energy || 0));
  $('#foodBar').style.width = food + '%';
  $('#foodBar').parentElement.classList.toggle('low', food < 25);
  $('#foodBar').parentElement.parentElement.title = `Fullness ${Math.round(food)}%`;
  $('#energyBar').style.width = en + '%';
  $('#energyBar').parentElement.parentElement.title = `Energy ${Math.round(en)}%`;
  $('#doing').textContent = 'Bosse ' + verb(b.action);
  $('#slots').innerHTML = Object.keys(ICON)
    .map(
      (k) =>
        `<div class="slot" title="${k}: ${st[k] || 0}/${cap} in cabin, ${b.inventory?.[k] || 0} carried"><img src="${A}icons/${ICON[k]}.png" alt="${k}"><b>${st[k] || 0}</b>${b.inventory?.[k] ? `<span class="carry">+${b.inventory[k]}</span>` : ''}</div>`,
    )
    .join('');
  const walls = Math.max(0, Math.min(5, c.walls || 0));
  $('#upgrades').innerHTML =
    `<span class="on" title="Wall level ${walls}"><span class="pips ${c.strongWalls ? 'stone' : ''}">${[0, 1, 2, 3, 4].map((i) => `<i class="${i < walls ? 'on' : ''}"></i>`).join('')}</span></span>${c.lock ? '<span class="on" title="Lock">🔒</span>' : ''}${c.chest ? '<span class="on" title="Chest">📦</span>' : ''}${b.axe ? '<span class="on" title="Axe">🪓</span>' : ''}`;
  // Goal + open thread (fields from the newer API; hidden when absent)
  const q = $('#quest');
  let h = '';
  const GS = { waiting: '', joined: ' · joined', missed: ' · missed' };
  const bars = (g, rows) =>
    rows
      .filter((r) => r[3])
      .map(
        ([i, n, have, need]) =>
          `<div class="row"><img src="${A}icons/${i}.png" alt="${n}"><span class="track" style="flex:1"><i style="width:${Math.min(100, ((have || 0) / need) * 100)}%"></i></span>${Math.min(have || 0, need)}/${need}</div>`,
      )
      .join('');
  if (w.goal) {
    const g = w.goal,
      left = g.arrivesTick != null ? Math.max(0, g.arrivesTick - w.tick) : null;
    const resolved = g.status && g.status !== 'waiting';
    if (!resolved)
      h +=
        `<h3 title="${esc(g.name || 'Goal')}"><img class="ic" src="${A}icons/Hourglass.png" alt="arrives in">${left != null ? (left >= 144 ? Math.floor(left / 144) + 'd ' + Math.floor((left % 144) / 6) + 'h' : Math.floor(left / 6) + 'h') : ''}</h3>` +
        bars(g, [
          ['Meat', 'food', g.foodHave, g.foodNeeded],
          ['BarIron', 'goods', g.goodsHave, g.goodsNeeded],
        ]);
    else
      h += `<h3 title="${esc(g.reward || '')}">${g.outcome === 'full' ? '✔' : g.outcome === 'partial' ? '½' : '✖'} ${esc(g.name || 'Caravan')}</h3>`;
    const nx = g.next || w.nextGoal;
    if (nx) {
      const dl = nx.deadlineTick != null ? Math.max(0, nx.deadlineTick - w.tick) : null;
      h +=
        `<h3 title="${esc((nx.name || 'Winter is coming') + '. ' + (nx.hint || ''))}"><img class="ic" src="${A}icons/Moon.png" alt="winter">${dl != null ? Math.floor(dl / 144) + 'd' : ''}</h3>` +
        bars(nx, [
          ['Meat', 'food', nx.have?.food, nx.needs?.food],
          ['Log', 'wood', nx.have?.firewood, nx.needs?.firewood],
          ['Rock', 'wall', nx.have?.wallLevel, nx.needs?.wallLevel],
        ]);
    }
  }
  const hPrev = h;
  h = '';
  if (w.season?.over) {
    const se = w.season;
    h += se.outcome === 'died'
      ? `<div class="season died"><h3>Bosse has died</h3><div title="${esc(se.eulogy?.text || '')}">${esc(brief(se.eulogy?.text || '', 14))}</div><button class="btn" data-newseason>Start a new season</button></div>`
      : `<div class="season won"><h3>You survived the winter</h3><div>Score <strong>${se.score}</strong></div><button class="btn" data-newseason>Start a new season</button></div>`;
  } else if (w.winter) {
    const n = Math.min(w.winter.total || 5, Math.floor((w.tick - w.winter.startTick) / 144) + 1);
    const st = w.cabin?.storage || {}, b0 = w.actors[0].inventory;
    const nd = { wood: 10 + 4 * n, food: 3 + n, wall: Math.min(5, 1 + n) };
    const have = { wood: (st.wood || 0) + b0.wood, food: (st.food || 0) + (st.fish || 0) + b0.food + b0.fish };
    const cell = (icon, h2, need) => `<span class="${h2 >= need ? 'ok' : 'lack'}"><img src="${A}icons/${icon}.png" alt="">${h2}/${need}</span>`;
    h += `<div class="season" title="Tonight the cold burns ${nd.wood} wood and ${nd.food} food and needs wall level ${nd.wall}."><h3><img class="ic" src="${A}icons/Moon.png" alt="night">${n}/${w.winter.total || 5}</h3><div class="needs">${cell('Log', have.wood, nd.wood)}${cell('Meat', have.food, nd.food)}${cell('Rock', w.cabin?.walls || 0, nd.wall)}</div></div>`;
  }
  h += hPrev;
  if (w.thread) h += threadCard(w.thread, w.tick);
  const banner = $('#dilemmaBanner');
  const bannerHtml = w.thread?.kind === 'dilemma' && !w.season?.over ? threadCard(w.thread, w.tick) : '';
  banner.hidden = !bannerHtml;
  document.body.classList.toggle('threadOpen', !!bannerHtml);
  if (banner._h !== bannerHtml) { banner.innerHTML = bannerHtml; banner._h = bannerHtml; wireThread(banner); }
  q.hidden = !h;
  if (q._h !== h) {
    q.innerHTML = h;
    q._h = h;
    wireThread(q);
    q.querySelector('[data-newseason]')?.addEventListener('click', async () => { await fetch('/api/newseason', { method: 'POST' }); location.reload(); });
  }
  // World lines into the chat log (notable only)
  const seen = new Set(chat.filter((m) => m.k === 'world').map((m) => m.id));
  for (const e of (w.events || []).slice(-40)) {
    if (e.routine || !(e.kind === 'raid' || e.kind === 'consequence' || e.kind === 'goal')) continue;
    const id = e.tick + e.who + e.what;
    if (seen.has(id)) continue;
    chat.push({
      k: 'world',
      id,
      text: e.text || e.sv || `${e.who} ${e.what}`,
      tone:
        e.kind === 'raid' || /stole|cheat/i.test(e.what)
          ? 'bad'
          : /ally|joined|reached|brought|favor/i.test(e.what)
            ? 'good'
            : '',
    });
  }
  const cues = juice.watch(w, actors);
  for (const c of cues) audio.play(c, { cam: R.cam });
  juice.markThread(w);
  renderChat();
}
const esc = (s) =>
  String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
let logOpen = false;
function renderChat() {
  // First minute: Bosse introduces himself in the chat, no tutorial wall.
  const introKey = world?.fn?.id;
  if (world?.intro?.length && introKey && localStorage.getItem('artIntro') !== introKey) {
    localStorage.setItem('artIntro', introKey);
    chat.length = 0;
    world.intro.forEach((t) => chat.push({ k: 'bosse', text: t }));
    bubble = { text: world.intro[1], at: Date.now() };
  }
  if (!chat.length)
    chat.push({
      k: 'world',
      text: 'Tell me what to do.',
    });
  while (chat.length > 60) chat.shift();
  localStorage.setItem('artChat', JSON.stringify(chat));
  const shown = logOpen ? chat.slice(-30) : chat.slice(-2);
  $('#chat').classList.toggle('collapsed', !logOpen);
  const html = shown
    .map((m) => `<p class="${m.k} ${m.tone || ''}" title="${esc(m.text)}">${esc(m.k === 'you' ? m.text : brief(m.text, logOpen ? 40 : 10))}</p>`)
    .join('');
  const log = $('#log');
  if (log._h !== html) {
    log.innerHTML = html;
    log._h = html;
    log.scrollTop = log.scrollHeight;
  }
}

async function send(text) {
  text = text.trim();
  if (!text) return;
  chat.push({ k: 'you', text });
  renderChat();
  $('#words').value = '';
  audio.play('send');
  juice.bounceChat();
  const thinking = { text: '...', at: Date.now() };
  bubble = thinking;
  try {
    const r = await (
      await fetch('/api/order', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ text }),
      })
    ).json();
    const reply = r.reply || r.message || r.error || 'All right.';
    chat.push({ k: 'bosse', text: reply });
    bubble = { text: reply, at: Date.now() };
    localStorage.setItem('artBubble', JSON.stringify(bubble));
    renderChat();
    follow = true;
    refresh();
  } catch {
    chat.push({ k: 'world', tone: 'bad', text: 'Could not reach the world.' });
    renderChat();
  }
}
$('#say').onsubmit = (e) => {
  e.preventDefault();
  send($('#words').value);
};

async function showReport(force) {
  try {
    const r = await (await fetch('/api/report')).json();
    if (!r.count && !force) return;
    const KI = {
      raid: 'raid',
      theft: 'theft',
      good: 'good',
      thread: 'thread',
      caravan: 'caravan',
      quiet: 'quiet',
    };
    const bec = (b) => (b ? `<small>${esc(typeof b === 'string' ? b : b.what || '')}</small>` : '');
    const dr = r.dramatic
      ? `<div class="drama ${esc(r.dramatic.outcome || '')}"><h3>${esc(r.dramatic.title || 'Caravan')}</h3><p>${esc(r.dramatic.text || '')}</p>${r.dramatic.reward ? `<small class="reward">Reward: ${esc(r.dramatic.reward)}</small>` : ''}${bec(r.dramatic.because)}</div>`
      : '';
    const lines =
      dr +
      (r.lines?.length
        ? r.lines
            .filter((l) => !(r.dramatic && l.text === r.dramatic.text))
            .map((l, i) => `<p class="k-${KI[l.kind] || 'quiet'}" title="${esc(typeof l.because === 'string' ? l.because : l.because?.what || '')}">${l.time ? `<b class="t">${esc(l.time)}</b> ` : ''}${esc(l.text)}${validWhere(l.where) ? `<button class="btn" data-line="${i}">▶ Show</button>` : ''}</p>`)
            .join('')
        : String(r.report || 'Not much happened.')
            .split(/\n+/)
            .filter(Boolean)
            .map((s) => `<p>${esc(s)}</p>`)
            .join(''));
    const th = r.thread
      ? `<div class="thread"><b>${esc(r.thread.title || 'Bosse asks')}</b> <span class="cd"><img src="${A}icons/Hourglass.png" alt="">${esc(String(r.thread.expiresClock || '').replace(/^.*?(\d\d:\d\d)$/, '$1'))}</span><div title="${esc(r.thread.text)}">${esc(r.thread.short || brief(r.thread.text, 12))}</div></div>`
      : '';
    const displayLines = (r.lines || []).filter((l) => !(r.dramatic && l.text === r.dramatic.text));
    const moments = (r.moments?.filter((m) => validWhere(m.where)).length ? r.moments : displayLines.filter((l) => validWhere(l.where)).slice(0, 3)).filter((m) => validWhere(m.where));
    $('#reportBody').innerHTML = lines + th + (moments.length ? '<button class="btn" id="playMoments">▶ Play moments</button>' : '');
    $('#reportBody').querySelectorAll('[data-line]').forEach((btn) => btn.onclick = () => playReplay([displayLines[Number(btn.dataset.line)]]));
    const play = $('#playMoments');
    if (play) play.onclick = () => playReplay(moments);
    juice.markThread({ thread: r.thread, tick: world?.tick });
    if (!$('#away').open) {
      audio.play('paper');
      $('#away').showModal();
    }
  } catch {}
}
$('#reportBtn').onclick = () => showReport(true);

await refresh();
initSkills(() => refresh());
initBuild({ view: $('#view'), R, getWorld: () => world, onChange: () => refresh() });
setInterval(refresh, 2000);
if (params.get('demo') === 'away') showReport(true);
else if (!params.get('demo')) showReport(false);
if (params.get('demo') === 'juice' || params.get('demo') === 'audio') setTimeout(() => juice.showcase(R, actors), 400);
requestAnimationFrame(loop);
window.__art = { R, actors, fps: () => fpsAvg, setFollow: (v) => (follow = v), audio, juice, showcase: () => juice.showcase(R, actors) };

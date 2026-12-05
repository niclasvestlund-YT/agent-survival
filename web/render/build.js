// Online building UI: pick a tool, hover for a green/red ghost with the reason, click to place (instant feedback).
import { T } from './map.js';
const $ = (s) => document.querySelector(s);
const NAMES = { wall: 'Wall', trap: 'Trap', field: 'Field', remove: 'Remove' };
const COST = { wall: '2 wood', trap: '2 wood + 1 stone', field: '2 wood', remove: 'free' };
const state = { tool: null, ghost: null };
let busy = false;
let lastKey = '';

async function api(body) {
  try {
    const r = await fetch('/api/build', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
    return await r.json();
  } catch {
    return { ok: false, reason: 'Server unavailable' };
  }
}
function hint(msg, bad) {
  const el = $('#buildHint');
  el.textContent = msg;
  el.className = bad ? 'bad' : 'good';
}
export function initBuild({ view, R, getWorld, onChange }) {
  const bar = $('#buildBar');
  bar.addEventListener('click', (e) => {
    const b = e.target.closest('button[data-tool]');
    if (!b) return;
    state.tool = state.tool === b.dataset.tool ? null : b.dataset.tool;
    state.ghost = null;
    lastKey = '';
    bar.querySelectorAll('button[data-tool]').forEach((x) => x.classList.toggle('on', x.dataset.tool === state.tool));
    view.style.cursor = state.tool ? 'crosshair' : '';
    document.body.classList.toggle('building', !!state.tool); // clear the banners so the map is clickable
    hint(state.tool ? `${NAMES[state.tool]}: click a tile near the cabin (${COST[state.tool]}). Esc to stop.` : '', false);
  });
  addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && state.tool) bar.querySelector(`button[data-tool="${state.tool}"]`)?.click();
  });
  const tileAt = (e) => {
    const w = R.worldOf(e.clientX, e.clientY);
    return { x: Math.floor(w.x / T), y: Math.floor(w.y / T) };
  };
  view.addEventListener('pointermove', async (e) => {
    if (!state.tool || busy) return;
    const t = tileAt(e);
    const key = state.tool + t.x + ',' + t.y;
    if (key === lastKey) return;
    lastKey = key;
    const r = await api({ type: state.tool, x: t.x, y: t.y, dry: true });
    if (lastKey !== key) return;
    state.ghost = { ...t, ok: r.ok || (state.tool === 'remove' && false), reason: r.reason };
    if (state.tool === 'remove') state.ghost.ok = !!r.ok;
    hint(r.ok ? `${NAMES[state.tool]} here (${COST[state.tool]})` : r.reason || 'Cannot build here', !r.ok);
  });
  let down = null;
  view.addEventListener('pointerdown', (e) => (down = { x: e.clientX, y: e.clientY }));
  view.addEventListener('pointerup', async (e) => {
    if (!state.tool || !down || busy) return;
    if (Math.abs(e.clientX - down.x) + Math.abs(e.clientY - down.y) > 6) return;
    busy = true;
    const t = tileAt(e);
    const r = await api({ type: state.tool, x: t.x, y: t.y });
    busy = false;
    lastKey = '';
    if (r.ok) {
      const w = getWorld();
      if (w && r.build) w.build = r.build; // instant: draw it now, the next poll confirms
      if (w && r.usage) w.usage = r.usage;
      hint(r.message || (r.removed ? `Removed ${r.removed}.` : 'Done.'), false);
      state.ghost = null;
    } else hint(r.reason || 'Cannot build here', true);
    onChange?.();
  });
}
const px = (ctx, Z, cx, cy, x, y, w, h, c) => {
  ctx.fillStyle = c;
  ctx.fillRect(Math.round(x * Z - cx), Math.round(y * Z - cy), Math.round(w * Z), Math.round(h * Z));
};
export function buildObjects(world) {
  const b = world?.build;
  const out = [];
  if (!b) return out;
  for (const s of b.walls || [])
    out.push({
      sortY: (s.y + 1) * T,
      draw: (D, ctx, Z, cx, cy) => {
        const x = s.x * T, y = s.y * T;
        px(ctx, Z, cx, cy, x + 1, y + 3, 14, 12, '#3b2a1a');
        px(ctx, Z, cx, cy, x + 2, y + 4, 12, 4, '#a9733a');
        px(ctx, Z, cx, cy, x + 2, y + 9, 12, 4, '#8a5a2b');
        px(ctx, Z, cx, cy, x + 2, y + 8, 12, 1, '#3b2a1a');
      },
    });
  for (const s of b.fields || [])
    out.push({
      sortY: s.y * T + 1,
      draw: (D, ctx, Z, cx, cy) => {
        const x = s.x * T, y = s.y * T;
        const ready = world.tick >= s.readyTick;
        px(ctx, Z, cx, cy, x, y, 16, 16, '#6b4a2b');
        for (const r of [3, 8, 13]) px(ctx, Z, cx, cy, x + 1, y + r, 14, 1, '#4a321c');
        for (const [ox, oy] of [[3, 4], [8, 4], [12, 4], [3, 9], [8, 9], [12, 9]])
          px(ctx, Z, cx, cy, x + ox, y + oy + (ready ? 0 : 2), 2, ready ? 4 : 2, ready ? '#7fd68a' : '#4f8f3a');
      },
    });
  for (const s of b.traps || [])
    out.push({
      sortY: s.y * T + 2,
      draw: (D, ctx, Z, cx, cy) => {
        const x = s.x * T, y = s.y * T;
        px(ctx, Z, cx, cy, x + 2, y + 5, 12, 8, s.spent ? '#3a2f26' : '#1b1410');
        if (!s.spent) for (const ox of [4, 7, 10]) px(ctx, Z, cx, cy, x + ox, y + 6, 1, 4, '#c9c1b2');
      },
    });
  const g = state.ghost;
  if (state.tool && g)
    out.push({
      sortY: 99999,
      draw: (D, ctx, Z, cx, cy) => {
        px(ctx, Z, cx, cy, g.x * T, g.y * T, 16, 16, g.ok ? 'rgba(90,220,120,.45)' : 'rgba(230,80,60,.45)');
        ctx.strokeStyle = g.ok ? '#7fd68a' : '#f08a6a';
        ctx.lineWidth = Math.max(1, Z / 2);
        ctx.strokeRect(g.x * T * Z - cx, g.y * T * Z - cy, 16 * Z, 16 * Z);
      },
    });
  return out;
}

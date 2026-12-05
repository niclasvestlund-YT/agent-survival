// Bug Night renderer + input. All rules live in sim.js.
import * as S from './sim.js';
import { blobPiece } from '/render/map.js';
const { W, H } = S;
const T = 16;
const A = '/render/assets/';
const $ = (id) => document.getElementById(id);
const cv = $('c'), ctx = cv.getContext('2d');
const params = new URLSearchParams(location.search);
const IMG = {};
const SHEETS = { floor: 'tiles/TilesetFloor.png', water: 'tiles/TilesetWater.png', nature: 'tiles/TilesetNature.png', fire: 'fx/Fire.png', Hunter: 'chars/Hunter.png', Noble: 'chars/Noble.png', Cavegirl2: 'chars/Cavegirl2.png', Villager2: 'chars/Villager2.png', Monk: 'chars/Monk.png', Villager: 'chars/Villager.png', shadow: 'chars/Shadow.png' };
const CAST = { Bosse: 'Hunter', Mira: 'Cavegirl2', Sten: 'Monk', Viktor: 'Noble', Nora: 'Villager', Jonas: 'Villager2', Elin: 'Cavegirl2', Otto: 'Monk' };
const FACE = { Hunter: 'Hunter_face', Noble: 'Noble_face', Cavegirl2: 'Cavegirl2_face', Villager2: 'Villager2_face', Monk: 'Monk_face', Villager: 'Villager_face' };
await Promise.all(Object.entries(SHEETS).map(([k, p]) => new Promise((r) => { const i = new Image(); i.onload = () => { IMG[k] = i; r(); }; i.onerror = r; i.src = A + p; })));

// ---------- audio (ogg files from the main game + tiny synth blips) ----------
const AC = new (window.AudioContext || window.webkitAudioContext)();
let muted = localStorage.getItem('bnMute') === '1';
const files = {};
for (const n of ['raid', 'horn', 'success', 'fail', 'axe', 'pickaxe', 'ui-click', 'campfire']) { const a = new Audio(A + 'audio/' + n + '.ogg'); a.preload = 'auto'; files[n] = a; }
function playFile(n, vol = 0.5) { if (muted) return; const a = files[n]?.cloneNode(); if (!a) return; a.volume = vol; a.play().catch(() => {}); }
let lastBlip = {};
function blip(freq, dur = 0.07, type = 'square', vol = 0.05, slide = 0, key = '') {
  if (muted || AC.state !== 'running') return;
  const now = AC.currentTime;
  if (key && now - (lastBlip[key] || 0) < 0.04) return;
  lastBlip[key] = now;
  const o = AC.createOscillator(), g = AC.createGain();
  o.type = type; o.frequency.setValueAtTime(freq, now);
  if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), now + dur);
  g.gain.setValueAtTime(vol, now); g.gain.exponentialRampToValueAtTime(0.0001, now + dur);
  o.connect(g).connect(AC.destination); o.start(now); o.stop(now + dur);
}
const unlock = () => { if (AC.state !== 'running') AC.resume(); };
addEventListener('pointerdown', unlock); addEventListener('keydown', unlock);

// ---------- state ----------
let g, mode = 'select', hover = { x: 0, y: 0, tx: 0, ty: 0 }, shake = 0, floaters = [], parts = [], tracers = [], rings = [], flash = 0, best = Number(localStorage.getItem('bnBest') || 0), toastT = 0, lastNight = 0, nextBlock = 0;
const seed = Number(params.get('seed')) || Math.floor(Math.random() * 1e6);
function restart() { g = S.createGame(seed === 0 ? 1 : Number(params.get('seed')) || Math.floor(Math.random() * 1e6)); window.BN.g = g; mode = 'select'; floaters = []; parts = []; tracers = []; rings = []; $('over').style.display = 'none'; bake(); buildHud(); }
window.BN = { S, get g() { return g; }, set g(v) { g = v; }, restart, setMode: (m) => (mode = m) };

// ---------- ground ----------
let ground, lay = { z: 2, ox: 0, oy: 0 };
function bake() {
  ground = document.createElement('canvas'); ground.width = W * T; ground.height = H * T;
  const c = ground.getContext('2d'); c.imageSmoothingEnabled = false;
  const tile = (img, col, row, x, y) => c.drawImage(IMG[img], col * T, row * T, T, T, x * T, y * T, T, T);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) tile('floor', 0, 12, x, y);
  const water = Array.from({ length: H }, (_, y) => Array.from({ length: W }, (_, x) => g.solid[y * W + x] === 2));
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (water[y][x]) { const p = blobPiece(water, x, y, false); tile('water', p ? p[0] : 1, 6 + (p ? p[1] : 1), x, y); }
  // dirt plaza under the camp
  for (let y = 9; y <= 14; y++) for (let x = 17; x <= 22; x++) if (Math.hypot(x - 19.5, y - 11.5) < 3.3) tile('floor', 1, 8, x, y);
}
function resize() {
  const dpr = Math.min(2, devicePixelRatio || 1);
  cv.width = Math.round(innerWidth * dpr); cv.height = Math.round(innerHeight * dpr);
  const z = Math.min(cv.width / (W * T), cv.height / (H * T));
  const zi = z >= 2 ? Math.floor(z) : z;
  lay = { z: zi, ox: Math.round((cv.width - W * T * zi) / 2), oy: Math.round((cv.height - H * T * zi) / 2), dpr };
}
addEventListener('resize', resize); resize();
const px = (x) => lay.ox + x * T * lay.z, py = (y) => lay.oy + y * T * lay.z;
const tileAt = (e) => { const r = cv.getBoundingClientRect(), mx = ((e.clientX - r.left) / r.width) * cv.width, my = ((e.clientY - r.top) / r.height) * cv.height; const wx = (mx - lay.ox) / (T * lay.z), wy = (my - lay.oy) / (T * lay.z); return { x: wx, y: wy, tx: Math.floor(wx), ty: Math.floor(wy) }; };

// ---------- HUD ----------
const BUILD = [['wall', 'Wall', S.COST.wall, '1'], ['turret', 'Turret', S.COST.turret, '2'], ['upgrade', 'Upgrade', '', '3']];
function buildHud() {
  $('build').innerHTML = BUILD.map(([k, n, c, h]) => `<button class="b" data-m="${k}" title="${n} [${h}]">${n}<small>${c !== '' ? '◆' + c + ' ' : ''}[${h}]</small></button>`).join('') + `<button class="b" id="startBtn">Night<small>[Space]</small></button>`;
  $('build').querySelectorAll('[data-m]').forEach((b) => (b.onclick = () => setMode(mode === b.dataset.m ? 'select' : b.dataset.m)));
  $('startBtn').onclick = () => { if (S.startNight(g)) playFile('horn', 0.5); };
  $('abil').innerHTML = `<div id="xp"></div><div class="a" id="aq" title="Rally: bugs nearby chase Bosse [Q]">⚑<small>Q</small><div class="cd"></div></div><div class="a" id="aw" title="Quick repair [W]">✚<small>W</small><div class="cd"></div></div>`;
  $('aq').onclick = () => doAbility('q'); $('aw').onclick = () => doAbility('w');
  $('crew').innerHTML = '';
  crewKey = '';
}
let crewKey = '';
function hudCrew() {
  const k = g.units.map((u) => u.id + u.alive).join(',') + g.selected;
  if (k !== crewKey) {
    crewKey = k;
    $('crew').innerHTML = g.units.map((u, i) => { const c = CAST[u.name] || 'Villager'; return `<div class="u ${u.id === g.selected ? 'sel' : ''} ${u.alive ? '' : 'dead'}" data-id="${u.id}"><img src="${A}chars/${FACE[c] || c + '_face'}.png" alt=""><div class="n">${u.name}</div><div class="tr">${u.trait}</div><div class="hp"><b></b></div></div>`; }).join('');
    $('crew').querySelectorAll('.u').forEach((el) => (el.onclick = () => { S.select(g, Number(el.dataset.id)); blip(500, 0.05, 'square', 0.04); }));
  }
  const els = $('crew').children;
  g.units.forEach((u, i) => { const b = els[i]?.querySelector('.hp b'); if (b) b.style.width = Math.max(0, (u.hp / u.max) * 100) + '%'; });
}
function setMode(m) { mode = m; document.querySelectorAll('#build [data-m]').forEach((b) => b.classList.toggle('on', b.dataset.m === m)); blip(420, 0.05, 'square', 0.04); }
function doAbility(k) { if (S.ability(g, k)) { blip(k === 'q' ? 220 : 520, 0.2, 'sawtooth', 0.06, k === 'q' ? 300 : 200); } }
function toast(t) { const el = $('toast'); el.textContent = t; el.style.opacity = 1; toastT = 1.6; }
let evKey = '';
function hudUpdate() {
  $('chipN').textContent = Math.floor(g.chips);
  $('chipHint').textContent = g.phase === 'day' ? 'usage chips' : '';
  const w = g.wave, arrow = { N: '▲', S: '▼', W: '◀', E: '▶' };
  if (g.phase === 'day') {
    const left = Math.max(0, S.DAY_SECONDS + (g.night === 1 ? 20 : 0) - g.phaseT);
    $('wave').innerHTML = `<div class="t">DAY · NIGHT ${w.n} IN ${Math.ceil(left)}s</div><div class="row"><span>${w.sides.map((s) => arrow[s]).join(' ')}</span><span>🐛${w.grunt}</span>${w.fast ? `<span>⚡${w.fast}</span>` : ''}${w.tank ? `<span>🛡${w.tank}</span>` : ''}</div><button class="go" id="goBtn">Start night [Space]</button>`;
    $('goBtn').onclick = () => { if (S.startNight(g)) playFile('horn', 0.5); };
  } else {
    const left = g.bugs.filter((b) => !b.dormant).length + g.spawnQueue.length;
    $('wave').innerHTML = `<div class="t">NIGHT ${w.n} · ${left} bugs left</div><div class="row"><span>${w.sides.map((s) => arrow[s]).join(' ')}</span><span>Core ${Math.ceil(g.core.hp)}</span></div>`;
  }
  $('score').innerHTML = `Nights ${g.nightsSurvived}<br><small>best ${best}</small>`;
  const h = S.hero(g);
  const q = $('aq'), wq = $('aw');
  if (q) { q.querySelector('.cd').style.height = Math.min(100, (g.abil.q / 14) * 100) + '%'; wq.querySelector('.cd').style.height = Math.min(100, (g.abil.w / 11) * 100) + '%'; }
  const xp = $('xp');
  if (xp && h) { const need = [0, 6, 16, 30, 50, 80][h.level] ?? 80, prev = [0, 0, 6, 16, 30, 50][h.level] ?? 0; xp.innerHTML = `Bosse Lv ${h.level}<div class="bar"><b style="width:${Math.min(100, ((h.xp - prev) / (need - prev)) * 100)}%"></b></div>`; }
  document.querySelectorAll('#build [data-m]').forEach((b) => { const c = b.dataset.m === 'wall' ? S.COST.wall : b.dataset.m === 'turret' ? S.COST.turret : 0; b.classList.toggle('no', c > g.chips); });
  const ev = g.event, ek = ev ? ev.id + ev.who : '';
  const el = $('event');
  if (ev) {
    if (evKey !== ek) { evKey = ek; el.innerHTML = `<div class="l">${ev.line}</div><div class="o">${ev.opts.map((o, i) => `<button class="b" data-i="${i}">${o.label}<small>[${i + 4}]</small></button>`).join('')}</div><div class="ttl"></div>`; el.querySelectorAll('[data-i]').forEach((b) => (b.onclick = () => { S.choose(g, Number(b.dataset.i)); })); el.style.display = 'block'; }
    el.querySelector('.ttl').style.width = Math.max(0, (ev.ttl / 18) * 100) + '%';
  } else if (evKey) { evKey = ''; el.style.display = 'none'; }
  const hint = $('hint');
  const t = mode === 'wall' ? `Wall ◆${S.COST.wall}: click a tile. Leave a gap to make a chokepoint.` : mode === 'turret' ? `Turret ◆${S.COST.turret}: click a tile. Circle = range.` : mode === 'upgrade' ? 'Click a wall (stone ◆4) or turret (◆8 / ◆14).' : '';
  hint.textContent = t; hint.style.display = t ? 'block' : 'none';
}

// ---------- input ----------
function orderAt(e, forceOrder) {
  const p = tileAt(e);
  if (p.tx < 0 || p.ty < 0 || p.tx >= W || p.ty >= H) return;
  if (mode === 'wall' || mode === 'turret') {
    if (forceOrder) { setMode('select'); return; }
    if (S.place(g, mode, p.tx, p.ty)) { playFile('axe', 0.3); blip(300, 0.08, 'square', 0.05); } else { blip(120, 0.12, 'sawtooth', 0.05); flashMsg(p, g.chips < (mode === 'turret' ? S.COST.turret : S.COST.wall) ? 'need chips' : 'blocked'); }
    return;
  }
  if (mode === 'upgrade') {
    if (forceOrder) { setMode('select'); return; }
    const s = S.structAt(g, p.tx, p.ty);
    if (S.upgrade(g, p.tx, p.ty)) { playFile('pickaxe', 0.4); blip(660, 0.2, 'triangle', 0.06, 400); } else blip(120, 0.12, 'sawtooth', 0.05), s && flashMsg(p, S.upgradeCost(s) ? 'need chips' : 'max');
    return;
  }
  if (!forceOrder) {
    const u = g.units.find((u) => u.alive && Math.hypot(u.x - p.x, u.y - p.y) < 0.8);
    if (u) { S.select(g, u.id); blip(500, 0.05, 'square', 0.04); return; }
  }
  const bug = g.bugs.find((b) => !b.dormant && Math.hypot(b.x - p.x, b.y - p.y) < 0.9) || g.bugs.find((b) => Math.hypot(b.x - p.x, b.y - p.y) < 0.9);
  if (bug) { S.order(g, g.selected, { type: 'attack', id: bug.id }); return; }
  const s = S.structAt(g, p.tx, p.ty);
  if (s) { S.order(g, g.selected, { type: s.built ? 'repair' : 'build', x: p.tx, y: p.ty }); return; }
  if (S.isCore(p.tx, p.ty)) { S.order(g, g.selected, { type: 'repair', core: true, x: 20, y: 12 }); return; }
  if (S.order(g, g.selected, { type: 'move', x: p.tx, y: p.ty })) rings.push({ x: p.tx + 0.5, y: p.ty + 0.5, t: 0.4, c: '#fff' });
}
function flashMsg(p, text) { floaters.push({ x: p.x, y: p.y, text, c: '#ff8f78', t: 0.9, vy: -1.2 }); }
cv.addEventListener('pointerdown', (e) => { e.preventDefault(); if (g.over) return; if (e.button === 2) orderAt(e, true); else orderAt(e, false); });
cv.addEventListener('contextmenu', (e) => e.preventDefault());
cv.addEventListener('pointermove', (e) => (hover = tileAt(e)));
addEventListener('keydown', (e) => {
  const k = e.key.toLowerCase();
  if (k === 'r') return restart();
  if (g.over) return;
  if (k === '1') setMode(mode === 'wall' ? 'select' : 'wall');
  else if (k === '2') setMode(mode === 'turret' ? 'select' : 'turret');
  else if (k === '3') setMode(mode === 'upgrade' ? 'select' : 'upgrade');
  else if (k === '4' || k === '5') { if (g.event) S.choose(g, k === '4' ? 0 : 1); }
  else if (k === 'escape') setMode('select');
  else if (k === 'q') doAbility('q');
  else if (k === 'w') doAbility('w');
  else if (k === ' ') { e.preventDefault(); if (S.startNight(g)) playFile('horn', 0.5); }
  else if (k === 'tab') { e.preventDefault(); const alive = g.units.filter((u) => u.alive), i = alive.findIndex((u) => u.id === g.selected); S.select(g, alive[(i + 1) % alive.length].id); }
  else if (k === 'm') { muted = !muted; localStorage.setItem('bnMute', muted ? '1' : '0'); }
});
$('again').onclick = restart;

// ---------- effects from sim events ----------
function handleEvents() {
  for (const e of g.events) {
    switch (e.type) {
      case 'chip': floaters.push({ x: e.x, y: e.y - 0.4, text: '+' + e.v, c: '#7df3ff', t: 1, vy: -1.6 }); blip(880 + e.v * 40, 0.09, 'triangle', 0.05, 300, 'chip'); break;
      case 'hit': burst(e.x, e.y, e.big ? 7 : 4, '#c8ff6a'); blip(180 + Math.random() * 60, 0.05, 'square', 0.035, -60, 'hit'); if (e.big) shake = Math.max(shake, 0.18); break;
      case 'kill': burst(e.x, e.y, e.kind === 'tank' ? 18 : 9, '#9be84a'); shake = Math.max(shake, e.kind === 'tank' ? 0.5 : 0.1); blip(e.kind === 'tank' ? 70 : 110, 0.15, 'sawtooth', 0.06, -40, 'kill'); break;
      case 'shot': tracers.push({ x: e.x, y: e.y, tx: e.tx, ty: e.ty, t: 0.09, c: e.level === 3 ? '#ffd34d' : e.level === 2 ? '#7df3ff' : '#fff' }); blip(700 - e.level * 80, 0.04, 'square', 0.025, -300, 'shot'); break;
      case 'swing': tracers.push({ x: e.x, y: e.y, tx: e.tx, ty: e.ty, t: 0.07, c: '#ffe9a8', w: 3 }); break;
      case 'coreHit': shake = Math.max(shake, e.tank ? 0.7 : 0.3); flash = 0.25; blip(90, 0.15, 'sawtooth', 0.07, -30, 'core'); break;
      case 'wallHit': burst(e.x, e.y, 3, '#d9b36b'); shake = Math.max(shake, e.tank ? 0.35 : 0.04); blip(140, 0.05, 'square', 0.03, 0, 'wall'); break;
      case 'break': burst(e.x + 0.5, e.y + 0.5, 12, '#d9b36b'); shake = Math.max(shake, 0.3); blip(80, 0.2, 'sawtooth', 0.06, -30); break;
      case 'built': rings.push({ x: e.x + 0.5, y: e.y + 0.5, t: 0.5, c: '#ffd34d' }); blip(520, 0.12, 'triangle', 0.05, 300); break;
      case 'upgrade': rings.push({ x: e.x + 0.5, y: e.y + 0.5, t: 0.7, c: '#7df3ff', r: 1.6 }); floaters.push({ x: e.x + 0.5, y: e.y, text: e.kind === 'turret' ? 'LV ' + e.level : 'STONE', c: '#ffd34d', t: 1.1, vy: -1.4 }); break;
      case 'hurtUnit': burst(e.x, e.y, 4, '#ff6a5a'); shake = Math.max(shake, e.hero ? 0.25 : 0.1); blip(150, 0.08, 'square', 0.05, -70, 'hurt'); break;
      case 'death': burst(e.x, e.y, 16, '#ff6a5a'); toast(e.name + (e.hero ? ' is down' : ' died')); shake = 0.6; playFile('fail', 0.3); break;
      case 'levelup': rings.push({ x: e.x, y: e.y, t: 0.9, c: '#ffd34d', r: 2.4 }); floaters.push({ x: e.x, y: e.y - 1, text: 'LEVEL ' + e.level, c: '#ffd34d', t: 1.4, vy: -1.2 }); blip(520, 0.3, 'triangle', 0.07, 600); toast('Bosse Lv ' + e.level); break;
      case 'taunt': rings.push({ x: e.x, y: e.y, t: 0.6, c: '#ff8f78', r: e.r }); shake = Math.max(shake, 0.2); break;
      case 'repair': rings.push({ x: e.x, y: e.y, t: 0.6, c: '#a8e08a', r: e.r }); break;
      case 'float': floaters.push({ x: e.x, y: e.y - 0.5, text: e.text, c: e.color, t: 1.4, vy: -1 }); break;
      case 'night': toast('NIGHT ' + e.n); playFile('raid', 0.55); lastNight = e.n; break;
      case 'dawn': toast('NIGHT ' + (e.n - 1) + ' SURVIVED'); playFile('success', 0.4); if (g.nightsSurvived > best) { best = g.nightsSurvived; localStorage.setItem('bnBest', best); } break;
      case 'lose': if (g.nightsSurvived > best) { best = g.nightsSurvived; localStorage.setItem('bnBest', best); } $('overS').innerHTML = `Nights survived: <b>${g.nightsSurvived}</b> · best ${best}<br><small>${g.kills} bugs squashed</small>`; $('over').style.display = 'flex'; playFile('fail', 0.5); shake = 1; break;
    }
  }
  g.events.length = 0;
}
function burst(x, y, n, c) { for (let i = 0; i < n; i++) { const a = Math.random() * 6.28, s = 1 + Math.random() * 3; parts.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, t: 0.35 + Math.random() * 0.3, c }); } }

// ---------- drawing ----------
const SIDE_TILES = { N: [[8, 0], [20, 0], [32, 0]], S: [[8, H - 1], [20, H - 1], [32, H - 1]], W: [[0, 4], [0, 12], [0, 20]], E: [[W - 1, 4], [W - 1, 12], [W - 1, 20]] };
function sprite(name, x, y, dirx, diry, moving, t, tint) {
  const im = IMG[CAST[name] || 'Villager']; if (!im) return;
  const dir = Math.abs(dirx) > Math.abs(diry) ? (dirx < 0 ? 2 : 3) : diry < 0 ? 1 : 0;
  const fr = moving ? Math.floor(t * 8) % 4 : 0;
  const Z = lay.z;
  ctx.drawImage(IMG.shadow || im, 0, 0, 12, 7, px(x) - 6 * Z, py(y) + 5 * Z, 12 * Z, 7 * Z);
  ctx.drawImage(im, dir * 16, fr * 16, 16, 16, px(x) - 8 * Z, py(y) - 12 * Z, 16 * Z, 16 * Z);
  if (tint) { ctx.globalAlpha = tint; ctx.globalCompositeOperation = 'lighter'; ctx.drawImage(im, dir * 16, fr * 16, 16, 16, px(x) - 8 * Z, py(y) - 12 * Z, 16 * Z, 16 * Z); ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1; }
}
function drawBug(b, t) {
  const Z = lay.z, x = px(b.x), y = py(b.y), s = b.kind === 'tank' ? 2.3 : b.kind === 'fast' ? 1.1 : 1.4;
  const bob = Math.sin(t * 14 + b.wob) * 0.6 * Z;
  const body = b.kind === 'tank' ? '#5b2a6b' : b.kind === 'fast' ? '#e8b02a' : '#3f8f2f', dark = '#1b2a14';
  ctx.fillStyle = '#0006'; ctx.beginPath(); ctx.ellipse(x, y + 5 * Z * s, 6 * Z * s, 2.6 * Z * s, 0, 0, 7); ctx.fill();
  ctx.strokeStyle = dark; ctx.lineWidth = Math.max(1, Z * 0.9);
  for (let i = -1; i <= 1; i++) { const l = Math.sin(t * 16 + i + b.wob) * 2 * Z; ctx.beginPath(); ctx.moveTo(x - 3 * Z * s, y + i * 2.4 * Z * s); ctx.lineTo(x - 7 * Z * s, y + i * 3.4 * Z * s + l); ctx.moveTo(x + 3 * Z * s, y + i * 2.4 * Z * s); ctx.lineTo(x + 7 * Z * s, y + i * 3.4 * Z * s - l); ctx.stroke(); }
  ctx.fillStyle = b.hurt > 0 ? '#fff' : body;
  ctx.beginPath(); ctx.ellipse(x, y + bob, 5 * Z * s, 6.4 * Z * s, 0, 0, 7); ctx.fill();
  ctx.strokeStyle = dark; ctx.stroke();
  ctx.fillStyle = b.hurt > 0 ? '#fff' : (b.kind === 'tank' ? '#8a4aa0' : b.kind === 'fast' ? '#ffd66a' : '#6dbf4a');
  ctx.fillRect(x - 1 * Z * s, y - 5 * Z * s + bob, 2 * Z * s, 8 * Z * s);
  ctx.fillStyle = '#ff3b3b'; ctx.fillRect(x - 3 * Z * s, y - 5.5 * Z * s + bob, 1.6 * Z, 1.6 * Z); ctx.fillRect(x + 1.4 * Z * s, y - 5.5 * Z * s + bob, 1.6 * Z, 1.6 * Z);
  if (b.dormant) { ctx.fillStyle = '#fff8'; ctx.font = `${8 * Z}px Ninja`; ctx.fillText('z', x + 4 * Z, y - 6 * Z); }
  if (b.kind === 'tank' || b.hp < b.max) { ctx.fillStyle = '#000a'; ctx.fillRect(x - 7 * Z * s, y - 10 * Z * s, 14 * Z * s, 2 * Z); ctx.fillStyle = '#e0533b'; ctx.fillRect(x - 7 * Z * s, y - 10 * Z * s, 14 * Z * s * Math.max(0, b.hp / b.max), 2 * Z); }
}
function drawStruct(s, t) {
  const Z = lay.z, x = px(s.x), y = py(s.y), w = T * Z;
  const ghost = !s.built ? 0.55 : 1;
  ctx.globalAlpha = ghost;
  if (s.kind === 'wall') {
    const stone = s.mat === 'stone';
    ctx.fillStyle = s.hurt > 0 ? '#fff' : stone ? '#8d95a0' : '#a8743a';
    ctx.fillRect(x + Z, y + 2 * Z, w - 2 * Z, w - 3 * Z);
    ctx.fillStyle = stone ? '#6b737f' : '#7d5428';
    if (stone) { for (let r = 0; r < 3; r++) ctx.fillRect(x + Z, y + (4 + r * 4) * Z, w - 2 * Z, Z * 0.8); ctx.fillRect(x + (r2(s) ? 5 : 9) * Z, y + 2 * Z, Z * 0.8, 4 * Z); }
    else for (let r = 0; r < 3; r++) ctx.fillRect(x + Z, y + (5 + r * 4) * Z, w - 2 * Z, Z * 0.8);
    ctx.fillStyle = stone ? '#c1c8d2' : '#cf9a55'; ctx.fillRect(x + Z, y + 2 * Z, w - 2 * Z, 2 * Z);
    ctx.strokeStyle = '#241a14'; ctx.lineWidth = Z * 0.8; ctx.strokeRect(x + Z, y + 2 * Z, w - 2 * Z, w - 3 * Z);
  } else {
    ctx.fillStyle = '#3b3f4a'; ctx.fillRect(x + 2 * Z, y + 7 * Z, w - 4 * Z, 7 * Z);
    ctx.fillStyle = s.hurt > 0 ? '#fff' : ['', '#9aa3b2', '#4aa8d6', '#e9b83b'][s.level];
    ctx.fillRect(x + 4 * Z, y + 3 * Z, w - 8 * Z, 7 * Z);
    // barrel points at the nearest bug
    let tx = 0, ty = -1, bd = 1e9; for (const b of g.bugs) { const d = Math.hypot(b.x - s.x - 0.5, b.y - s.y - 0.5); if (d < bd && !b.dormant) { bd = d; tx = b.x - s.x - 0.5; ty = b.y - s.y - 0.5; } }
    const l = Math.hypot(tx, ty) || 1;
    ctx.strokeStyle = '#1d2026'; ctx.lineWidth = 3 * Z; ctx.beginPath(); ctx.moveTo(x + w / 2, y + 6 * Z); ctx.lineTo(x + w / 2 + (tx / l) * 7 * Z, y + 6 * Z + (ty / l) * 7 * Z); ctx.stroke();
    ctx.fillStyle = '#241a14'; ctx.fillRect(x + 6 * Z, y + 5 * Z, 4 * Z, 3 * Z);
    for (let i = 0; i < s.level; i++) { ctx.fillStyle = '#ffd34d'; ctx.fillRect(x + (4 + i * 3) * Z, y + 11 * Z, 2 * Z, 2 * Z); }
    ctx.strokeStyle = '#241a14'; ctx.lineWidth = Z * 0.8; ctx.strokeRect(x + 2 * Z, y + 7 * Z, w - 4 * Z, 7 * Z);
  }
  ctx.globalAlpha = 1;
  if (!s.built) { ctx.fillStyle = '#000a'; ctx.fillRect(x + 2 * Z, y + 13 * Z, w - 4 * Z, 2 * Z); ctx.fillStyle = '#ffd34d'; ctx.fillRect(x + 2 * Z, y + 13 * Z, (w - 4 * Z) * s.prog, 2 * Z); }
  else if (s.hp < s.max) { ctx.fillStyle = '#000a'; ctx.fillRect(x + Z, y + Z, w - 2 * Z, 2 * Z); ctx.fillStyle = s.hp / s.max > 0.4 ? '#7fd68a' : '#e0533b'; ctx.fillRect(x + Z, y + Z, (w - 2 * Z) * (s.hp / s.max), 2 * Z); }
}
const r2 = (s) => (s.x + s.y) % 2 === 0;
function drawCore(t) {
  const Z = lay.z, x = px(19), y = py(11), w = 2 * T * Z;
  ctx.fillStyle = '#3b3f4a'; ctx.fillRect(x + 2 * Z, y + 4 * Z, w - 4 * Z, w - 6 * Z);
  ctx.fillStyle = flash > 0 ? '#fff' : '#58606e'; ctx.fillRect(x + 4 * Z, y + 6 * Z, w - 8 * Z, w - 12 * Z);
  ctx.fillStyle = '#7df3ff'; ctx.shadowColor = '#7df3ff'; ctx.shadowBlur = 10 * Z; ctx.fillRect(x + 12 * Z, y + 11 * Z, 8 * Z, 8 * Z); ctx.shadowBlur = 0;
  ctx.fillStyle = '#12303a'; ctx.fillRect(x + 14 * Z, y + 13 * Z, 4 * Z, 4 * Z);
  const f = Math.floor(t * 8) % 8; if (IMG.fire) ctx.drawImage(IMG.fire, f * 12, 0, 12, 12, x + 10 * Z, y - 6 * Z, 12 * Z, 12 * Z);
  ctx.strokeStyle = '#241a14'; ctx.lineWidth = Z; ctx.strokeRect(x + 2 * Z, y + 4 * Z, w - 4 * Z, w - 6 * Z);
  const f2 = g.core.hp / g.core.max; ctx.fillStyle = '#000a'; ctx.fillRect(x, y - 8 * Z, w, 3 * Z); ctx.fillStyle = f2 > 0.4 ? '#7df3ff' : '#e0533b'; ctx.fillRect(x, y - 8 * Z, w * f2, 3 * Z);
}
function drawChip(p, t) {
  const Z = lay.z, x = px(p.x + 0.5), y = py(p.y + 0.5) + Math.sin(t * 4 + p.id) * Z;
  const col = p.tier === 2 ? '#ffd34d' : p.tier === 1 ? '#7df3ff' : '#9fe8a0', n = 3 + p.tier;
  ctx.fillStyle = '#0005'; ctx.beginPath(); ctx.ellipse(x, y + 5 * Z, 4 * Z, 1.6 * Z, 0, 0, 7); ctx.fill();
  ctx.shadowColor = col; ctx.shadowBlur = 8 * Z; ctx.fillStyle = col; ctx.fillRect(x - n * Z, y - n * Z, 2 * n * Z, 2 * n * Z); ctx.shadowBlur = 0;
  ctx.fillStyle = '#12303a'; ctx.fillRect(x - Z, y - Z, 2 * Z, 2 * Z); ctx.strokeStyle = '#fff'; ctx.lineWidth = Z * 0.7; ctx.strokeRect(x - n * Z, y - n * Z, 2 * n * Z, 2 * n * Z);
  ctx.fillStyle = '#241a14'; ctx.font = `${5 * Z}px Ninja`; ctx.textAlign = 'center'; ctx.fillText(p.v, x, y + 2 * Z); ctx.textAlign = 'left';
}
function ring(cx, cy, r, c, a = 1, fill = 0) {
  ctx.beginPath(); ctx.arc(px(cx), py(cy), r * T * lay.z, 0, 7); ctx.globalAlpha = a; if (fill) { ctx.fillStyle = c; ctx.globalAlpha = a * fill; ctx.fill(); ctx.globalAlpha = a; } ctx.strokeStyle = c; ctx.lineWidth = lay.z * 1.2; ctx.stroke(); ctx.globalAlpha = 1;
}
let routeCache = { v: -1, pts: [] };
function drawPreview(t) {
  // arrows at the wave edges + predicted bug routes (shows what a gap or wall does)
  if (g.phase !== 'day') return;
  const Z = lay.z;
  if (g.fieldDirty) return;
  const key = g.structures.size + ':' + [...g.structures.values()].map((s) => s.x * 100 + s.y + (s.mat === 'stone' ? 1e5 : 0)).join(',') + g.wave.n;
  if (routeCache.v !== key) { routeCache = { v: key, pts: [] }; for (const side of g.wave.sides) for (const [x, y] of SIDE_TILES[side]) routeCache.pts.push(...S.routeFrom(g, x, y, 60)); }
  ctx.fillStyle = '#ff5b4a';
  for (const [x, y] of routeCache.pts) { ctx.globalAlpha = 0.22 + 0.1 * Math.sin(t * 5 + x + y); ctx.fillRect(px(x) + 6 * Z, py(y) + 6 * Z, 4 * Z, 4 * Z); }
  ctx.globalAlpha = 1;
  for (const side of g.wave.sides) {
    const pulse = 0.6 + 0.4 * Math.sin(t * 6);
    ctx.fillStyle = `rgba(255,70,50,${0.18 + 0.2 * pulse})`;
    if (side === 'N') ctx.fillRect(px(0), py(0), W * T * Z, 3 * T * Z); if (side === 'S') ctx.fillRect(px(0), py(H - 3), W * T * Z, 3 * T * Z);
    if (side === 'W') ctx.fillRect(px(0), py(0), 3 * T * Z, H * T * Z); if (side === 'E') ctx.fillRect(px(W - 3), py(0), 3 * T * Z, H * T * Z);
    const [cx, cy] = side === 'N' ? [W / 2, 1.6] : side === 'S' ? [W / 2, H - 1.6] : side === 'W' ? [1.6, H / 2] : [W - 1.6, H / 2];
    ctx.fillStyle = '#fff'; ctx.font = `${14 * Z}px Ninja`; ctx.textAlign = 'center'; ctx.globalAlpha = pulse;
    ctx.fillText({ N: '▼', S: '▲', W: '▶', E: '◀' }[side] + ' ' + Math.ceil(g.wave.total / g.wave.sides.length), px(cx), py(cy) + 5 * Z); ctx.globalAlpha = 1; ctx.textAlign = 'left';
  }
}
let last = performance.now(), acc = 0;
function frame(now) {
  const dt = Math.min(0.1, (now - last) / 1000); last = now;
  const t = now / 1000;
  if (!g.over) { acc += dt; while (acc >= 0.05) { S.step(g, 0.05); acc -= 0.05; } }
  handleEvents();
  hudCrew(); hudUpdate();
  shake = Math.max(0, shake - dt * 2.2); flash = Math.max(0, flash - dt);
  toastT -= dt; if (toastT <= 0) $('toast').style.opacity = 0;
  // sim: particles
  for (const f of floaters) { f.y += (f.vy || -1) * dt; f.t -= dt; } floaters = floaters.filter((f) => f.t > 0);
  for (const p of parts) { p.x += p.vx * dt; p.y += p.vy * dt; p.t -= dt; } parts = parts.filter((p) => p.t > 0);
  for (const r of rings) r.t -= dt; rings = rings.filter((r) => r.t > 0);
  for (const s of tracers) s.t -= dt; tracers = tracers.filter((s) => s.t > 0);
  // draw
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = '#12170f'; ctx.fillRect(0, 0, cv.width, cv.height);
  ctx.imageSmoothingEnabled = false;
  const sx = (Math.random() - 0.5) * shake * 14 * lay.z, sy = (Math.random() - 0.5) * shake * 14 * lay.z;
  ctx.setTransform(1, 0, 0, 1, sx, sy);
  ctx.drawImage(ground, 0, 0, W * T, H * T, lay.ox, lay.oy, W * T * lay.z, H * T * lay.z);
  drawPreview(t);
  // range circles
  for (const s of g.structures.values()) if (s.kind === 'turret' && (mode === 'upgrade' || mode === 'turret' || (hover.tx === s.x && hover.ty === s.y))) ring(s.x + 0.5, s.y + 0.5, S.TURRET[s.level].range, '#7df3ff', 0.55, 0.05);
  for (const p of g.pickups) drawChip(p, t);
  const list = [];
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const v = g.solid[y * W + x]; if (v === 1) list.push({ y: y + 1, d: () => drawTree(x, y) }); }
  for (const s of g.structures.values()) list.push({ y: s.y + 1, d: () => drawStruct(s, t) });
  list.push({ y: 13, d: () => drawCore(t) });
  for (const u of g.units) if (u.alive) list.push({ y: u.y + 0.5, d: () => { const mv = u.path.length > 0 || (u.order?.type === 'attack'); const nx = u.path[0] ? u.path[0][0] + 0.5 - u.x : 0, ny = u.path[0] ? u.path[0][1] + 0.5 - u.y : 1; sprite(u.name, u.x, u.y, nx, ny, mv, t, u.hurt > 0 ? 0.8 : 0); if (u.id === g.selected) { ctx.strokeStyle = '#ffd34d'; ctx.lineWidth = lay.z; ctx.beginPath(); ctx.ellipse(px(u.x), py(u.y) + 6 * lay.z, 8 * lay.z, 3.5 * lay.z, 0, 0, 7); ctx.stroke(); } const w = 12 * lay.z; ctx.fillStyle = '#000a'; ctx.fillRect(px(u.x) - w / 2, py(u.y) - 16 * lay.z, w, 2 * lay.z); ctx.fillStyle = '#7fd68a'; ctx.fillRect(px(u.x) - w / 2, py(u.y) - 16 * lay.z, w * (u.hp / u.max), 2 * lay.z); if (u.hero) { ctx.fillStyle = '#ffd34d'; ctx.font = `${6 * lay.z}px Ninja`; ctx.textAlign = 'center'; ctx.fillText('Lv' + u.level, px(u.x), py(u.y) - 18 * lay.z); ctx.textAlign = 'left'; } } });
  for (const b of g.bugs) list.push({ y: b.y + 0.4, d: () => drawBug(b, t) });
  list.sort((a, b) => a.y - b.y).forEach((o) => o.d());
  // build ghost
  if ((mode === 'wall' || mode === 'turret') && hover.tx >= 0 && hover.tx < W && hover.ty >= 0 && hover.ty < H) {
    const ok = S.canPlace(g, mode, hover.tx, hover.ty);
    ctx.fillStyle = ok ? '#7fd68a66' : '#e0533b66'; ctx.fillRect(px(hover.tx), py(hover.ty), T * lay.z, T * lay.z);
    if (mode === 'turret') ring(hover.tx + 0.5, hover.ty + 0.5, S.TURRET[1].range, ok ? '#7df3ff' : '#e0533b', 0.8, 0.07);
  }
  if (mode === 'upgrade') { const s = S.structAt(g, hover.tx, hover.ty); const c = S.upgradeCost(s); if (s) { ctx.fillStyle = '#ffd34d'; ctx.font = `${8 * lay.z}px Ninja`; ctx.textAlign = 'center'; ctx.fillText(c ? '◆' + c : 'MAX', px(s.x + 0.5), py(s.y) - 2 * lay.z); ctx.textAlign = 'left'; } }
  // fx
  for (const s of tracers) { ctx.strokeStyle = s.c; ctx.lineWidth = (s.w || 2) * lay.z * 0.6; ctx.globalAlpha = Math.min(1, s.t * 14); ctx.beginPath(); ctx.moveTo(px(s.x), py(s.y)); ctx.lineTo(px(s.tx), py(s.ty)); ctx.stroke(); ctx.globalAlpha = 1; }
  for (const p of parts) { ctx.fillStyle = p.c; ctx.globalAlpha = Math.min(1, p.t * 3); ctx.fillRect(px(p.x), py(p.y), 2 * lay.z, 2 * lay.z); } ctx.globalAlpha = 1;
  for (const r of rings) ring(r.x, r.y, (r.r || 1) * (1 - r.t / 1.2) + 0.2, r.c, Math.min(1, r.t * 2));
  // night: dark overlay with light around the core and turrets
  const night = g.phase === 'night' ? Math.min(1, g.phaseT / 2) : Math.max(0, 1 - g.phaseT / 3);
  if (night > 0.01) {
    const L = lightLayer(); const lc = L.getContext('2d');
    lc.globalCompositeOperation = 'source-over'; lc.fillStyle = `rgba(8,10,40,${0.62 * night})`; lc.fillRect(0, 0, L.width, L.height);
    lc.globalCompositeOperation = 'destination-out';
    const hole = (x, y, r, a) => { const gr = lc.createRadialGradient(px(x), py(y), 0, px(x), py(y), r * T * lay.z); gr.addColorStop(0, `rgba(0,0,0,${a})`); gr.addColorStop(1, 'rgba(0,0,0,0)'); lc.fillStyle = gr; lc.fillRect(0, 0, L.width, L.height); };
    hole(20, 12, 7.5 + Math.sin(t * 7) * 0.2, 1);
    for (const s of g.structures.values()) if (s.kind === 'turret' && s.built) hole(s.x + 0.5, s.y + 0.5, 2.6 + s.level * 0.5, 0.85);
    for (const u of g.units) if (u.alive) hole(u.x, u.y, u.hero ? 3.6 : 2.2, 0.8);
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.drawImage(L, 0, 0);
  }
  if (flash > 0) { ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.fillStyle = `rgba(255,60,40,${flash * 0.9})`; ctx.fillRect(0, 0, cv.width, cv.height); }
  // floaters (screen-space, crisp)
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  for (const f of floaters) { ctx.globalAlpha = Math.min(1, f.t * 2); ctx.font = `${9 * lay.z}px Ninja`; ctx.textAlign = 'center'; ctx.lineWidth = 3 * lay.z; ctx.strokeStyle = '#000'; ctx.strokeText(f.text, px(f.x), py(f.y)); ctx.fillStyle = f.c; ctx.fillText(f.text, px(f.x), py(f.y)); } ctx.globalAlpha = 1; ctx.textAlign = 'left';
  requestAnimationFrame(frame);
}
let _light;
function lightLayer() { if (!_light) _light = document.createElement('canvas'); if (_light.width !== cv.width || _light.height !== cv.height) { _light.width = cv.width; _light.height = cv.height; } const c = _light.getContext('2d'); c.globalCompositeOperation = 'source-over'; c.clearRect(0, 0, _light.width, _light.height); return _light; }
function drawTree(x, y) {
  const Z = lay.z, im = IMG.nature; if (!im) return;
  const h = (x * 73856093 ^ y * 19349663) >>> 0, pine = h % 3 === 0, rock = h % 7 === 0;
  if (rock) ctx.drawImage(im, 15 * T, 14 * T, 2 * T, 2 * T, px(x) - 0.5 * T * Z, py(y) - 0.9 * T * Z, 2 * T * Z, 2 * T * Z);
  else ctx.drawImage(im, (pine ? 2 : 0) * T, 0, 2 * T, 2 * T, px(x) - 0.5 * T * Z, py(y) - 1.1 * T * Z, 2 * T * Z, 2 * T * Z);
}
restart();
requestAnimationFrame(frame);

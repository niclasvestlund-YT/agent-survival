const $ = (s) => document.querySelector(s),
  ctx = $('#map').getContext('2d');
ctx.imageSmoothingEnabled = false;
const images = {};
for (const [set, max] of Object.entries({ town: 130, dungeon: 130 }))
  for (let id = 0; id < max; id++) {
    let im = new Image();
    im.src = `/vendor/tiny-${set}/Tiles/tile_${String(id).padStart(4, '0')}.png`;
    images[set + id] = im;
  }
let world;
const positions = new Map(),
  tile = 24;
function draw(set, id, x, y) {
  let im = images[set + id];
  if (im?.complete && im.naturalWidth) ctx.drawImage(im, x * tile, y * tile, tile, tile);
}
function time(t) {
  let n = t * 10;
  return `Dag ${Math.floor(n / 1440) + 1} ${String(Math.floor((n % 1440) / 60)).padStart(2, '0')}:${String(n % 60).padStart(2, '0')}`;
}
function action(s) {
  if (!s) return 'väntar';
  if (typeof s === 'string') s = { type: s };
  return (
    s.labelSv ||
    s.actionLabelSv ||
    {
      chop_wood: 'hugger ved',
      walk_to: 'går',
      store_items: 'lägger undan',
      mine_stone: 'bryter sten',
      trade_with: 'handlar',
      talk_to: 'pratar',
      guard_cabin: 'vaktar',
      build_wall: 'bygger mur',
      scavenge: 'letar',
      sleep: 'vilar',
      rest: 'vilar',
      fish: 'fiskar',
      idle: 'väntar',
      wait: 'väntar',
    }[s.type] ||
    'väntar'
  );
}
function svClock(value) {
  return typeof value === 'string' ? value.replace(/\bDay\b/gi, 'Dag') : '';
}
function svName(value) {
  return (
    {
      forest: 'skog',
      lake: 'sjö',
      mountain: 'berg',
      town: 'stad',
      cabin: 'stugan',
      firewood: 'ved',
      walllevel: 'vägg',
      scrap: 'skrot',
      seeds: 'frön',
      wood: 'ved',
      stone: 'sten',
      food: 'mat',
      goods: 'varor',
      fish: 'fisk',
      campfire: 'lägereld',
      crate: 'låda',
    }[String(value).toLowerCase()] ||
    value ||
    ''
  );
}
function label(text, x, y) {
  ctx.font = 'bold 10px system-ui';
  let width = ctx.measureText(text).width + 8;
  x = Math.max(0, Math.min(960 - width, x - width / 2));
  y = Math.max(0, y);
  ctx.fillStyle = '#17231de8';
  ctx.fillRect(x, y, width, 15);
  ctx.fillStyle = '#fff4cb';
  ctx.fillText(text, x + 4, y + 11);
}
function render() {
  if (!world) return;
  let w = world,
    night = w.tick % 144 < 36 || w.tick % 144 >= 120;
  for (let y = 0; y < 28; y++)
    for (let x = 0; x < 40; x++) {
      let hash = (x * 17 + y * 23 + x * y * 3) % 37;
      draw('town', hash === 0 ? 2 : hash < 4 ? 1 : 0, x, y);
      if (x < 17 && y < 13 && hash < 3) {
        ctx.fillStyle = '#5e9d59';
        ctx.fillRect(x * tile, y * tile, tile, tile);
      }
      if (x > 30 && y < 10) {
        ctx.fillStyle = hash < 10 ? '#6c7774' : '#7d8881';
        ctx.fillRect(x * tile, y * tile, tile, tile);
      }
      let lake = (x - 27) ** 2 / 25 + (y - 13) ** 2 / 20;
      if (lake < 1.38) {
        ctx.fillStyle = lake < 1 ? (hash < 12 ? '#64b3cb' : '#4c99bc') : '#c8b880';
        ctx.fillRect(x * tile, y * tile, tile, tile);
      }
    }
  // Wide, tile-aligned dirt paths and irregular clearings.
  ctx.fillStyle = '#b9a477';
  for (let [x, y] of [
    ...Array.from({ length: 17 }, (_, i) => [7 + i, 16]),
    ...Array.from({ length: 8 }, (_, i) => [24, 17 + i]),
    ...Array.from({ length: 8 }, (_, i) => [27 + i, 7]),
    ...Array.from({ length: 5 }, (_, i) => [27, 3 + i]),
  ])
    draw('town', 25, x, y);
  for (let y = 0; y < 13; y++)
    for (let x = 0; x < 17; x++)
      if ((x * 17 + y * 23 + x * y * 3) % 11 < 6) draw('town', (x + y) % 2 ? 28 : 5, x, y);
  for (let [x, y] of [
    [32, 2],
    [34, 2],
    [37, 3],
    [31, 5],
    [34, 5],
    [36, 6],
    [38, 7],
    [32, 8],
    [35, 9],
  ]) {
    ctx.fillStyle = '#505d5e';
    ctx.fillRect(x * tile + 3, y * tile + 9, 18, 11);
    ctx.fillStyle = '#a5afaa';
    ctx.fillRect(x * tile + 6, y * tile + 5, 12, 10);
    ctx.fillStyle = '#c2c8bc';
    ctx.fillRect(x * tile + 7, y * tile + 6, 7, 3);
  }
  // Ruined roofs and walls, scattered throughout the southern town.
  for (let [x, y] of [
    [19, 20],
    [23, 21],
    [28, 20],
    [32, 22],
    [20, 25],
    [27, 25],
  ]) {
    draw('town', 111, x, y);
    draw('town', 112, x + 1, y);
    draw('town', 76, x, y + 1);
    if (x % 2) draw('town', 79, x + 1, y + 1);
  }
  for (let [x, y, id] of [
    [17, 23, 44],
    [18, 23, 45],
    [25, 24, 45],
    [26, 24, 46],
    [31, 26, 44],
    [32, 26, 45],
    [35, 24, 47],
  ])
    draw('town', id, x, y);
  for (let dy = 0; dy < 2; dy++)
    for (let dx = 0; dx < 3; dx++)
      draw(
        'town',
        [
          [48, 49, 50],
          [76, 78, 79],
        ][dy][dx],
        6 + dx,
        14 + dy,
      );
  let walls = Math.max(0, Math.min(5, w.cabin?.walls || 0));
  if (walls) {
    for (let x = 5; x <= 9; x++) {
      draw('town', 45, x, 13);
      draw('town', 45, x, 17);
    }
    for (let y = 14; y <= 16; y++) {
      draw('town', 47, 5, y);
      draw('town', 47, 10, y);
    }
    label(`VÄGG ${walls}/5`, 8 * tile, 18 * tile);
  }
  if (night) {
    ctx.fillStyle = 'rgba(5,15,62,.62)';
    ctx.fillRect(0, 0, 960, 672);
    let glow = ctx.createRadialGradient(7.5 * tile, 15 * tile, 1, 7.5 * tile, 15 * tile, 40);
    glow.addColorStop(0, '#ffd56b99');
    glow.addColorStop(1, '#ffd56b00');
    ctx.fillStyle = glow;
    ctx.fillRect(7.5 * tile - 40, 15 * tile - 40, 80, 80);
    ctx.fillStyle = '#ffd978';
    ctx.fillRect(7 * tile + 8, 15 * tile + 5, 7, 6);
  }
  for (const p of w.pois || []) {
    if (p.name === 'campfire') {
      let flicker = Math.sin(performance.now() / 180) * 2;
      if (night) {
        let g = ctx.createRadialGradient(
          (p.x + 0.5) * tile,
          (p.y + 0.5) * tile,
          2,
          (p.x + 0.5) * tile,
          (p.y + 0.5) * tile,
          48,
        );
        g.addColorStop(0, '#ffb34799');
        g.addColorStop(1, '#ffb34700');
        ctx.fillStyle = g;
        ctx.fillRect(p.x * tile - 36, p.y * tile - 36, 96, 96);
      }
      ctx.fillStyle = '#67432c';
      ctx.fillRect(p.x * tile + 4, p.y * tile + 17, 17, 4);
      ctx.fillStyle = '#fa7330';
      ctx.fillRect(p.x * tile + 8, p.y * tile + 7 - flicker, 9, 11 + flicker);
      ctx.fillStyle = '#ffdc70';
      ctx.fillRect(p.x * tile + 10, p.y * tile + 11 - flicker, 5, 7 + flicker);
    } else if (p.name === 'crate') draw('dungeon', 89, p.x, p.y);
    else draw('town', 107, p.x, p.y);
    label(svName(p.name), (p.x + 0.5) * tile, p.y * tile - 14);
  }
  let groups = new Map();
  w.actors.forEach((a, i) => {
    let p = positions.get(a.name) || a;
    ctx.fillStyle = '#17231d77';
    ctx.beginPath();
    ctx.ellipse((p.x + 0.5) * tile, (p.y + 0.88) * tile, 9, 4, 0, 0, Math.PI * 2);
    ctx.fill();
    if (!i) {
      ctx.strokeStyle = '#ffe26b';
      ctx.lineWidth = 2;
      ctx.strokeRect(p.x * tile - 2, p.y * tile - 2, tile + 4, tile + 4);
    }
    ctx.save();
    if (p.facing < 0) {
      ctx.translate((p.x * 2 + 1) * tile, 0);
      ctx.scale(-1, 1);
    }
    draw('dungeon', 84 + i, p.x, p.y);
    ctx.restore();
    let key = `${a.x},${a.y}`,
      group = groups.get(key) || [];
    group.push({ a, p });
    groups.set(key, group);
  });
  let occupied = [];
  for (const group of groups.values()) {
    let { p } = group[0],
      text =
        group.length > 1
          ? group.map((v) => v.a.name).join(' + ')
          : `${group[0].a.name} · ${group[0].a.actionLabelSv || action(group[0].a.action)}`,
      x = (p.x + 0.5) * tile,
      y = p.y * tile - 19;
    ctx.font = 'bold 10px system-ui';
    let width = ctx.measureText(text).width + 8;
    while (occupied.some((o) => Math.abs(o.x - x) < (o.width + width) / 2 && Math.abs(o.y - y) < 16)) y -= 16;
    occupied.push({ x, y, width });
    label(text, x, y);
  }
}
const params = new URLSearchParams(location.search),
  mock = params.get('mock') === '1';
const history = [];
let mockStartTick;
function clockMinutes(value) {
  if (typeof value === 'number') return value;
  if (typeof value !== 'string') return null;
  let m = value.match(/(?:Day|Dag)\s*(\d+)\D+(\d{1,2}):(\d{2})/i);
  if (m) return (+m[1] - 1) * 1440 + +m[2] * 60 + +m[3];
  m = value.match(/^(\d{1,2}):(\d{2})$/);
  return m ? +m[1] * 60 + +m[2] : null;
}
function remaining(clock, tick) {
  let end = clockMinutes(clock),
    now = Number.isFinite(tick) ? tick * 10 : null;
  if (end === null || now === null) return null;
  if (typeof clock === 'string' && /^\d{1,2}:\d{2}$/.test(clock)) {
    end += Math.floor(now / 1440) * 1440;
    if (end < now) end += 1440;
  }
  return Math.max(0, end - now);
}
function duration(minutes) {
  if (minutes === null) return '–';
  let h = Math.ceil(minutes / 60);
  return h >= 24 ? `${Math.floor(h / 24)}d ${h % 24}h` : `${h}h`;
}
function deadline(clock, tick, endTick) {
  let m = typeof clock === 'string' && clock.match(/\d{1,2}:\d{2}/);
  let left =
    Number.isFinite(endTick) && Number.isFinite(tick)
      ? Math.max(0, (endTick - tick) * 10)
      : remaining(clock, tick);
  return m
    ? `svara före ${m[0]}${left !== null ? ` (om ${duration(left)})` : ''}`
    : left !== null
      ? `svara inom ${duration(left)}`
      : '';
}
function mockThread(w) {
  return {
    id: 'mock',
    text: 'Viktor vill byta mat mot virke. Ska jag lita på honom?',
    expiresClock: time((mockStartTick ?? w.tick) + 42),
    options: ['Byt, men ta betalt först.', 'Nej, behåll maten.', 'Fråga vad han erbjuder.'],
  };
}
function mockState(w) {
  mockStartTick ??= w.tick;
  return {
    ...w,
    temperament: { traits: ['stubborn', 'greedy', 'afraid_of_grim'], text: 'Envis, snål, rädd för Grim' },
    goal: {
      name: 'Karavanen',
      arrivesClock: time(mockStartTick + 360),
      foodNeeded: 12,
      foodHave: 7,
      goodsNeeded: 8,
      goodsHave: 5,
      status: 'waiting',
    },
    thread: mockThread(w),
  };
}
function renderGoal(w) {
  let goal = w.goal,
    next = w.nextGoal || goal?.next,
    el = $('#goal');
  el.replaceChildren();
  if (!goal && !next) return;
  let title = document.createElement('span');
  title.className = 'goal-title';
  if (next) {
    let left = Number.isFinite(next.deadlineTick)
      ? Math.max(0, (next.deadlineTick - w.tick) * 10)
      : remaining(next.deadlineClock, w.tick);
    title.textContent = `${next.name || 'Vintern kommer'}${left !== null ? ` · om ${duration(left)}` : ''}`;
    el.append(title);
    if (next.hint) {
      let hint = document.createElement('span');
      hint.className = 'goal-hint';
      hint.textContent = next.hint;
      el.append(hint);
    }
  } else {
    let left = Number.isFinite(goal.arrivesTick)
      ? Math.max(0, (goal.arrivesTick - w.tick) * 10)
      : remaining(goal.arrivesClock, w.tick);
    title.textContent = `${goal.name || 'Karavanen'} anländer om ${duration(left)}`;
    el.append(title);
  }
  let keys = next ? Object.keys(next.needs || {}) : ['food', 'goods'];
  for (const key of keys) {
    let have = Number(next ? next.have?.[key] : goal[key + 'Have']),
      need = Number(next ? next.needs?.[key] : goal[key + 'Needed']);
    if (!Number.isFinite(have) || !Number.isFinite(need)) continue;
    let meter = document.createElement('div');
    meter.className = 'goal-meter';
    let caption = document.createElement('div');
    let name = svName(key);
    caption.textContent = `${name.charAt(0).toUpperCase() + name.slice(1)}  ${have} / ${need}`;
    let bar = document.createElement('span'),
      fill = document.createElement('i');
    bar.className = 'bar';
    fill.style.width = `${need > 0 ? Math.max(0, Math.min(100, (have / need) * 100)) : 0}%`;
    bar.append(fill);
    meter.append(caption, bar);
    el.append(meter);
  }
}
function addStakes(el, thread) {
  if (!thread.stakes) return;
  let box = document.createElement('div');
  box.className = 'stakes';
  for (const [key, label] of [
    ['answer', 'Om du svarar'],
    ['ignore', 'Om du ignorerar'],
  ])
    if (thread.stakes[key]) {
      let row = document.createElement('div');
      row.textContent = `${label}: ${thread.stakes[key]}`;
      box.append(row);
    }
  el.append(box);
}
function renderThread(w) {
  let el = $('#threadBanner'),
    thread = w.thread;
  el.hidden = !thread;
  el.replaceChildren();
  if (!thread) return;
  let msg = document.createElement('div');
  let strong = document.createElement('strong');
  strong.textContent = 'Bosse behöver svar · ';
  msg.append(strong, document.createTextNode(thread.text || ''));
  let due = document.createElement('div');
  due.className = 'deadline';
  due.textContent = deadline(thread.expiresClock, w.tick, thread.expiresTick);
  el.append(msg, due);
  addStakes(el, thread);
}
function renderChat() {
  let el = $('#chat');
  el.replaceChildren(
    ...history.map((exchange) => {
      let box = document.createElement('div');
      box.className = 'exchange';
      let said = document.createElement('div');
      said.className = 'said';
      said.textContent = 'Du: ' + exchange.text;
      let bubble = document.createElement('div');
      bubble.className = 'bubble';
      let name = document.createElement('strong');
      name.textContent = 'Bosse  ';
      bubble.append(name, document.createTextNode(exchange.reply));
      box.append(said, bubble);
      return box;
    }),
  );
}
function reportKind(line) {
  if (['raid', 'theft', 'good', 'thread', 'caravan', 'quiet'].includes(line.kind)) return line.kind;
  let value = line.text || '';
  return /attack|anfall|anföll|överfall/i.test(value)
    ? 'raid'
    : /stol|stöld|tjuv/i.test(value)
      ? 'theft'
      : 'good';
}
function optionSv(text) {
  return text.replace(/^Talk to (.+)$/i, 'Prata med $1').replace(/^Trade with (.+)$/i, 'Handla med $1');
}
function renderReport(r) {
  let dramatic = $('#dramatic'),
    d = r.dramatic;
  dramatic.hidden = !d;
  dramatic.replaceChildren();
  if (d) {
    dramatic.className = ['full', 'partial', 'missed'].includes(d.outcome) ? d.outcome : '';
    let title = document.createElement('h2');
    title.textContent = d.title || 'Karavanen';
    dramatic.append(title);
    for (const key of ['text', 'reward', 'because'])
      if (d[key]) {
        let el = document.createElement(key === 'because' ? 'small' : 'p');
        el.textContent = typeof d[key] === 'object' ? d[key].text || d[key].what || '' : d[key];
        dramatic.append(el);
      }
  }
  let lines = Array.isArray(r.lines)
    ? r.lines.slice(0, 4)
    : typeof r.report === 'string'
      ? r.report
          .split(/(?<=[.!?])\s+|\n+/)
          .filter(Boolean)
          .slice(0, 4)
          .map((text) => ({ text }))
      : [];
  $('#reportLines').replaceChildren(
    ...lines.map((line) => {
      if (typeof line === 'string') line = { text: line };
      let kind = reportKind(line),
        li = document.createElement('li');
      li.className = 'report-line ' + kind;
      let icon = document.createElement('span');
      icon.className = 'icon';
      icon.textContent = { raid: '⚔', theft: '◆', good: '✦', thread: '●', caravan: '★', quiet: '•' }[kind];
      let body = document.createElement('div');
      body.textContent = line.text || '';
      if (line.because) {
        let small = document.createElement('small');
        small.textContent =
          typeof line.because === 'object' ? line.because.text || line.because.what || '' : line.because;
        body.append(small);
      }
      li.append(icon, body);
      return li;
    }),
  );
  let thread = r.thread || world?.thread,
    card = $('#reportThread');
  card.hidden = !thread;
  card.replaceChildren();
  if (!thread) return;
  let label = document.createElement('strong');
  label.textContent = 'Bosse väntar på ditt svar';
  let text = document.createElement('p');
  text.textContent = thread.text || '';
  let due = document.createElement('div');
  due.className = 'deadline';
  due.textContent = deadline(thread.expiresClock, world?.tick, thread.expiresTick);
  card.append(label, text, due);
  addStakes(card, thread);
  let options = document.createElement('div');
  options.className = 'suggestions';
  for (let option of Array.isArray(thread.options) ? thread.options : []) {
    let text = typeof option === 'string' ? option : option?.labelSv || option?.text || option?.label || '';
    if (!text) continue;
    let button = document.createElement('button');
    button.type = 'button';
    text = optionSv(text);
    button.textContent = text;
    button.onclick = () => {
      $('#words').value =
        (typeof option === 'object' && option.order) ||
        text.charAt(0).toLocaleLowerCase('sv-SE') + text.slice(1);
      $('#away').close();
      $('#words').focus();
    };
    options.append(button);
  }
  card.append(options);
}
function updatePanel() {
  let w = world,
    b = w.actors[0],
    rules = b.rules || {},
    c = w.cabin || {};
  renderGoal(w);
  renderThread(w);
  let traits = w.temperament?.text?.split(/\s*[,·]\s*/).filter(Boolean) || [];
  if (!traits.length && Array.isArray(w.temperament?.traits)) {
    let names = { stubborn: 'Envis', greedy: 'Snål', afraid_of_grim: 'Rädd för Grim' };
    traits = w.temperament.traits.map((t) => names[t] || t);
  }
  $('#temperament').replaceChildren(
    ...traits.map((t) => {
      let chip = document.createElement('span');
      chip.className = 'chip';
      chip.textContent = t.charAt(0).toUpperCase() + t.slice(1);
      return chip;
    }),
  );
  $('#temperament').hidden = !traits.length;
  $('#time').textContent = time(w.tick);
  $('#stats').textContent = `Hälsa ${Math.round(b.hp ?? 0)}`;
  $('#stock').textContent = '';
  $('#vitals').innerHTML = ['hunger', 'energy']
    .map(
      (k) =>
        `<div class="vital"><span>${k === 'hunger' ? 'Hunger' : 'Energi'}</span><span class="bar"><i class="${k}" style="width:${Math.max(0, Math.min(100, b[k] || 0))}%"></i></span><b>${Math.round(b[k] || 0)}</b></div>`,
    )
    .join('');
  let entries = [
    rules.curfew ? 'Stanna inne på natten' : null,
    rules.keepFood ? 'Spara ' + rules.keepFood + ' mat' : null,
    ...Object.entries(rules.trust || {}).map(([n, v]) => n + ': tillit ' + v),
    ...(rules.avoid || []).map((n) => 'Undvik ' + n),
  ].filter(Boolean);
  $('#rules').replaceChildren(
    ...(entries.length ? entries : ['Inga']).map((t) => {
      let el = document.createElement('span');
      el.className = 'chip';
      el.textContent = t;
      return el;
    }),
  );
  let steps = [b.action, ...(b.plan || [])].filter(Boolean);
  $('#plan').replaceChildren(
    ...(steps.length
      ? steps.map((s, i) => {
          let li = document.createElement('li');
          li.textContent =
            (i === 0 && b.action ? 'Nu: ' : '') +
            action(s) +
            (s.region ? ' · ' + s.region : s.npc ? ' · ' + s.npc : '');
          return li;
        })
      : [Object.assign(document.createElement('li'), { textContent: 'Fri att improvisera.' })]),
  );
  $('#cabin').textContent =
    `Vägg ${c.walls || 0}/5${b.axe ? ' · 🪓 Yxa' : ''}${c.lock ? ' · 🔒 Lås' : ''}  |  ` +
    Object.entries(c.storage || {})
      .map(([k, v]) => `${svName(k)} ${v}/${c.chest ? 30 : 20}`)
      .join(' · ');
  let list = $('#events');
  list.replaceChildren(
    ...(w.events || [])
      .filter(
        (e) =>
          e.kind === 'raid' ||
          (!e.routine &&
            !/\b(sleep(?:ing)?|idle|arrived|chop(?:ping)? wood|store(?:d|ing)? items|wait|fish|scavenge|mine stone)\b/i.test(
              e.what || '',
            )),
      )
      .slice(-8)
      .reverse()
      .map((e) => {
        let li = document.createElement('li'),
          s = `${e.kind || ''} ${e.what || ''}`,
          kind = /raid/i.test(s)
            ? 'raid'
            : /stole|theft|steal/i.test(s)
              ? 'theft'
              : /trade|ally|allied/i.test(s)
                ? 'trade'
                : /gossip|told|rumou?r/i.test(s)
                  ? 'gossip'
                  : 'other';
        li.className = kind;
        li.textContent = `${{ raid: '⚔', theft: '◆', trade: '✦', gossip: '●', other: '•' }[kind]} ${time(e.tick)} · ${(e.labelSv || e.actionLabelSv || '').startsWith(e.who + ' ') ? '' : (e.who || '') + ' '}${e.labelSv || e.actionLabelSv || action({ type: e.what })}`;
        return li;
      }),
  );
}
async function refresh() {
  try {
    world = await (await fetch('/api/state')).json();
    if (mock) world = mockState(world);
    for (const a of world.actors)
      if (!positions.has(a.name)) positions.set(a.name, { x: a.x, y: a.y, facing: 1 });
    updatePanel();
    render();
  } catch {}
}
async function showReport(force = false) {
  try {
    let r = await (await fetch('/api/report')).json();
    if (mock)
      r = {
        count: 3,
        lines: [
          { text: 'Grim anföll stugan i natt.', because: 'Han hade hört att förrådet var fullt.' },
          { kind: 'theft', text: 'Mira tog lite mat ur förrådet.', because: 'Stugan stod obevakad.' },
          { text: 'Viktor erbjöd ett byte.', because: 'Ni handlade vid sjön tidigare.' },
        ],
        thread: mockThread(world),
      };
    if (r.count || r.dramatic || r.thread || force) {
      renderReport(r);
      if (!$('#away').open) $('#away').showModal();
    }
  } catch {}
}
$('#order').onsubmit = async (e) => {
  e.preventDefault();
  let text = $('#words').value;
  if (!text.trim()) return;
  try {
    let r = await (
      await fetch('/api/order', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ text }),
      })
    ).json();
    $('#feedback').textContent = r.error || (!r.reply && !mock ? r.message || '' : '');
    if (r.ok !== false && !r.error) {
      let reply = mock ? 'Jag handlar med Viktor om han betalar först. Inga fler lån.' : r.reply;
      if (reply) {
        history.push({ text, reply });
        if (history.length > 3) history.shift();
        renderChat();
      }
      $('#words').value = '';
      refresh();
    }
  } catch {
    $('#feedback').textContent = 'Kunde inte skicka ordern.';
  }
};
$('#reportButton').onclick = () => showReport(true);
await refresh();
if (mock && params.get('demo') !== 'away') {
  history.push({
    text: 'Handla med Viktor, men låna inte ut mer.',
    reply: 'Jag handlar med Viktor om han betalar först. Inga fler lån.',
  });
  renderChat();
}
if (params.get('demo') === 'away') showReport(true);
else if (params.get('demo') !== 'night' && params.get('demo') !== 'world') showReport();
setInterval(refresh, 2000);
let lastFrame = performance.now();
function animate(now) {
  let dt = Math.min(0.1, (now - lastFrame) / 1000);
  lastFrame = now;
  if (world) {
    for (const a of world.actors) {
      let p = positions.get(a.name);
      if (!p) continue;
      let dx = a.x - p.x,
        dy = a.y - p.y,
        d = Math.hypot(dx, dy),
        step = Math.min(d, dt * 1.1);
      if (Math.abs(dx) > 0.01) p.facing = Math.sign(dx);
      if (d) {
        p.x += (dx / d) * step;
        p.y += (dy / d) * step;
      }
    }
    render();
  }
  requestAnimationFrame(animate);
}
requestAnimationFrame(animate);

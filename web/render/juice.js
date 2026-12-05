// Visual game-feel for the pixel-art renderer: floaters, shake, flash, dust, sparkles, chat bounce, urgent thread.

const RES = { wood: 'wood', stone: 'stone', food: 'food', fish: 'fish', scrap: 'scrap' };
const TICKS_PER_HOUR = 6; // 10 minutes per tick

export class Juice {
  constructor() {
    this.floaters = [];
    this.shakeMag = 0;
    this.shake = { x: 0, y: 0 };
    this.flash = 0;
    this.flashColor = '#ff6a4d';
    this.prevStore = null;
    this.prevInv = new Map();
    this.seenEvents = new Set();
    this.goalKey = null;
    this.dustAt = new Map();
    this._flashEl = document.querySelector('#flash');
    this._labels = document.querySelector('#labels');
    this._chat = document.querySelector('#chat');
    this._view = document.querySelector('#view');
  }

  /** Compare world snapshots: resource popups, raids, caravan payoff. Returns cues the audio layer should play. */
  watch(world, actors) {
    const cues = [];
    if (!world) return cues;
    const first = this.prevStore === null;
    const st = world.cabin?.storage || {};
    if (this.prevStore) {
      const who = (actors && actors.get && actors.get('Bosse')) || { px: 7 * 16, py: 16 * 16 };
      for (const k of Object.keys(RES)) {
        const d = (st[k] || 0) - (this.prevStore[k] || 0);
        if (d > 0) this.float(who.px + 8, who.py, `+${d} ${RES[k]}`, colorFor(k));
      }
    }
    this.prevStore = { ...st };
    for (const a of world.actors || []) {
      const inv = a.inventory || {};
      const prev = this.prevInv.get(a.name);
      const v = (actors && actors.get && actors.get(a.name)) || { px: a.x * 16, py: a.y * 16 };
      if (prev) {
        for (const k of Object.keys(RES)) {
          const d = (inv[k] || 0) - (prev[k] || 0);
          if (d > 0) this.float(v.px + 8, v.py, `+${d} ${RES[k]}`, colorFor(k));
        }
      }
      this.prevInv.set(a.name, { ...inv });
    }
    for (const e of (world.events || []).slice(-40)) {
      const id = (e.tick ?? '') + (e.who ?? '') + (e.what ?? '') + (e.kind ?? '');
      if (this.seenEvents.has(id)) continue;
      this.seenEvents.add(id);
      if (first) continue;
      const raid = e.kind === 'raid' || /raid|attack|broke in/i.test(e.what || '');
      const theft = e.kind === 'theft' || /stole|stolen|cheat/i.test(e.what || '');
      if (raid) { this.hit('#ff6a4d', 10); cues.push('raid'); }
      else if (theft) { this.hit('#ffb347', 5); cues.push('fail'); }
      else if (e.kind === 'goal' || /caravan|joined|reached/i.test(e.what || '')) cues.push('horn');
    }
    const g = world.goal;
    if (g) {
      const key = (g.status || g.outcome || '') + ':' + (g.reward || '') + ':' + (g.arrivesTick ?? '');
      const done = g.status && g.status !== 'waiting' || g.outcome === 'full' || g.outcome === 'partial' || g.outcome === 'missed';
      const met = (g.foodNeeded && (g.foodHave || 0) >= g.foodNeeded) && (!g.goodsNeeded || (g.goodsHave || 0) >= g.goodsNeeded);
      if (first) { this.goalKey = key; }
      else if (this.goalKey && key !== this.goalKey) {
        if (g.outcome === 'full' || g.status === 'joined' || (met && g.outcome !== 'missed')) {
          this.sparkle(cabinPx()); cues.push('horn'); cues.push('success');
        } else if (g.outcome === 'missed') cues.push('fail');
        else if (g.outcome === 'partial') { this.sparkle(cabinPx()); cues.push('horn'); }
      } else if (!this.goalKey && (g.outcome === 'full' || met && done)) {
        this.sparkle(cabinPx());
      }
      this.goalKey = key;
    }
    return cues;
  }

  float(x, y, text, color = '#fff3cf') {
    this.floaters.push({ x, y, text, color, life: 1.15, vy: -28 });
  }

  hit(color = '#ff6a4d', mag = 8) {
    this.flashColor = color;
    this.flash = 1;
    this.shakeMag = Math.max(this.shakeMag, mag);
  }

  sparkle(p) {
    const { x, y } = p || cabinPx();
    this._sparks = this._sparks || [];
    for (let i = 0; i < 22; i++) {
      const a = Math.random() * Math.PI * 2, s = 20 + Math.random() * 50;
      this._sparks.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 20, life: 0.7 + Math.random() * 0.5, c: Math.random() < .5 ? '#ffe27a' : '#fff3cf', s: 1 + (Math.random() < .3 ? 1 : 0) });
    }
  }

  bounceChat() {
    const log = this._chat?.querySelector('#log') || this._chat;
    if (!log) return;
    log.classList.remove('pop');
    void log.offsetWidth;
    log.classList.add('pop');
  }

  /** Highlight the open-thread block when it expires in under 2 hours. */
  markThread(world) {
    const t = world?.thread;
    const urgent = !!(t && t.expiresTick != null && (t.expiresTick - world.tick) < TICKS_PER_HOUR * 2);
    for (const el of document.querySelectorAll('#quest .thread, #reportBody .thread, .paper .thread')) {
      el.classList.toggle('urgent', urgent);
      let tag = el.querySelector('.urgent-tag');
      if (urgent && !tag) {
        tag = document.createElement('small');
        tag.className = 'urgent-tag';
        tag.textContent = 'Less than 2 hours';
        el.appendChild(tag);
      } else if (tag && !urgent) tag.remove();
    }
    return urgent;
  }

  update(dt, { actors, R } = {}) {
    this.shakeMag = Math.max(0, this.shakeMag - dt * 18);
    if (this.shakeMag > 0.1) {
      this.shake.x = (Math.random() - .5) * 2 * this.shakeMag;
      this.shake.y = (Math.random() - .5) * 2 * this.shakeMag;
    } else this.shake.x = this.shake.y = 0;
    const sh = `translate(${this.shake.x.toFixed(1)}px,${this.shake.y.toFixed(1)}px)`;
    if (this._view) this._view.style.transform = this.shakeMag > 0.1 ? sh : '';
    if (this._labels) this._labels.style.transform = this.shakeMag > 0.1 ? sh : '';

    this.flash = Math.max(0, this.flash - dt * 2.6);
    if (this._flashEl) {
      this._flashEl.style.background = this.flashColor;
      this._flashEl.style.opacity = this.flash > 0 ? String(this.flash * 0.55) : '0';
    }

    if (actors && R) {
      for (const v of actors.values()) {
        if (!v.moving) continue;
        const prev = this.dustAt.get(v.name) || 0;
        if (performance.now() - prev > 160) {
          this.dustAt.set(v.name, performance.now());
          for (let i = 0; i < 2; i++) {
            R.particles.push({
              x: v.px + 6 + Math.random() * 6, y: v.py + 14,
              vx: (Math.random() - .5) * 18, vy: -8 - Math.random() * 10,
              g: 40, life: 0.35, s: 1, c: Math.random() < .5 ? '#c9b48a' : '#8a6f4a',
            });
          }
        }
      }
    }

    this.floaters = this.floaters.filter(p => (p.life -= dt) > 0);
    for (const p of this.floaters) p.y += p.vy * dt;
    this._sparks = (this._sparks || []).filter(p => (p.life -= dt) > 0);
    for (const p of this._sparks) { p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 40 * dt; }
    this._drawFloaters(R);
  }

  _drawFloaters(R) {
    if (!this._labels || !R) return;
    let host = this._labels.querySelector('.juice');
    if (!host) { host = document.createElement('div'); host.className = 'juice'; this._labels.appendChild(host); }
    const bits = [];
    for (const p of this.floaters) {
      const s = R.screenOf(p.x, p.y);
      const a = Math.min(1, p.life * 1.6);
      bits.push(`<div class="floater" style="left:${s.x}px;top:${s.y}px;color:${p.color};opacity:${a}">${esc(p.text)}</div>`);
    }
    for (const p of this._sparks || []) {
      const s = R.screenOf(p.x, p.y);
      const a = Math.min(1, p.life * 2);
      const sz = 4 * (p.s || 1);
      bits.push(`<i class="spark" style="left:${s.x}px;top:${s.y}px;width:${sz}px;height:${sz}px;opacity:${a};background:${p.c}"></i>`);
    }
    const html = bits.join('');
    if (host._h !== html) { host.innerHTML = html; host._h = html; }
  }

  /** Force a visible burst of effects for screenshots / playtests. */
  showcase(R, actors) {
    const b = actors?.get?.('Bosse') || { px: 7 * 16, py: 16 * 16 };
    this.float(b.px + 8, b.py, '+1 wood', colorFor('wood'));
    this.float(b.px + 18, b.py + 4, '+1 stone', colorFor('stone'));
    this.float(b.px - 4, b.py - 6, '+2 food', colorFor('food'));
    this.hit('#ff6a4d', 9);
    this.sparkle({ x: b.px + 8, y: b.py + 4 });
    this.bounceChat();
    const q = document.querySelector('#quest .thread') || document.querySelector('#quest');
    if (q) {
      q.classList.add('urgent');
      if (!q.querySelector('.urgent-tag')) {
        const tag = document.createElement('small');
        tag.className = 'urgent-tag';
        tag.textContent = 'Less than 2 hours';
        q.appendChild(tag);
      }
    }
    if (R) {
      for (let i = 0; i < 10; i++) R.particles.push({
        x: b.px + 4 + Math.random() * 10, y: b.py + 14,
        vx: (Math.random() - .5) * 24, vy: -10 - Math.random() * 14,
        g: 40, life: 0.5, s: 1, c: '#c9b48a',
      });
    }
  }
}

function cabinPx() { return { x: 7 * 16, y: 16 * 16 }; }
function colorFor(k) {
  return { wood: '#e8c27a', stone: '#c5d0ce', food: '#f0a05a', fish: '#9fd4ff', scrap: '#c0a0ff' }[k] || '#fff3cf';
}
function esc(s) { return String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]); }

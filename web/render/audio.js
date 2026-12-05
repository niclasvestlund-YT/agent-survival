// Game audio for the pixel-art renderer. Unlock after the first user gesture (browser autoplay rules).
// Spatial-ish volume by distance to the camera. Master volume + mute persist in localStorage.

const FILES = {
  step: ['step-1.ogg', 'step-2.ogg', 'step-3.ogg', 'step-4.ogg', 'step-5.ogg'],
  axe: 'axe.ogg',
  pickaxe: 'pickaxe.ogg',
  campfire: 'campfire.ogg',
  bird: 'bird.ogg',
  wind: 'wind.ogg',
  river: 'river.ogg',
  crickets: 'crickets.ogg',
  music: 'music.ogg',
  click: 'ui-click.ogg',
  send: 'ui-send.ogg',
  paper: 'paper.ogg',
  raid: 'raid.ogg',
  horn: 'horn.ogg',
  success: 'success.ogg',
  fail: 'fail.ogg',
};
const ALL = [...new Set(Object.values(FILES).flat())];
const LAKE = { x: 33.5 * 16, y: 14.5 * 16 };
const VOL_KEY = 'artAudioVol';
const MUTE_KEY = 'artAudioMute';

export class AudioWorld {
  constructor(base = '/render/assets/audio/') {
    this.base = base;
    this.ctx = null;
    this.master = null;
    this.buffers = {};
    this.raw = {};
    this.ready = false;
    this.unlocked = false;
    this.loops = new Map(); // name -> { src, gain }
    this.lastStep = new Map();
    this.lastWork = new Map();
    this.nextBird = 0;
    this.volume = clamp(Number(localStorage.getItem(VOL_KEY) ?? 0.7), 0, 1);
    this.muted = localStorage.getItem(MUTE_KEY) === '1';
    this._prefetch();
  }

  _prefetch() {
    for (const f of ALL) {
      fetch(this.base + f).then(r => {
        if (!r.ok) throw new Error('audio 404 ' + f);
        return r.arrayBuffer();
      }).then(buf => { this.raw[f] = buf; }).catch(err => console.warn(err));
    }
  }

  installUnlock(root = document) {
    const go = () => { this.unlock(); };
    root.addEventListener('pointerdown', go, { once: true });
    root.addEventListener('keydown', go, { once: true });
  }

  async unlock() {
    if (this.unlocked) return;
    try {
      this.ctx = this.ctx || new AudioContext();
      if (this.ctx.state === 'suspended') await this.ctx.resume();
      await this._decode();
      this.master = this.ctx.createGain();
      this.master.gain.value = this.muted ? 0 : this.volume;
      this.master.connect(this.ctx.destination);
      this.unlocked = true;
      this.ready = true;
      this._syncHint();
    } catch (e) { console.warn('audio unlock failed', e); }
  }

  async _decode() {
    const missing = ALL.filter(f => !this.raw[f]);
    await Promise.all(missing.map(async f => {
      const r = await fetch(this.base + f);
      if (!r.ok) throw new Error('audio 404 ' + f);
      this.raw[f] = await r.arrayBuffer();
    }));
    await Promise.all(ALL.map(async f => {
      if (this.buffers[f]) return;
      const copy = this.raw[f].slice(0);
      this.buffers[f] = await this.ctx.decodeAudioData(copy);
    }));
  }

  setVolume(v) {
    this.volume = clamp(v, 0, 1);
    localStorage.setItem(VOL_KEY, String(this.volume));
    if (this.volume > 0 && this.muted) this.setMuted(false);
    else this._applyGain();
    this._syncHint();
  }

  setMuted(m) {
    this.muted = !!m;
    localStorage.setItem(MUTE_KEY, this.muted ? '1' : '0');
    this._applyGain();
    this._syncHint();
  }

  toggleMute() { this.setMuted(!this.muted); }

  _applyGain() {
    if (!this.master) return;
    const now = this.ctx.currentTime;
    this.master.gain.cancelScheduledValues(now);
    this.master.gain.linearRampToValueAtTime(this.muted ? 0 : this.volume, now + 0.05);
  }

  bindControls({ muteBtn, slider, hint } = {}) {
    this.ui = { muteBtn, slider, hint };
    if (slider) {
      slider.value = String(Math.round(this.volume * 100));
      slider.title = 'Volume';
      slider.setAttribute('aria-label', 'Volume');
      slider.oninput = () => this.setVolume(Number(slider.value) / 100);
    }
    if (muteBtn) {
      muteBtn.onclick = ev => { ev.stopPropagation(); this.unlock(); this.toggleMute(); };
      muteBtn.addEventListener('pointerdown', ev => ev.stopPropagation());
    }
    this._syncHint();
  }

  _syncHint() {
    const { muteBtn, slider, hint } = this.ui || {};
    if (muteBtn) {
      const on = this.unlocked && !this.muted && this.volume > 0;
      muteBtn.classList.toggle('off', !on);
      muteBtn.title = on ? 'Mute' : 'Unmute';
      muteBtn.setAttribute('aria-label', on ? 'Mute' : 'Unmute');
      muteBtn.setAttribute('aria-pressed', on ? 'false' : 'true');
    }
    if (slider) slider.value = String(Math.round(this.volume * 100));
    if (hint) hint.hidden = this.unlocked;
  }

  /** 0..1 gain from world-pixel position to camera centre. */
  spatialize(x, y, cam, maxDist = 200) {
    if (x == null || y == null || !cam) return 1;
    const d = Math.hypot(x - cam.x, y - cam.y);
    const t = Math.max(0, 1 - d / maxDist);
    return t * t;
  }

  play(name, { x, y, cam, vol = 1, rate = 1 } = {}) {
    if (!this.unlocked || !this.ready || this.muted || this.volume <= 0) return;
    const file = Array.isArray(FILES[name])
      ? FILES[name][Math.floor(Math.random() * FILES[name].length)]
      : (FILES[name] || name);
    const buf = this.buffers[file];
    if (!buf) return;
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    src.playbackRate.value = rate;
    const g = this.ctx.createGain();
    const spatial = this.spatialize(x, y, cam);
    g.gain.value = vol * spatial;
    src.connect(g).connect(this.master);
    try { src.start(); } catch {}
  }

  setLoop(name, on, gain) {
    if (!this.unlocked || !this.ready) return;
    const file = FILES[name] || name;
    const buf = this.buffers[file];
    if (!buf) return;
    let loop = this.loops.get(name);
    const now = this.ctx.currentTime;
    if (on && gain > 0.01) {
      if (!loop) {
        const src = this.ctx.createBufferSource();
        src.buffer = buf; src.loop = true;
        const g = this.ctx.createGain();
        g.gain.value = 0;
        src.connect(g).connect(this.master);
        try { src.start(); } catch {}
        loop = { src, gain: g };
        this.loops.set(name, loop);
      }
      loop.gain.gain.cancelScheduledValues(now);
      loop.gain.gain.linearRampToValueAtTime(gain, now + 0.4);
    } else if (loop) {
      loop.gain.gain.cancelScheduledValues(now);
      loop.gain.gain.linearRampToValueAtTime(0, now + 0.5);
    }
  }

  update({ cam, night, actors = [], fires = [], now = performance.now() } = {}) {
    if (!this.unlocked || !this.ready) return;
    this.setLoop('wind', true, night ? 0.12 : 0.32);
    this.setLoop('crickets', !!night, night ? 0.5 : 0);
    this.setLoop('music', true, night ? 0.16 : 0.26);
    const riverG = this.spatialize(LAKE.x, LAKE.y, cam, 280) * 0.5;
    this.setLoop('river', riverG > 0.02, riverG);
    let fireG = 0;
    for (const f of fires) fireG = Math.max(fireG, this.spatialize(f.x, f.y, cam, 150));
    this.setLoop('campfire', fireG > 0.02, fireG * 0.85);

    for (const a of actors) {
      if (a.moving) {
        const prev = this.lastStep.get(a.name) || 0;
        if (now - prev > 300) {
          this.lastStep.set(a.name, now);
          this.play('step', {
            x: a.px + 8, y: a.py + 14, cam,
            vol: a.name === 'Bosse' ? 0.55 : 0.32,
            rate: 0.92 + Math.random() * 0.16,
          });
        }
      }
      if (a.state === 'work') {
        const prev = this.lastWork.get(a.name) || 0;
        if (now - prev > 420) {
          this.lastWork.set(a.name, now);
          const kind = a.action === 'mine_stone' ? 'pickaxe' : 'axe';
          this.play(kind, { x: a.px + 8, y: a.py + 8, cam, vol: 0.7, rate: 0.95 + Math.random() * 0.1 });
        }
      }
    }
    if (!night && now > this.nextBird) {
      this.nextBird = now + 4500 + Math.random() * 8000;
      this.play('bird', {
        x: cam.x + (Math.random() - .5) * 220,
        y: cam.y + (Math.random() - .5) * 140,
        cam, vol: 0.45, rate: 0.88 + Math.random() * 0.28,
      });
    }
  }
}

function clamp(n, a, b) { return Math.max(a, Math.min(b, n)); }

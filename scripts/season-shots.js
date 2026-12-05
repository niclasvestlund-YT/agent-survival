// Winter ending screenshots: a death with eulogy, and a survived winter with score.
// OUT_DIR=docs/screenshots node scripts/season-shots.js
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { chromium } from 'playwright';
import { createWorld, tick, ensureState } from '../src/sim.js';
import { teachSkill } from '../src/world.js';
import { WINTER_START } from '../src/winter.js';
process.env.LLM_DISABLED = '1';
const root = process.cwd(),
  out = path.resolve(process.env.OUT_DIR || 'shots-art');
fs.mkdirSync(out, { recursive: true });
async function season(survive) {
  const w = ensureState(createWorld(3));
  await teachSkill(w, { text: 'Pickpocket: walk to lake, steal from Viktor x2, return home' });
  w.skills[0].uses = 4;
  w.skills[0].grumbled = true;
  ensureState(w);
  w.title = { path: 'thief', title: 'Bosse the Thief' };
  w.tick = WINTER_START - 2;
  Object.assign(w.cabin.storage, survive ? { wood: 20, food: 20 } : { wood: 0, food: 0, fish: 0 });
  w.cabin.walls = survive ? 3 : 0;
  const b = w.actors[0];
  Object.assign(b, { hp: survive ? 100 : 30, hunger: 10, energy: 90, action: null, plan: [{ type: 'wait' }] });
  for (let i = 0; i < 3 * 144 + 6 && !w.season; i++) {
    tick(w, 1);
    if (survive) { Object.assign(w.cabin.storage, { wood: Math.max(w.cabin.storage.wood, 12), food: Math.max(w.cabin.storage.food, 10) }); b.hunger = Math.min(b.hunger, 50); b.energy = Math.max(b.energy, 50); }
    else Object.assign(w.cabin.storage, { wood: 0, food: 0, fish: 0 });
  }
  w.lastReadTick = w.tick;
  return w;
}
const jobs = [['season-1-died', await season(false)], ['season-2-survived', await season(true)]];
const browser = await chromium.launch();
for (const [name, w] of jobs) {
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'season-shots-'));
  for (const n of ['src', 'web', 'node_modules']) fs.symlinkSync(path.join(root, n), path.join(temp, n), 'dir');
  fs.mkdirSync(path.join(temp, 'data'));
  w.lastSeen = Date.now();
  fs.writeFileSync(path.join(temp, 'data/world.json'), JSON.stringify(w));
  const srv = spawn(process.execPath, [path.join(root, 'src/server.js')], { cwd: temp, env: { ...process.env, PORT: '8811', TICK_MS: '99999999', LLM_DISABLED: '1' }, stdio: 'ignore' });
  try {
    await new Promise((r) => setTimeout(r, 1300));
    const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
    const errs = [];
    page.on('pageerror', (e) => errs.push(String(e)));
    await page.goto('http://localhost:8811/art.html', { waitUntil: 'networkidle' });
    await page.waitForTimeout(1200);
    await page.keyboard.press('Escape');
    await page.waitForTimeout(500);
    await page.screenshot({ path: path.join(out, name + '.png') });
    console.log(name, w.season.outcome, w.season.score, errs.join('|') || 'no errors');
    await page.close();
  } finally {
    srv.kill();
    fs.rmSync(temp, { recursive: true, force: true });
  }
}
await browser.close();

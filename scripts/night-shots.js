// Screenshot of the morning report after a night plan broke (wrong side) and one that held (fled).
// OUT_DIR=docs/screenshots node scripts/night-shots.js
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { chromium } from 'playwright';
import { createWorld, tick, ensureState } from '../src/sim.js';
import { setPlan } from '../src/world.js';
process.env.LLM_DISABLED = '1';
const root = process.cwd(),
  out = path.resolve(process.env.OUT_DIR || 'shots-art');
fs.mkdirSync(out, { recursive: true });
async function night(planText, raid, grudge) {
  const w = ensureState(createWorld(11));
  w.tick = 96;
  w.grudge = grudge;
  await setPlan(w, { text: planText });
  const b = w.actors[0];
  Object.assign(b, { x: 7, y: 16, action: null, plan: [], hunger: 10, energy: 90 });
  tick(w, 6);
  w.lastReadTick = w.tick - 2;
  w.lastReadSequence = 0;
  w.raidPlan = { tick: w.tick, raid: true, ...raid };
  w.cabin.storage.food = 6;
  w.cabin.storage.wood = 6;
  tick(w, 144 - 102 + 40);
  return w;
}
const jobs = [
  ['night-1-plan-broke', await night('guard north side, flee if Grim brings 3+', { side: 'east', size: 1 }, 0)],
  ['night-2-plan-held', await night('guard north side, flee if Grim brings 3+', { side: 'north', size: 3 }, 2)],
];
const browser = await chromium.launch();
for (const [name, w] of jobs) {
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'night-shots-'));
  for (const n of ['src', 'web', 'node_modules']) fs.symlinkSync(path.join(root, n), path.join(temp, n), 'dir');
  fs.mkdirSync(path.join(temp, 'data'));
  w.lastSeen = Date.now();
  fs.writeFileSync(path.join(temp, 'data/world.json'), JSON.stringify(w));
  const srv = spawn(process.execPath, [path.join(root, 'src/server.js')], {
    cwd: temp,
    env: { ...process.env, PORT: '8807', TICK_MS: '99999999', LLM_DISABLED: '1' },
    stdio: 'ignore',
  });
  try {
    await new Promise((r) => setTimeout(r, 1300));
    const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
    const errs = [];
    page.on('pageerror', (e) => errs.push(String(e)));
    await page.goto('http://localhost:8807/art.html', { waitUntil: 'networkidle' });
    await page.waitForTimeout(1500);
    await page.screenshot({ path: path.join(out, name + '.png') });
    console.log(name, w.lastVerdict?.text, errs.join('|') || 'no errors');
    await page.close();
  } finally {
    srv.kill();
    fs.rmSync(temp, { recursive: true, force: true });
  }
}
await browser.close();

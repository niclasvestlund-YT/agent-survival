// Replays the playtest2 sequence for SEED/ANSWER, snapshots the world at key moments and screenshots
// both renderers (art = default page, classic = /classic.html) at 1280x800 with the REAL server.
// SEED=3 ANSWER=1 OUT_DIR=shots-art node scripts/final-shots.js
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { chromium } from 'playwright';
import { createWorld, tick } from '../src/sim.js';
import { order, readReport } from '../src/world.js';
process.env.LLM_DISABLED = '1';
const seed = Number(process.env.SEED || 3),
  answer = process.env.ANSWER !== '0',
  root = process.cwd(),
  out = path.resolve(process.env.OUT_DIR || 'shots-art');
fs.mkdirSync(out, { recursive: true });
const w = createWorld(seed),
  snaps = {},
  snap = (n) => (snaps[n] = JSON.parse(JSON.stringify(w)));
const cabinRaider = () => w.actors.some((a) => a.raiding && a.action?.type === 'walk_to');
function advance(target, watchRaid) {
  while (w.tick < target) {
    tick(w);
    if (watchRaid && !snaps.raid && cabinRaider() && w.tick % 144 >= 120) snap('raid');
  }
}
await order(w, 'hugg ved och bygg en mur, men lita inte på killen vid sjön');
snap('start');
await readReport(w);
if (answer) await order(w, 'handla med Mira');
advance(192, true);
snap('away');
await readReport(w);
if (answer) await order(w, 'prata med Sten');
advance(336, true);
await readReport(w);
if (answer) {
  for (const t of ['prata med Viktor', 'fiska', 'bryt sten']) await order(w, t);
}
advance(479, true);
await readReport(w);
advance(480);
snap('caravan');
if (!snaps.raid) {
  const w2 = snaps.away;
  snaps.raid = w2;
}
const browser = await chromium.launch({ headless: true, args: ['--no-sandbox'] });
const jobs = [
  ['art-1-dag', 'start', '/art.html?demo=day&zoom=4', '', true],
  ['art-2-rapport', 'away', '/art.html', '', false],
  ['art-3-karavan', 'caravan', '/art.html', '', false],
  ['art-4-natt-rad', 'raid', '/art.html?demo=night&zoom=3&focus=cabin', '', false],
  ['classic-1-rapport', 'away', '/classic.html', '', false],
  ['classic-2-karavan', 'caravan', '/classic.html', '', false],
];
for (const [name, sn, url, _, type] of jobs) {
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'final-shots-'));
  for (const n of ['src', 'web', 'vendor', 'node_modules'])
    fs.symlinkSync(path.join(root, n), path.join(temp, n), 'dir');
  fs.mkdirSync(path.join(temp, 'data'));
  const ws = snaps[sn];
  ws.lastSeen = Date.now();
  fs.writeFileSync(path.join(temp, 'data/world.json'), JSON.stringify(ws));
  const srv = spawn(process.execPath, [path.join(root, 'src/server.js')], {
    cwd: temp,
    env: { ...process.env, PORT: '8803', TICK_MS: '99999999', LLM_DISABLED: '1' },
    stdio: 'ignore',
  });
  try {
    await new Promise((r) => setTimeout(r, 1300));
    const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
    const errs = [];
    page.on('pageerror', (e) => errs.push(String(e)));
    // a read marks events read: keep lastReadTick behind the snapshot so away/caravan report has content
    await page.goto('http://localhost:8803' + url, { waitUntil: 'networkidle' });
    if (type) {
      await page.fill('#words', 'hugg ved och bygg en mur, men lita inte på killen vid sjön');
      await page.click('#say button, #order button');
      await page.waitForTimeout(900);
    }
    await page.waitForTimeout(2500);
    await page.screenshot({ path: path.join(out, name + '.png') });
    console.log(name, sn, 'tick', ws.tick, errs.join('|'));
    await page.close();
  } finally {
    srv.kill();
    await new Promise((r) => setTimeout(r, 300));
    fs.rmSync(temp, { recursive: true, force: true });
  }
}
await browser.close();

// SEED=1 STEPS=24,276,60 OUT_DIR=shots node scripts/shots.js
// Or: node scripts/shots.js --seed 1 --steps 24,276,60
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { chromium } from 'playwright';
import { createWorld, tick } from '../src/sim.js';
import { order, save } from '../src/world.js';
process.env.LLM_DISABLED = '1';
const args = process.argv.slice(2),
  option = (name, fallback) => {
    let i = args.indexOf(`--${name}`);
    return i >= 0 ? args[i + 1] : fallback;
  };
const seed = Number(option('seed', process.env.SEED || '1')),
  steps = option('steps', process.env.STEPS || '24,276,60')
    .split(/[ ,]+/)
    .map(Number),
  out = path.resolve(option('out', process.env.OUT_DIR || 'shots'));
if (!Number.isFinite(seed) || steps.length !== 3 || steps.some((n) => !Number.isInteger(n) || n < 0))
  throw Error('Provide a numeric seed and three nonnegative step counts (world, away, raid).');
async function base() {
  let w = createWorld(seed);
  w.lastReadTick = w.tick;
  await order(w, "gather wood and build a wall, but don't trust Viktor and never go out at night");
  await order(w, 'go fish at the lake and trade fish for stone with Viktor');
  return w;
}
const states = {};
{
  let w = await base();
  tick(w, steps[0]);
  states['01-world'] = { w, q: '?demo=world&mock=1' };
}
{
  let w = await base();
  tick(w, 60);
  await order(w, 'guard the cabin tonight');
  w.lastReadTick = w.tick;
  tick(w, steps[1]);
  states['02-away-report'] = { w, q: '?demo=away&mock=1' };
}
{
  let w = await base();
  tick(w, 60);
  await order(w, 'guard the cabin tonight');
  tick(w, steps[2]);
  while (!w.events.some((e) => e.kind === 'raid') && w.tick < 500) tick(w, 1);
  while (!(w.tick % 144 < 36 || w.tick % 144 >= 120)) tick(w, 1);
  states['03-night-raid'] = { w, q: '?demo=night&mock=1' };
}
const root = process.cwd(),
  temp = fs.mkdtempSync(path.join(os.tmpdir(), 'survival-shots-'));
for (const name of ['src', 'web', 'vendor', 'node_modules'])
  fs.symlinkSync(path.join(root, name), path.join(temp, name), 'dir');
fs.mkdirSync(path.join(temp, 'data'));
fs.mkdirSync(out, { recursive: true });
process.chdir(temp);
const browser = await chromium.launch({ headless: true, args: ['--no-sandbox'] });
try {
  for (const [name, { w, q }] of Object.entries(states).filter(
    ([n]) => !process.env.ONLY || n === process.env.ONLY,
  )) {
    save(w);
    const srv = spawn(process.execPath, [path.join(root, 'src/server.js')], {
      cwd: temp,
      env: { ...process.env, PORT: '8797', TICK_MS: '99999999' },
      stdio: 'ignore',
    });
    try {
      await new Promise((r) => setTimeout(r, 1200));
      const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
      await page.goto('http://localhost:8797/' + q, { waitUntil: 'networkidle' });
      await page.waitForTimeout(1200);
      await page.screenshot({ path: path.join(out, `${name}.png`) });
      await page.close();
    } finally {
      srv.kill();
      await new Promise((r) => srv.once('exit', r));
    }
  }
} finally {
  await browser.close();
  process.chdir(root);
  fs.rmSync(temp, { recursive: true, force: true });
}

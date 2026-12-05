// Real (non-mock) screenshots: replays the seed-2 offline playtest to three moments.
// Configure SEED, ANSWER, SHOT_PLAN (JSON), and SHOT_DIR through the environment.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { chromium } from 'playwright';
import { createWorld, tick } from '../src/sim.js';
import { order, readReport, save } from '../src/world.js';
process.env.LLM_DISABLED = '1';
const seed = Number(process.env.SEED || 2),
  root = process.cwd();
const at = (d, h) => (d - 1) * 144 + h * 6;
async function replay(stop, { lastRead } = {}) {
  const w = createWorld(seed);
  const script = [
    [at(1, 8), 'order', 'talk to Sten'],
    [at(1, 13), 'order', 'talk to Sten'],
    [at(1, 18), 'read'],
    [at(1, 18), 'order', 'gather wood and build a wall'],
    [at(2, 8), 'read'],
    [at(2, 8), 'order', 'fish and trade fish for stone with Viktor'],
    [at(3, 8), 'read'],
    [at(3, 8), 'order', 'gather wood'],
    [at(3, 20), 'read'],
    [at(4, 8), 'read'],
  ];
  for (const [t, kind, text] of script) {
    if (t > stop) break;
    if (t > w.tick) tick(w, t - w.tick);
    if (kind === 'order') await order(w, text);
    else if (t < stop || lastRead === undefined) await readReport(w);
  }
  if (stop > w.tick) tick(w, stop - w.tick);
  if (lastRead !== undefined) w.lastReadTick = lastRead;
  return w;
}
const defaults = [
  { name: '01-world', w: await replay(at(1, 12)), q: '?demo=world', order: 'gather wood and build a wall' },
  { name: '02-away-report', w: await replay(at(3, 8), { lastRead: at(2, 8) }), q: '' },
  { name: '03-night-raid', w: await replay(at(4, 3)), q: '?demo=night' },
];
const plan = process.env.SHOT_PLAN ? JSON.parse(process.env.SHOT_PLAN) : null;
if (plan && !Array.isArray(plan)) throw new Error('SHOT_PLAN must be a JSON array');
const shots = plan
  ? await Promise.all(
      plan.map(async (item) => ({
        name: item.name,
        w: await replay(Number(item.stop), { lastRead: item.lastRead }),
        q: item.query || '',
        order: item.orderText || process.env.ANSWER,
      })),
    )
  : defaults;
const output = path.resolve(process.env.SHOT_DIR || path.join(root, 'shots'));
fs.mkdirSync(output, { recursive: true });
const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'survival-shots-'));
for (const n of ['src', 'web', 'vendor', 'node_modules'])
  fs.symlinkSync(path.join(root, n), path.join(temp, n), 'dir');
fs.mkdirSync(path.join(temp, 'data'));
const browser = await chromium.launch({ headless: true, args: ['--no-sandbox'] });
try {
  for (const s of shots) {
    process.chdir(temp);
    save(s.w);
    process.chdir(root);
    const srv = spawn(process.execPath, [path.join(root, 'src/server.js')], {
      cwd: temp,
      env: { ...process.env, PORT: '8798', TICK_MS: '99999999' },
      stdio: 'ignore',
    });
    try {
      await new Promise((r) => setTimeout(r, 1300));
      const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
      await page.goto('http://localhost:8798/' + s.q, { waitUntil: 'networkidle' });
      if (s.order) {
        await page.fill('#words', s.order);
        await page.click('#order button[type=submit], #order button');
        await page.waitForTimeout(800);
      }
      await page.waitForTimeout(1200);
      await page.screenshot({ path: path.join(output, s.name + '.png') });
      await page.close();
    } finally {
      srv.kill();
      await new Promise((r) => setTimeout(r, 400));
    }
  }
} finally {
  await browser.close();
  fs.rmSync(temp, { recursive: true, force: true });
}

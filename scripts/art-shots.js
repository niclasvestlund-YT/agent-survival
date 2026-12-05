// Screenshots of the pixel-art renderer (/art.html) against a COPY of a saved world.
// WORLD=path/to/world.json PORT=8789 node scripts/art-shots.js
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { chromium } from 'playwright';
const root = process.cwd(),
  port = process.env.PORT || '8789',
  out = path.resolve(process.env.OUT_DIR || 'docs/screenshots');
const src = process.env.WORLD || 'data/world.sample.json';
const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'art-shots-'));
for (const n of ['src', 'web', 'vendor', 'node_modules'])
  fs.symlinkSync(path.join(root, n), path.join(temp, n), 'dir');
fs.mkdirSync(path.join(temp, 'data'));
fs.copyFileSync(src, path.join(temp, 'data/world.json'));
fs.mkdirSync(out, { recursive: true });
const srv = spawn(process.execPath, [path.join(root, 'src/server.js')], {
  cwd: temp,
  env: { ...process.env, PORT: port, TICK_MS: '99999999', LLM_DISABLED: '1' },
  stdio: 'inherit',
});
await new Promise((r) => setTimeout(r, 1200));
const browser = await chromium.launch({ headless: true, args: ['--no-sandbox'] });
const shots = (process.env.SHOTS || 'day,night,closeup').split(',');
const Q = {
  day: '?demo=day',
  night: '?demo=night',
  closeup:
    '?demo=day&zoom=5&say=' +
    encodeURIComponent(
      process.env.SAY || 'Jag hugger ved först. Viktor får vänta – han betalar först eller inte alls.',
    ),
  map: '?demo=day&zoom=1',
  town: '?demo=day&focus=town',
  lake: '?demo=day&focus=lake',
  mountain: '?demo=day&focus=mountain',
  forest: '?demo=day&focus=forest',
  nightcabin: '?demo=night&zoom=4',
};
try {
  for (const s of shots) {
    const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
    const errs = [];
    page.on('console', (m) => {
      if (m.type() === 'error' || m.type() === 'warning') errs.push(m.text());
    });
    page.on('pageerror', (e) => errs.push(String(e)));
    await page.goto(`http://localhost:${port}/art.html${Q[s] || s}`, { waitUntil: 'networkidle' });
    await page.waitForTimeout(2500);
    const fps = await page.evaluate(() => window.__art?.fps?.() ?? -1);
    await page.screenshot({ path: path.join(out, `${s}.png`) });
    console.log(s, 'fps', Math.round(fps), errs.join(' | '));
    await page.close();
  }
} finally {
  await browser.close();
  srv.kill();
}

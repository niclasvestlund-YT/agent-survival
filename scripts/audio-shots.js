// Screenshots of audio/juice effects against a COPY of a saved world.
// WORLD=path/to/world.json PORT=8790 node scripts/audio-shots.js
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import { spawn } from 'node:child_process'; import { chromium } from 'playwright';
const root = process.cwd(), port = process.env.PORT || '8790', out = path.resolve(process.env.OUT_DIR || 'shots-audio');
const src = process.env.WORLD || 'data/world.json';
const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'audio-shots-'));
for (const n of ['src', 'web', 'vendor', 'node_modules']) fs.symlinkSync(path.join(root, n), path.join(temp, n), 'dir');
fs.mkdirSync(path.join(temp, 'data')); fs.copyFileSync(src, path.join(temp, 'data/world.json')); fs.mkdirSync(out, { recursive: true });
const srv = spawn(process.execPath, [path.join(root, 'src/server.js')], { cwd: temp, env: { ...process.env, PORT: port, TICK_MS: '99999999', LLM_DISABLED: '1' }, stdio: 'inherit' });
await new Promise(r => setTimeout(r, 1500));
const browser = await chromium.launch({ headless: true, args: ['--no-sandbox', '--autoplay-policy=no-user-gesture-required'] });

async function open(pathQuery) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  const errs = [], failed = [];
  page.on('console', m => { if (m.type() === 'error' || m.type() === 'warning') errs.push(`[${m.type()}] ${m.text()}`); });
  page.on('pageerror', e => errs.push('[pageerror] ' + e));
  page.on('requestfailed', r => failed.push(r.url() + ' ' + (r.failure()?.errorText || '')));
  await page.goto(`http://localhost:${port}/art.html${pathQuery}`, { waitUntil: 'networkidle' });
  await page.waitForTimeout(1800);
  return { page, errs, failed };
}

async function unlockAndJuice(page, also) {
  await page.mouse.click(640, 420);
  await page.evaluate(async () => { await window.__art?.audio?.unlock(); });
  await page.waitForTimeout(200);
  if (also) await page.evaluate(() => window.__art?.showcase?.());
  // Catch the burst mid-animation (floaters ~1.15s, flash fades in ~0.4s)
  if (also) await page.waitForTimeout(280);
  else await page.waitForTimeout(150);
}

async function fpsOf(page) {
  return page.evaluate(() => window.__art?.fps?.() ?? -1);
}

try {
  // 1. Day close-up with floaters, flash, sparkles, dust, volume slider, urgent thread
  {
    const { page, errs, failed } = await open('?demo=juice&zoom=4');
    await unlockAndJuice(page, true);
    await page.screenshot({ path: path.join(out, 'juice-effects.png') });
    await page.waitForTimeout(800);
    const fps = await fpsOf(page);
    console.log('juice-effects fps', Math.round(fps), 'errs', errs.join(' | ') || 'none', 'failed', failed.join(' | ') || 'none');
    await page.close();
  }
  // 2. Night campfire (ambience + juice burst)
  {
    const { page, errs, failed } = await open('?demo=juice&light=night&zoom=4');
    // light=night may be overridden by demo=juice forcing day — open a dedicated night URL then showcase
    await page.goto(`http://localhost:${port}/art.html?demo=night&zoom=4`, { waitUntil: 'networkidle' });
    await page.waitForTimeout(1500);
    await unlockAndJuice(page, true);
    await page.screenshot({ path: path.join(out, 'juice-night.png') });
    await page.waitForTimeout(800);
    const fps = await fpsOf(page);
    console.log('juice-night fps', Math.round(fps), 'errs', errs.join(' | ') || 'none', 'failed', failed.join(' | ') || 'none');
    await page.close();
  }
  // 3. Report dialog + paper cue (visual)
  {
    const { page, errs, failed } = await open('?demo=away');
    await page.mouse.click(640, 420);
    await page.evaluate(async () => { await window.__art?.audio?.unlock(); });
    await page.waitForTimeout(400);
    const fps = await fpsOf(page);
    await page.screenshot({ path: path.join(out, 'juice-report.png') });
    console.log('juice-report fps', Math.round(fps), 'errs', errs.join(' | ') || 'none', 'failed', failed.join(' | ') || 'none');
    await page.close();
  }
  // 4. Wider day shot so the volume control and hint-gone HUD are visible
  {
    const { page, errs, failed } = await open('?demo=day');
    await unlockAndJuice(page, true);
    await page.screenshot({ path: path.join(out, 'juice-hud.png') });
    await page.waitForTimeout(800);
    const fps = await fpsOf(page);
    console.log('juice-hud fps', Math.round(fps), 'errs', errs.join(' | ') || 'none', 'failed', failed.join(' | ') || 'none');
    await page.close();
  }
} finally { await browser.close(); srv.kill(); }

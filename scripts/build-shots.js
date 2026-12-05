// Drives the real UI: picks Wall/Trap/Field, hovers (ghost), clicks to place, screenshots the result.
// OUT_DIR=docs/screenshots node scripts/build-shots.js
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { chromium } from 'playwright';
import { createWorld, tick, ensureState } from '../src/sim.js';
process.env.LLM_DISABLED = '1';
const root = process.cwd(),
  out = path.resolve(process.env.OUT_DIR || 'shots-art');
fs.mkdirSync(out, { recursive: true });
const w = ensureState(createWorld(4));
tick(w, 50);
Object.assign(w.actors[0], { x: 7, y: 17, action: null, plan: [] });
w.cabin.storage.wood = 20;
w.cabin.storage.stone = 4;
const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'build-shots-'));
for (const n of ['src', 'web', 'node_modules']) fs.symlinkSync(path.join(root, n), path.join(temp, n), 'dir');
fs.mkdirSync(path.join(temp, 'data'));
w.lastSeen = Date.now();
fs.writeFileSync(path.join(temp, 'data/world.json'), JSON.stringify(w));
const srv = spawn(process.execPath, [path.join(root, 'src/server.js')], {
  cwd: temp,
  env: { ...process.env, PORT: '8809', TICK_MS: '99999999', LLM_DISABLED: '1' },
  stdio: 'ignore',
});
const browser = await chromium.launch();
try {
  await new Promise((r) => setTimeout(r, 1300));
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  const errs = [];
  page.on('pageerror', (e) => errs.push(String(e)));
  page.on('console', (m) => m.type() === 'error' && errs.push(m.text()));
  await page.goto('http://localhost:8809/art.html?zoom=3&focus=cabin', { waitUntil: 'networkidle' });
  await page.waitForTimeout(3500);
  await page.keyboard.press('Escape');
  const at = (tx, ty) => page.evaluate(([x, y]) => { const s = window.__R.screenOf(x * 16 + 8, y * 16 + 8); return [s.x, s.y]; }, [tx, ty]);
  let cur = null;
  const click = async (tool, tx, ty, hoverOnly) => {
    if (cur !== tool) await page.click(`#buildBar [data-tool="${tool}"]`);
    cur = tool;
    const [sx, sy] = await at(tx, ty);
    await page.mouse.move(sx, sy);
    await page.waitForTimeout(350);
    if (!hoverOnly) { await page.mouse.down(); await page.mouse.up(); await page.waitForTimeout(500); }
    return page.textContent('#buildHint');
  };
  console.log('screen', await at(10, 14), await page.evaluate(() => [window.__R.dpr, window.__R.Z, JSON.stringify(window.__R.camPx)]));
  for (const ty of [14, 15, 12]) console.log('wall', await click('wall', 10, ty));
  console.log('trap', await click('trap', 11, 17));
  console.log('field', await click('field', 4, 17));
  console.log('bad tile hover:', await click('wall', 7, 14, true));
  await page.mouse.move(400, 300);
  await page.screenshot({ path: path.join(out, 'build-1-placed.png') });
  console.log('banner display', await page.evaluate(() => [...document.querySelectorAll('#dilemmaBanner,#quest')].map((e) => e.id + ':' + getComputedStyle(e).display + ':' + e.hidden)));
  const st = await (await fetch('http://localhost:8809/api/state')).json();
  console.log('walls', st.build.walls.length, 'traps', st.build.traps.length, 'fields', st.build.fields.length, 'wood left', st.cabin.storage.wood, 'usage', st.usage.left);
  console.log('errors:', errs.join('|') || 'none');
} finally {
  await browser.close();
  srv.kill();
  fs.rmSync(temp, { recursive: true, force: true });
}

// What a brand-new player sees in the first minute. OUT_DIR=docs/screenshots node scripts/first-minute-shots.js
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { chromium } from 'playwright';
const root = process.cwd(), out = path.resolve(process.env.OUT_DIR || 'shots-art');
fs.mkdirSync(out, { recursive: true });
const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'first-min-'));
for (const n of ['src', 'web', 'node_modules']) fs.symlinkSync(path.join(root, n), path.join(temp, n), 'dir');
const srv = spawn(process.execPath, [path.join(root, 'src/server.js')], { cwd: temp, env: { ...process.env, PORT: '8812', FIRST_TICK_MS: '99999999', LLM_DISABLED: '1' }, stdio: 'ignore' });
const browser = await chromium.launch();
try {
  await new Promise((r) => setTimeout(r, 1300));
  for (const [name, vp] of [['first-minute', { width: 1280, height: 800 }], ['first-minute-mobile', { width: 390, height: 800 }]]) {
    const page = await browser.newPage({ viewport: vp });
    await page.goto('http://localhost:8812/art.html?demo=none', { waitUntil: 'networkidle' });
    await page.waitForTimeout(1500);
    if (await page.$('#away[open]')) await page.keyboard.press('Escape');
    await page.screenshot({ path: path.join(out, name + '.png') });
    await page.close();
  }
} finally { srv.kill(); await browser.close(); fs.rmSync(temp, { recursive: true, force: true }); }

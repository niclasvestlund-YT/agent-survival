// Builds a world where Bosse has learned skills (one thief skill), then screenshots the HUD + away report.
// OUT_DIR=docs/screenshots node scripts/skill-shots.js
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { chromium } from 'playwright';
import { createWorld, tick, ensureState, useSkillNow } from '../src/sim.js';
import { teachSkill, order } from '../src/world.js';
process.env.LLM_DISABLED = '1';
const root = process.cwd(),
  out = path.resolve(process.env.OUT_DIR || 'shots-art');
fs.mkdirSync(out, { recursive: true });
const w = ensureState(createWorld(7));
tick(w, 40);
await teachSkill(w, { text: 'Lake fishing: when food < 3 and it is day, walk to lake, fish x3, return' });
await teachSkill(w, { text: 'Pickpocket: walk to lake, steal from Viktor x2, return home' });
w.skills.find((s) => s.name === 'Pickpocket').grumbled = true;
tick(w, 200);
for (let i = 0; i < 3; i++) {
  w.actors[0].plan = [];
  useSkillNow(w, 'Pickpocket');
  tick(w, 70);
}
w.lastReadTick = Math.max(0, w.tick - 150);
w.lastReadSequence = 0;
await order(w, 'chop wood');
await order(w, 'build a wall');
ensureState(w);
console.log('title', w.title?.title, 'skills', w.skills.map((s) => `${s.name} L${s.level} x${s.uses}`).join(' | '));
console.log(w.events.filter((e) => ['skill', 'theft', 'consequence'].includes(e.kind)).slice(-8).map((e) => e.text).join('\n'));
const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'skill-shots-'));
for (const n of ['src', 'web', 'node_modules']) fs.symlinkSync(path.join(root, n), path.join(temp, n), 'dir');
fs.mkdirSync(path.join(temp, 'data'));
w.lastSeen = Date.now();
fs.writeFileSync(path.join(temp, 'data/world.json'), JSON.stringify(w));
const srv = spawn(process.execPath, [path.join(root, 'src/server.js')], {
  cwd: temp,
  env: { ...process.env, PORT: '8805', TICK_MS: '99999999', LLM_DISABLED: '1' },
  stdio: 'ignore',
});
const browser = await chromium.launch();
try {
  await new Promise((r) => setTimeout(r, 1300));
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  const errs = [];
  page.on('pageerror', (e) => errs.push(String(e)));
  page.on('console', (m) => m.type() === 'error' && errs.push(m.text()));
  await page.goto('http://localhost:8805/art.html', { waitUntil: 'networkidle' });
  await page.waitForTimeout(1500);
  await page.screenshot({ path: path.join(out, 'skills-1-report.png') });
  await page.keyboard.press('Escape');
  if (await page.$('#skills.collapsed')) await page.click('#skillsToggle');
  await page.waitForTimeout(500);
  await page.screenshot({ path: path.join(out, 'skills-2-hud.png') });
  const m = await browser.newPage({ viewport: { width: 390, height: 844 } });
  await m.goto('http://localhost:8805/art.html', { waitUntil: 'networkidle' });
  await m.keyboard.press('Escape');
  await m.waitForTimeout(800);
  await m.screenshot({ path: path.join(out, 'skills-3-mobile.png') });
  console.log('errors:', errs.join('|') || 'none');
} finally {
  await browser.close();
  srv.kill();
  fs.rmSync(temp, { recursive: true, force: true });
}

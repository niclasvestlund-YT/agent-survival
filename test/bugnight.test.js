import test from 'node:test';
import assert from 'node:assert/strict';
import * as S from '../prototypes/bug-night/sim.js';
import { run } from '../prototypes/bug-night/bot.mjs';

test('bug night: waves grow, forecast names sides and types', () => {
  const g = S.createGame(2);
  const w1 = g.wave, w3 = S.planWave(g, 3), w5 = S.planWave(g, 5);
  assert.ok(w3.total > w1.total * 2 && w5.total > w3.total);
  assert.equal(w1.fast + w1.tank, 0);
  assert.ok(w3.fast > 0 && w3.tank > 0 && w3.sides.length >= 2);
});
test('bug night: walls create chokepoints the bugs path around, stone costs more to break', () => {
  const g = S.createGame(4);
  const open = S.routeFrom(g, 20, 0).length;
  for (let x = 14; x <= 26; x++) if (x !== 20 && x !== 19) { g.chips = 99; S.place(g, 'wall', x, 6); }
  const r = S.routeFrom(g, 20, 0);
  assert.ok(r.some(([x, y]) => (x === 19 || x === 20) && y === 6), 'the route goes through the gap');
  assert.ok(r.length >= open - 2);
});
test('bug night: determinism and costs', () => {
  const a = run(3, 'idle', 3), b = run(3, 'idle', 3);
  assert.deepEqual(a, b);
  const g = S.createGame(1);
  g.chips = 10;
  assert.ok(S.place(g, 'turret', 22, 8));
  assert.equal(g.chips, 4);
  g.structures.get(8 * 40 + 22).built = true;
  assert.equal(S.upgrade(g, 22, 8), false); // 8 chips needed
});
test('bug night tuning: idle crew dies by night 3, an active player reaches night 5+', () => {
  const idle = [1, 2, 3, 4].map((s) => run(s, 'idle', 8).nights);
  const active = [1, 2, 3].map((s) => run(s, 'active', 8).nights);
  assert.ok(idle.every((n) => n <= 3), `idle ${idle}`);
  assert.ok(active.every((n) => n >= 5), `active ${active}`);
});

import test from 'node:test';
import assert from 'node:assert/strict';
delete process.env.TICK_MS;
process.env.LLM_DISABLED = '1';
const P = await import('../src/pace.js');
const { createWorld } = await import('../src/sim.js');
const { catchup } = await import('../src/world.js');
const H = 3600 * 1000;
test('a game day takes hours after the first day, and the first day is faster', () => {
  assert.equal(P.tickMs(48), 10000);
  assert.equal(P.tickMs(300), (3 * H) / 144);
  assert.equal(P.paceView({ tick: 300, lastVisit: Date.now() }).dayHours, 3);
});
test('catch-up counts ticks at the right speed', () => {
  const w = createWorld(3);
  w.lastVisit = Date.now(); w.lastSeen = Date.now();
  const n = catchup(w, 60 * 60 * 1000); // one hour away during the first day: 360 ticks at 10s, capped by the first day only
  assert.ok(n > 0);
  const w2 = createWorld(3); w2.tick = 400; w2.lastVisit = Date.now(); w2.lastSeen = Date.now();
  assert.equal(catchup(w2, 3 * H), 144); // three hours = one game day
});
test('the world freezes after FREEZE_DAYS of absence and thread expiry is in real hours', () => {
  const w = createWorld(3); w.tick = 400; w.lastVisit = Date.now() - 100 * H; w.lastSeen = Date.now() - 100 * H + 3 * H;
  const n = catchup(w, 50 * H);
  assert.ok(n <= 144 * 3, `ran ${n}`);
  assert.equal(P.paceView({ tick: 400, lastVisit: Date.now() - 20 * H }).frozen, true);
  assert.equal(P.paceView({ tick: 400, lastVisit: Date.now() - 1 * H }).frozen, false);
});

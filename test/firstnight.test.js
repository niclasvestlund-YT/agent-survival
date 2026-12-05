import test from 'node:test';
import assert from 'node:assert/strict';
process.env.LLM_DISABLED = '1';
delete process.env.FIRST_NIGHT;
const { createWorld, tick } = await import('../src/sim.js');
const { order, readReport } = await import('../src/world.js');

async function night(text, seed = 3) {
  const w = createWorld(seed);
  tick(w, 2);
  if (text) await order(w, text);
  while (w.tick < 193) tick(w, 1);
  return w;
}
const state = (w) => JSON.stringify([w.grudge, w.actors[0].rules.trust, w.cabin.storage.wood < 12, w.fn.branch]);

test('a new player starts short of food with Viktor at the gate and a visible warning', () => {
  const w = createWorld(3);
  assert.equal(w.cabin.storage.food, 2);
  assert.match(w.thread.text, /Mira.*scale runs light/);
  assert.equal(w.thread.options.length, 3);
  assert.ok(w.intro.length <= 2 && w.intro.every((l) => l.split(/\s+/).length <= 8));
});
test('ignore, trade and send away leave visibly different worlds by morning', async () => {
  const [ign, trade, away, count] = [await night(null), await night('trade with Viktor'), await night('send Viktor away'), await night('trade with Viktor and count the food')];
  assert.equal(new Set([state(ign), state(trade), state(away), state(count)]).size, 4);
  assert.equal(away.grudge, 1, 'sending Viktor away makes Grim hear about it');
  assert.equal(ign.grudge, 0);
  assert.ok(ign.events.some((e) => /took 1 wood as a fee/.test(e.text || '')));
  assert.ok(trade.events.some((e) => /handed over 3 food instead of 5 because you did not tell Bosse to count/.test(e.text || '')));
  assert.ok(count.events.some((e) => /caught Viktor 2 short/.test(e.text || '')));
});
test('the pitch order "don\'t trust the guy by the lake" resolves the Viktor card sensibly: deal, but count', async () => {
  const w = await night("chop wood and don't trust the guy by the lake");
  assert.equal(w.fn.branch, 'count');
  assert.equal(w.actors[0].rules.trust.viktor, 'low');
});
test('night 1 morning report: a decision traced line, an open thread, never "went to plan"', async () => {
  for (const text of [null, 'trade with Viktor', 'send Viktor away', 'trade with Viktor and count the food']) {
    const w = await night(text);
    const r = await readReport(w);
    assert.ok(r.lines.some((l) => l.kind === 'decision' || l.kind === 'theft' || /because/.test(l.text)), r.report);
    assert.ok(r.lines.some((l) => /Answer before/.test(l.text)), 'open thread: ' + r.report);
    assert.ok(!/went to plan|everything went/i.test(r.report));
  }
});

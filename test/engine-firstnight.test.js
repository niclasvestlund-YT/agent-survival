import test from 'node:test';
import assert from 'node:assert/strict';
process.env.LLM_DISABLED = '1';
const { createWorld, tick } = await import('../src/sim.js');
const { order } = await import('../src/world.js');

test('first night: a rule inside the answer is kept and confirmed (README pitch order)', async () => {
  const w = createWorld(7);
  assert.equal(w.thread.dilemmaId, 'fn_viktor');
  const r = await order(w, 'do not trust the guy by the lake');
  assert.equal(w.actors[0].rules.trust.viktor, 'low', 'trust rule kept');
  assert.match(r.reply, /won't trust Viktor/);
});
test('first night: every answer says what Bosse understood', async () => {
  for (const text of ['trade with Viktor', 'trade with Viktor and count the food', 'send Viktor away']) {
    const w = createWorld(7);
    const r = await order(w, text);
    assert.ok(r.reply && r.reply.length > 10, text);
    assert.notEqual(r.ok, false);
  }
});

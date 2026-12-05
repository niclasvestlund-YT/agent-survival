// Fast offline checks (no LLM, no network): `npm test`
import assert from 'node:assert/strict';
process.env.LLM_DISABLED = '1';
const { createWorld, tick, svText } = await import('../src/sim.js');
const { order, readReport } = await import('../src/world.js');
const fp = (w) =>
  JSON.stringify([
    w.tick,
    w.actors.map((a) => [a.name, a.x, a.y, a.hunger, a.energy, a.inventory]),
    w.cabin,
    w.events.length,
  ]);

// 1. determinism: same seed + same orders => same world
async function run(seed) {
  const w = createWorld(seed);
  await order(w, 'hugg ved och bygg en mur');
  tick(w, 300);
  return w;
}
assert.equal(fp(await run(3)), fp(await run(3)), 'simulation must be deterministic per seed');

// 2. caps: stacks never exceed the cabin cap
const w = await run(5);
tick(w, 400);
for (const [k, v] of Object.entries(w.cabin.storage)) assert.ok(v <= 30, `cabin ${k}=${v} exceeds cap`);

// 3. standing rules persist across orders
const w2 = createWorld(1);
await order(w2, 'lita inte på Viktor och gå aldrig ut på natten');
await order(w2, 'fiska');
assert.equal(w2.actors[0].rules.trust.viktor, 'low', 'trust rule must persist');
assert.ok(w2.actors[0].rules.curfew, 'curfew must persist');

// 4. caravan: displayed counts are capped; a well-stocked cabin gets the full outcome
const w3 = createWorld(3);
Object.assign(w3.cabin.storage, { food: 20, stone: 5, scrap: 2 });
tick(w3, 481 - w3.tick);
assert.equal(w3.goal.outcome, 'full');
assert.ok(w3.goal.goodsHave <= w3.goal.goodsNeeded && w3.goal.foodHave <= w3.goal.foodNeeded);
assert.ok(w3.goal.next, 'winter goal must start after the caravan');

// 5. report is factual and Swedish, and every line carries a reason
const r = await readReport(w3);
assert.ok(r.lines.length >= 1 && r.lines.length <= 6);
assert.ok(r.dramatic?.outcome === 'full');
assert.equal(svText('Mira found 3 food at the crate'), 'Mira found 3 food at the crate');
console.log('smoke ok');
// 6. the pitch order: "don't trust the guy by the lake" lowers trust in Viktor
{ const w = createWorld(2); const r = await order(w, 'hugg ved och bygg en mur, men lita inte på killen vid sjön'); assert.equal(r.rules.trust.viktor, 'low'); }
console.log('smoke ok (pitch order)');

// An unanswered thread stays open past one day (issue #19); a new card is dealt after it expires, at the next 08:00.
{ process.env.FIRST_NIGHT = '0'; const w = createWorld(11);
  assert.equal(w.thread?.kind, 'dilemma');
  const first = w.thread.id, created = w.thread.createdTick;
  tick(w, 200);
  assert.equal(w.thread?.id, first, 'unanswered thread survives a ~33-hour absence');
  tick(w, w.thread.expiresTick - w.tick + 1);
  assert.equal(w.thread, null);
  const toMorning = (48 - (w.tick % 144) + 144) % 144 || 144;
  tick(w, toMorning);
  assert.equal(w.thread?.kind, 'dilemma');
  assert.notEqual(w.thread.id, first);
  assert.ok(w.thread.createdTick > created);
}

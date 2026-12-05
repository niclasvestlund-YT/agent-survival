import test from 'node:test';
import assert from 'node:assert/strict';
process.env.LLM_DISABLED = '1';
const { createWorld, tick, ensureState } = await import('../src/sim.js');
const { setPlan, order } = await import('../src/world.js');
const N = await import('../src/nightplan.js');

test('parser: side and flee threshold from plain words', () => {
  assert.deepEqual(N.parseNightPlanText('guard north side, flee if Grim brings 3+'), { side: 'north', fleeAt: 3 });
  assert.deepEqual(N.parseNightPlanText('Tonight hold the east wall'), { side: 'east', fleeAt: null });
  assert.equal(N.parseNightPlanText('guard the south side and run if outnumbered').fleeAt, 2);
  assert.ok(N.looksLikeNightPlan('guard north side tonight, flee if Grim brings 3+'));
  assert.ok(!N.looksLikeNightPlan('guard the cabin tonight'), 'plain one-off guard order stays an order');
  assert.equal(N.validateNightPlan({ side: 'up', fleeAt: 3 }).ok, false);
});

// Runs one night with a forced raid; returns the world with the morning verdict written.
async function night({ plan, raid, grudge = 0, sten = false }) {
  const w = ensureState(createWorld(11));
  w.tick = 96;
  w.grudge = grudge;
  w.actors.find((a) => a.name === 'Sten').ally = sten;
  if (plan) {
    const r = await setPlan(w, { text: plan });
    assert.ok(r.ok, JSON.stringify(r));
  }
  const b = w.actors[0];
  b.x = 7; b.y = 16; b.action = null; b.plan = []; b.hunger = 10; b.energy = 90;
  tick(w, 6);
  w.raidPlan = raid ? { tick: w.tick, raid: true, ...raid } : { tick: w.tick, raid: false, side: 'east', size: 1 };
  w.cabin.storage.food = 6; w.cabin.storage.wood = 6;
  tick(w, 144 - 102 + 40); // through the night to dawn
  return w;
}
const verdict = (w) => w.events.filter((e) => e.kind === 'plan').pop();

test('plan holds: guarded the side the raiders came from', async () => {
  const w = await night({ plan: 'guard east side tonight, flee if 3+ come', raid: { side: 'east', size: 1 } });
  assert.match(verdict(w).text, /^Your plan held: Bosse guarded the east side/);
});
test('plan breaks: wrong side, says why', async () => {
  const w = await night({ plan: 'guard north side, flee if 3+ come', raid: { side: 'east', size: 1 } });
  const v = verdict(w);
  assert.match(v.text, /^Plan broke because the raiders came from the east but Bosse guarded the north side/);
  assert.match(v.because.what, /came from the east/);
});
test('plan holds by fleeing when outnumbered as ordered', async () => {
  const w = await night({ plan: 'guard north side, flee if Grim brings 3+', raid: { side: 'north', size: 3 }, grudge: 2 });
  assert.match(verdict(w).text, /^Your plan partly held: 3 raiders came from the north, so Bosse fled as ordered and was unharmed, but we lost/);
  assert.equal(w.lastVerdict.grade, 'partly');
  assert.equal(w.actors[0].hp, 100);
});
test('plan breaks when outnumbered with no flee rule', async () => {
  const w = await night({ plan: 'guard north side every night', raid: { side: 'north', size: 3 }, grudge: 2 });
  assert.match(verdict(w).text, /^Plan broke because 3 raiders outnumbered Bosse/);
  assert.ok(w.actors[0].hp < 100);
});
test('temperament: afraid of Grim flees early and the plan is reported as broken, honestly', async () => {
  const w = await night({ plan: 'guard north side, flee if 3+ come', raid: { side: 'north', size: 2 }, grudge: 1 });
  assert.match(verdict(w).text, /^Plan broke because Bosse is afraid of Grim: he ran from 2 raiders although your rule said flee at 3\+/);
  assert.equal(w.lastVerdict.grade, 'broke');
});
test('quiet night still gets a plain verdict', async () => {
  const w = await night({ plan: 'guard south side every night', raid: null });
  assert.match(verdict(w).text, /^Your plan held: Bosse watched the south side all night and nothing came/);
});
test('night plan via order() costs 3 usage and can be cancelled', async () => {
  const w = ensureState(createWorld(2));
  const before = w.usage.left;
  const r = await order(w, 'guard north side tonight, flee if Grim brings 3+');
  assert.equal(r.source, 'nightplan');
  assert.equal(w.usage.left, before - 3);
  assert.equal(w.nightPlan.fleeAt, 3);
  await order(w, 'cancel night plan');
  assert.equal(w.nightPlan, null);
});

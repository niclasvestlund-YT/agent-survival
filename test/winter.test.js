import test from 'node:test';
import assert from 'node:assert/strict';
process.env.LLM_DISABLED = '1';

const { createWorld, tick, ensureState } = await import('../src/sim.js');
const { order, newSeason } = await import('../src/world.js');
const Wt = await import('../src/winter.js');

const prepared = (seed = 3) => {
  const w = ensureState(createWorld(seed));
  w.tick = Wt.WINTER_START - 2;
  Object.assign(w.cabin.storage, { wood: 20, food: 20, fish: 0, stone: 3 });
  w.cabin.walls = 3;
  const b = w.actors[0];
  b.hunger = 10; b.energy = 90; b.action = null; b.plan = [{ type: 'wait' }];
  return w;
};
test('winter starts on the fixed day and says what the camp has', () => {
  const w = prepared();
  tick(w, 5);
  assert.ok(w.winter);
  const e = w.events.find((x) => x.what === 'winter began');
  assert.match(e.text, /^Winter has begun\. We have \d+ wood, \d+ food and wall level 3/);
});
test('a prepared camp survives winter with a score and a plain ending', () => {
  const w = prepared();
  for (let i = 0; i < Wt.WINTER_NIGHTS * 144 + 10; i++) {
    tick(w, 1);
    Object.assign(w.cabin.storage, { wood: Math.max(w.cabin.storage.wood, 12), food: Math.max(w.cabin.storage.food, 10) });
    w.actors[0].hunger = Math.min(w.actors[0].hunger, 50); w.actors[0].energy = Math.max(w.actors[0].energy, 50);
  }
  assert.equal(w.season.outcome, 'survived');
  assert.ok(w.season.score >= 100);
  assert.match(w.events.filter((e) => e.kind === 'winter').pop().text, /survived the winter with a score of/);
});
test('an unprepared camp freezes: cold nights hurt with a because, and Bosse can die with a eulogy', () => {
  const w = prepared();
  Object.assign(w.cabin.storage, { wood: 0, food: 0, fish: 0 });
  w.cabin.walls = 0;
  w.actors[0].hp = 30;
  w.actors[0].inventory = { wood: 0, stone: 0, food: 0, fish: 0, scrap: 0 };
  for (let i = 0; i < Wt.WINTER_NIGHTS * 144 && !w.season; i++) {
    tick(w, 1);
    Object.assign(w.cabin.storage, { wood: 0, food: 0, fish: 0 });
  }
  assert.equal(w.season?.outcome, 'died');
  const d = w.events.find((e) => e.kind === 'death');
  assert.match(d.text, /died on Day \d+ of the cold/);
  assert.match(d.because.what, /cold/);
  assert.ok(w.events.some((e) => /Winter night 1 hurt Bosse .* because/.test(e.text || '')));
  assert.equal(w.actors[0].dead, true);
});
test('fields freeze in winter; dead Bosse takes no orders; new season keeps legacy', async () => {
  const w = prepared();
  w.build.fields.push({ x: 9, y: 19, tick: 0, readyTick: 1 });
  w.cabin.storage.food = 5;
  tick(w, 144 + 20);
  assert.equal(w.winter.frozen, true);
  w.season = { over: true, outcome: 'died', eulogy: { text: 'x' } };
  const r = await order(w, 'chop wood');
  assert.equal(r.ok, false);
  assert.match(r.reply, /Bosse is dead/);
  w.legacy = [{ name: 'Bosse', outcome: 'died' }];
  const n = newSeason(w);
  assert.equal(n.legacy.length, 1);
  assert.equal(n.season ?? null, null);
});

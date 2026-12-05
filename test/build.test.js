import test from 'node:test';
import assert from 'node:assert/strict';
process.env.LLM_DISABLED = '1';
const { createWorld, tick, ensureState } = await import('../src/sim.js');
const { build } = await import('../src/world.js');
const B = await import('../src/build.js');
const { findPath } = await import('../src/path.js');

const fresh = () => {
  const w = ensureState(createWorld(4));
  w.cabin.storage.wood = 20; w.cabin.storage.stone = 5;
  return w;
};
test('placing a wall costs materials and 1 usage; dry run costs nothing', () => {
  const w = fresh();
  const u = w.usage.left;
  const dry = build(w, { type: 'wall', x: 10, y: 14, dry: true });
  assert.ok(dry.ok); assert.equal(w.usage.left, u); assert.equal(w.build.walls.length, 0);
  const r = build(w, { type: 'wall', x: 10, y: 14 });
  assert.ok(r.ok, r.reason);
  assert.equal(w.build.walls.length, 1);
  assert.equal(w.cabin.storage.wood, 18);
  assert.equal(w.usage.left, u - 1);
});
test('rejects blocked, far, occupied, door and unaffordable tiles with a reason', () => {
  const w = fresh();
  assert.match(build(w, { type: 'wall', x: 7, y: 14 }).reason, /blocked/);       // cabin building
  assert.match(build(w, { type: 'wall', x: 30, y: 14 }).reason, /Too far/);
  assert.match(build(w, { type: 'wall', x: 7, y: 16 }).reason, /door/);
  w.cabin.storage.wood = 1; w.actors[0].inventory.wood = 0;
  assert.match(build(w, { type: 'wall', x: 10, y: 14 }).reason, /Not enough wood/);
});
test('walls are pathfinding-aware: they block the A* grid, never seal the cabin, Bosse walks around', () => {
  const w = fresh();
  w.cabin.storage.wood = 80;
  assert.ok(B.placeStructure(w, 'wall', 9, 17).ok);
  assert.equal(B.gridFor(w).blocked[17 * B.gridFor(w).w + 9], 1, 'placed wall blocks the A* grid');
  // try to wall off a whole column; the validator must stop it before the cabin is sealed
  let refused = 0;
  for (let y = B.AREA.y0; y <= B.AREA.y1; y++) {
    const r = B.placeStructure(w, 'wall', 9, y);
    if (!r.ok && /block the way/.test(r.reason)) refused++;
  }
  const g = B.gridFor(w);
  for (const d of [[7, 6], [27, 13], [24, 23]]) assert.ok(findPath(g, [7, 16], d), 'door still connects to ' + d);
  const b = w.actors[0]; b.x = 7; b.y = 17; b.action = null; b.plan = [{ type: 'walk_to', region: 'lake' }];
  tick(w, 30);
  assert.ok(b.x > 7, 'Bosse got out around the walls (refused ' + refused + ')');
});
test('a trap on the raid side turns a raid back and is spent', () => {
  let trapped = 0;
  for (let seed = 1; seed <= 12; seed++) {
    const w = ensureState(createWorld(seed));
    w.cabin.storage.wood = 20; w.cabin.storage.stone = 5; w.cabin.storage.food = 6;
    const t = build(w, { type: 'trap', x: 11, y: 16 });
    assert.ok(t.ok, t.reason);
    w.tick = 100; tick(w, 1);
    w.raidPlan = { tick: w.tick, raid: true, side: 'east', size: 1 };
    tick(w, 80);
    const e = w.events.find((x) => x.kind === 'raid' && /trap/.test(x.text));
    if (e) { trapped++; assert.ok(w.build.traps[0].spent); assert.match(e.because.what, /trap on the east side/); }
  }
  assert.ok(trapped >= 6, 'trap worked in most seeds: ' + trapped);
});
test('walls on the raid side hold raiders off and one segment is smashed', () => {
  let held = 0;
  for (let seed = 1; seed <= 12; seed++) {
    const w = ensureState(createWorld(seed));
    w.cabin.storage.wood = 30; w.cabin.storage.food = 6;
    for (const y of [10, 11, 12]) B.placeStructure(w, 'wall', 12, y);
    w.tick = 100; tick(w, 1);
    w.raidPlan = { tick: w.tick, raid: true, side: 'east', size: 1 };
    const n = w.build.walls.length;
    tick(w, 80);
    if (w.events.some((x) => x.kind === 'raid' && /wall/.test(x.text))) { held++; assert.equal(w.build.walls.length, n - 1); }
  }
  assert.ok(held >= 3, 'walls held in some seeds: ' + held);
});
test('a field yields food at dawn after maturing, and the report says why', () => {
  const w = fresh();
  w.cabin.storage.food = 0;
  assert.ok(build(w, { type: 'field', x: 9, y: 19 }).ok);
  w.tick = 0;
  w.build.fields[0].tick = 0; w.build.fields[0].readyTick = 72;
  tick(w, 144 + 40);
  const e = w.events.find((x) => /yielded/.test(x.text || ''));
  assert.ok(e && /you planted a field/.test(e.because.what));
  assert.ok(w.cabin.storage.food >= 2);
});

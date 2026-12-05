import test from 'node:test';
import assert from 'node:assert/strict';
import { makeGrid, findPath, isWalkable, worldGrid, nearestWalkable } from '../src/path.js';
import { regions, createWorld, tick } from '../src/sim.js';

const rows = (s) =>
  s
    .trim()
    .split('\n')
    .map((r) => [...r].map((c) => c === '#'));
const grid = (s) => {
  const r = rows(s);
  return makeGrid(r[0].length, r.length, r);
};

test('straight path on an open grid', () => {
  const p = findPath(grid('.....\n.....'), [0, 0], [4, 0]);
  assert.equal(p.length, 4);
  assert.deepEqual(p.at(-1), [4, 0]);
});
test('goes around a wall and every step is walkable and adjacent', () => {
  const g = grid('.....\n.###.\n.....');
  const p = findPath(g, [0, 1], [4, 1]);
  assert.ok(p);
  let [px, py] = [0, 1];
  for (const [x, y] of p) {
    assert.ok(isWalkable(g, x, y));
    assert.equal(Math.abs(x - px) + Math.abs(y - py), 1);
    [px, py] = [x, y];
  }
  assert.deepEqual([px, py], [4, 1]);
  assert.equal(p.length, 6);
});
test('returns null when sealed off, [] when already there', () => {
  const g = grid('.#.\n.#.\n.#.');
  assert.equal(findPath(g, [0, 0], [2, 0]), null);
  assert.deepEqual(findPath(g, [0, 0], [0, 0]), []);
});
test('blocked goal snaps to nearest walkable tile; blocked start still works', () => {
  const g = grid('...\n.#.\n...');
  const p = findPath(g, [0, 0], [1, 1]);
  assert.ok(p.length >= 1);
  assert.ok(isWalkable(g, ...p.at(-1)));
  assert.ok(findPath(g, [1, 1], [2, 2]));
  const nw = nearestWalkable(g, 1, 1);
  assert.ok(isWalkable(g, ...nw));
  assert.equal(Math.abs(nw[0] - 1) + Math.abs(nw[1] - 1), 1);
});
test('art map: water and trees block, regions and paths connect', () => {
  const g = worldGrid();
  assert.equal(g.w, 40);
  assert.equal(g.h, 28);
  assert.ok(!isWalkable(g, 33, 14), 'lake centre is water');
  const names = Object.keys(regions);
  for (const a of names)
    for (const b of names) {
      const p = findPath(g, regions[a], regions[b]);
      assert.ok(p, `${a} -> ${b} reachable`);
      for (const [x, y] of p) assert.ok(isWalkable(g, x, y));
    }
  const actors = createWorld(1).actors;
  for (const a of actors) assert.ok(findPath(g, [a.x, a.y], regions.cabin), a.name + ' can reach the cabin');
});
test('detour is longer than manhattan somewhere (obstacles actually matter)', () => {
  const g = worldGrid();
  let longer = 0;
  for (const a of Object.keys(regions))
    for (const b of Object.keys(regions)) {
      const p = findPath(g, regions[a], regions[b]);
      const m = Math.abs(regions[a][0] - regions[b][0]) + Math.abs(regions[a][1] - regions[b][1]);
      if (p.length > m) longer++;
    }
  assert.ok(longer > 0);
});
test('sim: after ticking, nobody ever stands on a blocked tile', () => {
  const g = worldGrid();
  const w = createWorld(7);
  for (let i = 0; i < 600; i++) {
    tick(w, 1);
    for (const a of w.actors) assert.ok(isWalkable(g, a.x, a.y), `${a.name} at ${a.x},${a.y} tick ${w.tick}`);
  }
});

import test from 'node:test';
import assert from 'node:assert/strict';
process.env.LLM_DISABLED = '1';
process.env.FIRST_NIGHT = '0';
const { createWorld, tick, setNightPlan } = await import('../src/sim.js');
const { parseNightPlanText } = await import('../src/nightplan.js');

function run(seed, nights, planText) {
  const w = createWorld(seed);
  if (planText) setNightPlan(w, parseNightPlanText(planText));
  const rows = [];
  let seen = -1, lastV = 0;
  for (let n = 0; n < nights; n++) {
    let st = null;
    while (w.tick < 48 + (n + 1) * 144) { tick(w, 1); if (w.nightStats) st = { ...w.nightStats }; if (!w.cabin.storage.food) w.cabin.storage.food = 2; }
    const r = w.lastRaid && w.lastRaid.tick !== seen ? ((seen = w.lastRaid.tick), w.lastRaid) : null;
    const v = w.lastVerdict && w.lastVerdict.tick > lastV ? ((lastV = w.lastVerdict.tick), w.lastVerdict) : null;
    rows.push({ r, v, st });
  }
  return rows;
}
test('no two nights are alike: the same standing plan meets changing sides, sizes and outcomes', () => {
  for (const seed of [1, 2, 3]) {
    const rows = run(seed, 9, 'guard north side, flee if Grim brings 3+').filter((x) => x.r);
    const combos = new Set(rows.map((x) => `${x.r.side}-${x.r.size}-${x.r.outcome}`));
    assert.ok(combos.size >= 5, `seed ${seed}: only ${combos.size} distinct nights: ${[...combos]}`);
    const sizes = rows.map((x) => x.r.size);
    assert.ok(Math.max(...sizes) > sizes[0], `seed ${seed}: threat never grew ${sizes}`);
  }
});
test('Grim avoids the post Bosse was seen on', () => {
  let north = 0, other = 0;
  for (const seed of [1, 2, 3, 4, 5, 6]) for (const x of run(seed, 6, 'guard north side, flee if Grim brings 3+').slice(1)) if (x.r) (x.r.side === 'north' ? north++ : other++);
  assert.ok(other > north * 2, `north ${north}, other ${other}`);
});
test('the verdict is honest: never "held" when the raid won, never "broke" when the raid was turned back', () => {
  for (const seed of [1, 2, 3, 4]) for (const x of run(seed, 8, 'guard north side, flee if Grim brings 3+')) {
    if (!x.v || !x.r) continue;
    if (['unguarded', 'wrongside', 'overwhelmed'].includes(x.r.outcome)) assert.equal(x.v.grade, 'broke', x.v.text);
    if (x.r.outcome === 'fled') assert.notEqual(x.v.grade, 'held', x.v.text);
    if (x.r.outcome === 'defended') assert.equal(x.v.grade, 'held', x.v.text);
  }
});
test('Bosse really guards: with food in the stores he is on his post at least half the night (sleep and meals excepted)', () => {
  for (const seed of [1, 2, 3]) {
    const rows = run(seed, 6, 'guard north side, flee if Grim brings 3+');
    for (const x of rows) if (x.st) assert.ok(x.st.onPost / x.st.total >= 0.5, `seed ${seed}: ${x.st.onPost}/${x.st.total}`);
  }
});

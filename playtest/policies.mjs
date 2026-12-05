// Thread-answer policy comparison (issue #3): same seed, accept-all vs decline-all vs ignore-all, 4 in-game days,
// straight through the sim (no HTTP). Prints a markdown table. Usage: node playtest/policies.mjs [outfile]
process.env.LLM_DISABLED = '1';
import fs from 'node:fs';
const { createWorld, tick } = await import('../src/sim.js');
const { order } = await import('../src/world.js');
async function run(seed, policy) {
  const w = createWorld(seed);
  for (let i = 0; i < 4 * 144; i++) {
    tick(w, 1);
    if (w.thread && i % 12 === 5 && policy !== 'ignore') await order(w, w.thread.options[policy === 'accept' ? 0 : 1].order);
  }
  const c = w.cabin.storage;
  const raids = w.events.filter((e) => e.kind === 'raid' && e.what === 'raided the cabin');
  return { seed, policy, food: c.food + c.fish, wood: c.wood, scrap: c.scrap, grudge: w.grudge, sten: !!w.actors[4].ally,
    raids: raids.length, withLoss: raids.filter((e) => e.losses && Object.keys(e.losses).length).length,
    followUps: w.events.filter((e) => /^follow-up/.test(e.what)).length };
}
let md = '| seed | policy | food | wood | scrap | grudge | Sten ally | raids | raids with loss | follow-ups |\n|---|---|---|---|---|---|---|---|---|---|\n';
for (const seed of [101, 202, 303, 404, 505])
  for (const p of ['accept', 'decline', 'ignore']) {
    const r = await run(seed, p);
    md += `| ${r.seed} | ${p} | ${r.food} | ${r.wood} | ${r.scrap} | ${r.grudge} | ${r.sten} | ${r.raids} | ${r.withLoss} | ${r.followUps} |\n`;
  }
console.log(md);
if (process.argv[2]) fs.writeFileSync(process.argv[2], md);

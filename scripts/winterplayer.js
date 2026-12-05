// Offline check: can a diligent player get through winter? (fish daily, chop, stone, wall, guard at night)
process.env.LLM_DISABLED = '1';

const { createWorld, tick, queueOrder } = await import('../src/sim.js');
const { fallbackOrder } = await import('../src/llm.js');
async function order(w, text) { const p = fallbackOrder(text); return queueOrder(w, p.plan, { ...p.rules, _text: text.toLowerCase() }); }
const mode = process.env.MODE || 'good'; // good | lazy
for (const seed of [3, 9, 17]) {
  const w = createWorld(seed);
  while (w.tick < 144 * 14 && !w.season) {
    const h = w.tick % 144;
    if (h === 48 && w.thread?.kind === 'dilemma') {
      const o = w.thread.options[0];
      if (o) await order(w, o.order);
    }
    if (mode === 'good') {
      if (h === 52) await order(w, 'fish');
      if (h === 70) await order(w, 'chop wood');
      if (h === 85) await order(w, 'mine stone');
      if (h === 100 && w.cabin.walls < 3 && w.cabin.storage.stone >= 2) await order(w, 'build a wall');
      if (h === 105) await order(w, 'guard the cabin tonight');
    } else if (h === 52) await order(w, 'fish');
    tick(w);
  }
  console.log(`seed ${seed} [${mode}]: ${w.season?.outcome || 'ongoing'} score ${w.season?.score ?? '-'} day ${Math.floor(w.tick / 144) + 1} hp ${w.actors[0].hp.toFixed(0)} wall ${w.cabin.walls} store ${JSON.stringify(w.cabin.storage)}`);
}

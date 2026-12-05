// Winter before/after: no orders at all (the player is away) vs the scripted diligent player, seeds 1-8.
//   node scripts/winter-eval.js
process.env.LLM_DISABLED = '1';
const { createWorld, tick, queueOrder, setNightPlan } = await import('../src/sim.js');
const { parseNightPlanText } = await import('../src/nightplan.js');
const { fallbackOrder } = await import('../src/llm.js');
const order = async (w, t) => { const p = fallbackOrder(t); return queueOrder(w, p.plan, { ...p.rules, _text: t.toLowerCase() }); };
const res = {};
for (const mode of ['none', 'fish-daily', 'diligent']) {
  const rows = [];
  for (const seed of [1, 2, 3, 4, 5, 6, 7, 8]) {
    const w = createWorld(seed);
    while (w.tick < 144 * 16 && !w.season) {
      const h = w.tick % 144;
      if (mode !== 'none' && h === 52) await order(w, 'fish');
      if (mode === 'diligent') { if (h === 40 || h === 60 || h === 80) await order(w, 'chop wood'); if (h === 90) await order(w, 'mine stone'); if (h === 100 && w.cabin.walls < 5) await order(w, 'build a wall'); }
      tick(w, 1);
    }
    const hurt = (w.winter?.nights || []).filter((n) => n.damage > 0).length;
    rows.push({ seed, outcome: w.season?.outcome || 'ongoing', score: w.season?.score ?? 0, hp: Math.round(w.actors[0].hp), wall: w.cabin.walls, hurtNights: hurt, diedDay: w.season?.outcome === 'died' ? Math.floor(w.season.tick / 144) + 1 : null });
  }
  res[mode] = rows;
}
for (const [m, rows] of Object.entries(res)) {
  const s = rows.filter((r) => r.outcome === 'survived');
  console.log(`${m}: survived ${s.length}/8, avg score of survivors ${s.length ? Math.round(s.reduce((a, r) => a + r.score, 0) / s.length) : '-'}, avg hurt nights ${(rows.reduce((a, r) => a + r.hurtNights, 0) / 8).toFixed(1)}, deaths on days ${rows.filter((r) => r.diedDay).map((r) => r.diedDay).join(',') || '-'}`);
}

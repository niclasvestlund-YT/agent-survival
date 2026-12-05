// Honest night-plan evaluation: one standing plan for N nights, print each morning verdict, raid and guard time.
//   SEED=3 NIGHTS=11 PLAN="guard north side, flee if Grim brings 3+" node scripts/nightplan-eval.js
process.env.LLM_DISABLED = '1';
const { createWorld, tick, setNightPlan } = await import('../src/sim.js');
const { parseNightPlanText } = await import('../src/nightplan.js');
const nights = Number(process.env.NIGHTS || 11);
const plan = parseNightPlanText(process.env.PLAN || 'guard north side, flee if Grim brings 3+');
const out = [];
for (const seed of (process.env.SEED ? [Number(process.env.SEED)] : [1, 2, 3, 4, 5])) {
  const w = createWorld(seed);
  setNightPlan(w, plan.plan || plan);
  const rows = [];
  let last = 0, seenRaid = -1;
  for (let n = 0; n < nights; n++) {
    let stats = null;
    while (w.tick < 48 + (n + 1) * 144) {
      tick(w, 1);
      if (w.nightStats) stats = { ...w.nightStats };
    }
    const v = w.lastVerdict && w.lastVerdict.tick > last ? w.lastVerdict : null;
    if (v) last = v.tick;
    const r = w.lastRaid && w.lastRaid.tick !== seenRaid ? w.lastRaid : null;
    if (r) seenRaid = r.tick;
    rows.push(`n${n + 1} raid:${r ? `${r.size}x ${r.side} ${r.outcome}` : 'none'} post:${stats ? stats.onPost + '/' + stats.total : '-'} verdict:${v ? (v.grade || (v.held ? 'held' : 'broke')) + ' - ' + v.text.slice(0, 90) : '-'}`);
  }
  out.push(`seed ${seed} plan ${JSON.stringify(plan.plan || plan)}\n  ` + rows.join('\n  '));
}
console.log(out.join('\n'));

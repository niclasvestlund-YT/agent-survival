// Reproducible offline comparison: PASSIVE=1 leaves choices and orders alone.
process.env.LLM_DISABLED = '1';
const { createWorld, tick, queueOrder } = await import('../src/sim.js');
const { fallbackOrder } = await import('../src/llm.js');
async function order(w, text) { const parsed = fallbackOrder(text); return queueOrder(w, parsed.plan, { ...parsed.rules, _text: text.toLowerCase() }); }
const passive = process.env.PASSIVE === '1';
for (const seed of [3, 9, 17]) {
  const w = createWorld(seed);
  while (w.tick < 480) {
    const hour = w.tick % 144;
    if (!passive && hour === 48) {
      if (w.thread?.kind === 'dilemma') {
        const preferred = {stranger:'feed',storm:'repair',truce:'tribute',sick_sten:'help',loan:'borrow',map:'buy',wolf:'guard',scout:'trade'};
        const opt = w.thread.options.find(o => o.id === preferred[w.thread.dilemmaId]);
        if (opt) await order(w, opt.order);
      }
      await order(w, 'fiska');
    }
    if (!passive && hour === 75) await order(w, 'bryt sten');
    if (!passive && hour === 105) { await order(w, 'vakta stugan i natt'); await order(w, 'vakta stugan i natt'); }
    tick(w);
  }
  console.log(`seed ${seed}: ${w.goal.outcome}, food ${w.goal.foodTotal}/${w.goal.foodNeeded}, goods ${w.goal.goodsTotal}/${w.goal.goodsNeeded}`);
}

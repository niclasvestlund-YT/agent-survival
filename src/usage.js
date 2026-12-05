// Usage = Bosse's brain power, like an AI agent's quota. Every command from the player (or the player's own
// AI over MCP) draws from ONE pool that refills at midnight. Skills and plans cost more up front but then
// run for free, so smart standing instructions beat many micro-orders.
export const USAGE_MAX = 24;
export const COST = { order: 1, use_skill: 1, teach_skill: 3, save_offer: 2, night_plan: 3, build: 1 };
const day = (w) => Math.floor(w.tick / 144);
export function refreshUsage(w) {
  w.usage ||= { max: USAGE_MAX, left: USAGE_MAX, day: day(w), spent: 0 };
  if (w.usage.day !== day(w)) {
    w.usage.day = day(w);
    w.usage.left = w.usage.max;
    w.usage.spent = 0;
  }
  return w.usage;
}
const resetClock = (w) => `Day ${day(w) + 2} 00:00`;
/** Returns null when paid, or {ok:false,message} when Bosse is out of usage. */
export function spendUsage(w, cost, what = 'command') {
  const u = refreshUsage(w);
  if (cost > 0 && u.left < cost)
    return {
      ok: false,
      usage: usageView(w),
      message: `Bosse's usage is spent (${what} costs ${cost}, ${u.left} left). It refills at ${resetClock(w)}.`,
    };
  u.left -= cost;
  u.spent += cost;
  return null;
}
export function usageView(w) {
  const u = refreshUsage(w);
  return { left: u.left, max: u.max, spent: u.spent, resetsAt: resetClock(w), low: u.left <= 3 };
}
/** Short in-character suffix when running low. */
export function lowNote(w) {
  const u = refreshUsage(w);
  if (u.left > 3) return '';
  return u.left === 0
    ? " I'm out of usage until midnight."
    : ` I'm running low on usage: ${u.left} command${u.left === 1 ? '' : 's'} left tonight.`;
}

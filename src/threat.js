// Escalating threat: Grim learns. Each night's raid is chosen from what happened before: he grows bolder when he
// wins, comes back angry when turned away, avoids the side Bosse stood on, probes the weakest wall, and counts how
// many raiders it takes to make Bosse run. The forecast says why, so the player can answer it.
import { wallsOnSide, trapOnSide } from './build.js';
const SIDES = ['north', 'east', 'south', 'west'];

export const threatOf = (w) => (w.threat ||= { level: 1, last: null, raided: false, history: [] });

export function nextRaid(w, rand, planPost) {
  const th = threatOf(w);
  const day = Math.floor(w.tick / 144) + 1;
  const last = th.last;
  // how often: more as days pass; always after a quiet night or while the grudge lasts
  const pRaid = w.grudge > 0 || (last && last.quiet) ? 1 : day >= 3 ? 0.85 : 0.6;
  const raid = rand() < pRaid;
  // side: weakest first, never the post Bosse was seen on, drawn to where he won before
  const weights = SIDES.map((s) => {
    let k = 1 + (wallsOnSide(w, s).length === 0 ? 1 : 0) + (trapOnSide(w, s) ? 0 : 0.5);
    if (planPost === s && day > 1) k *= 0.25;
    if (last?.side === s) k *= last.won ? 2 : 0.3;
    return k;
  });
  let r = rand() * weights.reduce((a, b) => a + b, 0), side = SIDES[0];
  for (let i = 0; i < SIDES.length; i++) { if ((r -= weights[i]) <= 0) { side = SIDES[i]; break; } }
  let size = Math.max(1, Math.min(5, Math.round(th.level * 0.8 + (w.grudge > 0 ? 0.7 * Math.min(2, w.grudge) : 0))));
  if (w.winter) size = Math.min(5, size + 1); // a hungry winter makes Grim bolder
  const j = rand();
  if (j < 0.25) size = Math.max(1, size - 1);
  else if (j > 0.85) size = Math.min(5, size + 1);
  let reason = 'Grim is short on supplies';
  if (planPost && planPost !== side && day > 1 && last && !last.quiet) reason = `Grim saw where Bosse stood and avoids the ${planPost} side`;
  if (last && !last.won && !last.quiet && last.side === side) reason = `Grim is coming back to the ${side} after being turned away there`;
  else if (last && !last.won && !last.quiet) reason = `Grim was turned back on the ${last.side} side and is trying a new one`;
  if (last?.won && last.side === side) reason = `Grim won on the ${side} side last night and goes back for more`;
  const fleeAt = w.nightPlan?.fleeAt;
  if (fleeAt && last?.outcome === 'fled' && size < fleeAt) {
    size = fleeAt;
    reason = `Grim has noticed that Bosse runs from ${fleeAt} raiders`;
  }
  return { raid, side, size, reason };
}

/** Called when a raid resolves: Grim's learning. */
export function recordRaid(w, outcome, side, size, post) {
  const th = threatOf(w);
  const won = ['fled', 'wrongside', 'overwhelmed', 'unguarded'].includes(outcome);
  th.level = Math.min(5, th.level + (won ? 0.7 : 0.4));
  th.last = { day: Math.floor(w.tick / 144) + 1, side, size, outcome, won, post: post || null };
  th.history.push({ day: th.last.day, side, size, outcome });
  th.history = th.history.slice(-12);
  th.raided = true;
}
/** Called each morning: a night without a raid makes Grim bolder. */
export function morning(w) {
  const th = threatOf(w);
  if (!th.raided) {
    th.level = Math.min(5, th.level + 0.2);
    th.last = { ...(th.last || {}), quiet: true };
  }
  th.raided = false;
}

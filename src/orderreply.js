// Bosse's spoken reply to an order (issue #2): he always says what he understood, or that he did not.
// Pure text helpers; the rules themselves live in sim.js.
const verb = {
  chop_wood: 'chop wood', mine_stone: 'mine stone', fish: 'go fishing', scavenge: 'scavenge in town',
  build_wall: 'build a wall', store_items: 'store my haul at the cabin', talk_to: 'talk', trade_with: 'trade',
  guard_cabin: 'guard the cabin', sleep: 'get some sleep', pay_tribute: 'pay Grim tribute', wait: 'wait here',
  eat: 'eat', repair_wall: 'repair the wall', upgrade_cabin: 'upgrade the cabin', craft_axe: 'craft an axe', hide: 'hide in the forest',
  walk_to: 'walk', steal_from: 'pick a pocket',
};
function stepText(s) {
  if (s.type === 'walk_to') return `go ${s.region ? 'to the ' + s.region : s.npc ? 'to ' + s.npc : 'there'}`;
  if (s.type === 'guard_cabin') return s.tonight ? 'guard the cabin tonight' : 'guard the cabin';
  if (s.type === 'trade_with') return `trade ${s.give || 'goods'} for ${s.want || 'goods'} with ${s.npc}`;
  if (s.type === 'talk_to') return `talk to ${s.npc}`;
  if (s.type === 'steal_from') return `pick ${s.npc}'s pocket`;
  return verb[s.type] || s.type.replaceAll('_', ' ');
}
const list = (a) => (a.length < 2 ? a.join('') : a.slice(0, -1).join(', ') + ' and ' + a.at(-1));
export function describePlanText(steps) {
  const out = [];
  for (const s of steps) {
    const t = stepText(s);
    if (out.at(-1) !== t) out.push(t);
  }
  return out.length ? `I will ${list(out)}.` : '';
}
export function describeRules(rules = {}, state = {}) {
  const out = [];
  if (rules.curfew === true) out.push("I'll stay at the cabin at night from now on, whatever you order.");
  if (rules.curfew === false) out.push("I'm free to go out at night again.");
  if (rules.keepFood !== undefined)
    out.push(
      rules.keepFood
        ? `I'll keep ${rules.keepFood} food in the cabin: I won't eat into it unless I'm starving, and I'll go fishing when the stock runs low.`
        : "I'll stop reserving food in the cabin.",
    );
  for (const [n, v] of Object.entries(rules.trust || {})) {
    const name = n[0].toUpperCase() + n.slice(1);
    if (v === 'low')
      out.push(
        name === 'Viktor'
          ? "I won't trust Viktor: I'll check his goods, and I'll notice at once if he cheats me."
          : `I'll be wary of ${name}, but only my dealings with Viktor have a hard trust rule so far.`,
      );
    else out.push(`Fine, I'll trust ${name} again.`);
  }
  for (const n of rules.avoid || []) out.push(`I'll steer clear of ${n}.`);
  for (const n of rules.unavoid || []) out.push(`I'll talk to ${n} again.`);
  return out;
}
export const HELP =
  'I can chop wood, fish, mine stone, scavenge, build or repair walls, craft an axe, store supplies, trade, talk, guard the cabin or pay tribute, and follow rules like "keep 3 food", "never go out at night" or "don\'t trust Viktor".';
export function notUnderstood(text, hasThread) {
  if (hasThread && /\b(decline|refuse|accept|agree|yes|no)\b/i.test(text)) return "I didn't catch which offer you mean. Answer with one of the choices on the card.";
  return `I didn't understand "${String(text).slice(0, 60)}", so I did nothing. ${HELP}`;
}

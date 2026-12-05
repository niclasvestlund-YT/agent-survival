// Night plan: a standing instruction for the night, e.g. "guard north side, flee if Grim brings 3+".
// Pure parsing/validation. Rules (raids, posts, fleeing) live in sim.js.
export const SIDES = ['north', 'east', 'south', 'west'];
// Tiles just inside the yard on each side of the cabin (all walkable on the art map).
export const POST = { north: [7, 12], east: [10, 16], south: [7, 18], west: [4, 16] };
const WORDS = { one: 1, two: 2, three: 3, four: 4, five: 5 };

export function looksLikeNightPlan(text) {
  const t = String(text || '').toLowerCase();
  return (
    /^night plan\b|^plan for (?:the )?night\b/.test(t) ||
    (/\b(tonight|at night|overnight|after dark|nightfall|during the night|every night|each night)\b/.test(t) &&
      /\b(guard|watch|defend|hold|stand|post|flee|run|retreat|hide|escape|patrol)\b/.test(t) &&
      /\b(north|east|south|west|flee|run|retreat|hide|escape|night plan|every night|each night)\b/.test(t))
  );
}
export const isCancel = (text) =>
  /\b(cancel|clear|drop|forget|no more)\b.*\bnight plan\b|\bno night plan\b|\bstop guarding\b/i.test(String(text || ''));

export function parseNightPlanText(text) {
  const t = String(text || '').toLowerCase();
  const side = (t.match(/\b(north|east|south|west)(?:ern)?\b/) || [])[1] || null;
  let fleeAt = null;
  if (/\b(flee|run away|run|retreat|hide|escape|bail|abandon)\b/.test(t)) {
    const m =
      t.match(/\b(?:if|when|once)\b[^.;]*?(\d+)\s*(?:\+|or more|or above|raiders|men|of them)?/) ||
      t.match(/\b(?:if|when|once)\b[^.;]*?\b(one|two|three|four|five)\b\s*(?:\+|or more|raiders|men|of them)?/);
    if (m) fleeAt = Number(m[1]) || WORDS[m[1]] || null;
    if (!fleeAt && /outnumber|too many|more than (?:one|me)|several|a gang|a group/.test(t)) fleeAt = 2;
    if (!fleeAt) fleeAt = 3;
  }
  return { side, fleeAt };
}

export function validateNightPlan(raw) {
  const errors = [];
  if (!raw || typeof raw !== 'object') return { ok: false, errors: ['no plan given'] };
  let side = raw.side == null ? null : String(raw.side).toLowerCase();
  if (side && !SIDES.includes(side)) errors.push(`"${raw.side}" is not a side of the cabin (north, east, south, west)`);
  let fleeAt = raw.fleeAt == null || raw.fleeAt === '' ? null : Math.round(Number(raw.fleeAt));
  if (fleeAt !== null && (!Number.isFinite(fleeAt) || fleeAt < 1 || fleeAt > 6)) errors.push('flee threshold must be 1-6');
  if (!side && fleeAt === null) errors.push('plan needs a side to guard and/or a flee rule');
  if (errors.length) return { ok: false, errors };
  return { ok: true, plan: { side: side || 'cabin', fleeAt } };
}

export function describePlan(p) {
  if (!p) return 'No night plan.';
  const guard = p.side === 'cabin' ? 'guard the cabin' : `guard the ${p.side} side`;
  return `${guard.replace(/^./, (c) => c.toUpperCase())}${p.fleeAt ? `, flee to the forest if ${p.fleeAt}+ raiders come` : ', never flee'}.`;
}

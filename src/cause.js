// Report causes that name the player's decision (issue #7).
// The simulation stays the source of truth; this only phrases an already-recorded choice
// (an order, a taught skill, a night-plan clause, or a thread answer) into the `because`.

const PLACE = {
  fish: 'the lake',
  chop_wood: 'the forest',
  mine_stone: 'the mountain',
  scavenge: 'the town',
  guard_cabin: 'the cabin',
  build_wall: 'the cabin walls',
  repair_wall: 'the cabin walls',
  store_items: 'the cabin',
  sleep: 'the cabin',
  hide: 'the forest',
  pay_tribute: 'Grim',
  trade_with: 'a trade',
  talk_to: 'a talk',
  steal_from: 'a theft',
  upgrade_cabin: 'the cabin',
  craft_axe: 'the cabin',
};

const alreadyNamesPlayer = (why) =>
  /\b(you |your |i wasn.t ordered|you taught|you chose|you sent|you left|you ordered|you did not answer|night plan|plan said|the skill you taught)\b/i.test(why || '');

export function lastChoice(w, pred) {
  const list = w.choices || [];
  for (let i = list.length - 1; i >= 0; i--) if (pred(list[i])) return list[i];
  return null;
}

export function lastOrder(w) {
  return lastChoice(w, (c) => c.type === 'order' && (c.what || c.plan?.length));
}

export function lastThread(w) {
  return lastChoice(w, (c) => c.type === 'response' || (c.threadId && c.choice));
}

export function lastSkill(w) {
  return lastChoice(w, (c) => c.type === 'skill' || c.skillId);
}

function orderPhrase(c) {
  if (!c) return '';
  const step = (c.plan || []).find((s) => s.type && s.type !== 'walk_to' && s.type !== 'wait') || c.plan?.[0];
  const place = step && (PLACE[step.type] || (step.region ? 'the ' + step.region : '') || (step.npc ? step.npc : ''));
  const raw = String(c.what || '').trim();
  if (raw && raw !== 'undefined') return place ? `you ordered "${raw}" (sending me to ${place})` : `you ordered "${raw}"`;
  if (place) return `you sent me to ${place}`;
  return '';
}

/** A short English phrase naming the most relevant recent player decision, plus ids to carry on the event. */
export function describeDecision(w, kind = 'event') {
  const ids = {
    orderId: null,
    skillId: null,
    threadId: null,
    planId: w.nightPlan?.id || null,
    playerChoice: null,
  };
  const bits = [];
  const o = lastOrder(w);
  if (o) ids.orderId = o.id || null;
  const th = lastThread(w);
  if (th) {
    ids.threadId = th.threadId || null;
    ids.playerChoice = th.choice || null;
  }
  const sk = (w.skills || [])[0];
  if (sk) ids.skillId = sk.id;

  if (kind === 'unguarded' || kind === 'theft' || kind === 'raid') {
    if (w.nightPlan) bits.push(`your night plan was "${w.nightPlan.summary}"`);
    else bits.push("I wasn’t ordered to guard last night");
    const send = orderPhrase(o);
    if (send) bits.push(send);
    if (th?.choice) bits.push(th.choice === 'ignore' ? 'you did not answer the last thread' : `you chose ${th.choice} on the last thread`);
  } else if (kind === 'plan') {
    if (w.nightPlan) bits.push(`your night plan said: ${w.nightPlan.summary}`);
    else bits.push('you left no night plan');
    if (th?.choice) bits.push(th.choice === 'ignore' ? 'you did not answer the last thread' : `you chose ${th.choice} on the last thread`);
  } else if (kind === 'skill' || kind === 'skillfail') {
    // skill name is filled in at the call site; still mention teaching
    if (sk) bits.push(`you taught him the skill "${sk.name}"`);
  } else if (kind === 'thread') {
    if (th?.choice) bits.push(th.choice === 'ignore' ? 'you did not answer before the deadline' : `you chose ${th.choice}`);
  } else if (kind === 'winter' || kind === 'cold') {
    const built = (w.choices || []).some(
      (c) => /wall/.test(c.what || '') || (c.plan || []).some((s) => s.type === 'build_wall' || s.type === 'repair_wall'),
    );
    if (!built) bits.push('you never ordered walls built');
    const send = orderPhrase(o);
    if (send) bits.push(send);
  } else {
    if (w.nightPlan) bits.push(`your night plan was "${w.nightPlan.summary}"`);
    const send = orderPhrase(o);
    if (send) bits.push(send);
    if (th?.choice) bits.push(th.choice === 'ignore' ? 'you did not answer the last thread' : `you chose ${th.choice} on the last thread`);
  }
  // unique, short
  const seen = new Set();
  const phrase = bits.filter((b) => b && (seen.has(b) ? false : seen.add(b))).join('; ');
  return { phrase, ...ids };
}

/** Merge a mechanical why with the player's decision. Does not invent a decision that was never recorded. */
export function becauseOf(w, why, kind = 'event', extra = {}) {
  const d = describeDecision(w, kind);
  let what = String(why || '').trim();
  if (d.phrase && !what.includes(d.phrase)) {
    if (!alreadyNamesPlayer(what)) what = what ? `${what}; ${d.phrase}` : d.phrase;
    else if ((kind === 'unguarded' || kind === 'theft' || kind === 'plan') && !/wasn.t ordered|you (ordered|sent|left no)|your night plan/.test(what))
      what = `${what}; ${d.phrase}`;
  }
  return { what, orderId: d.orderId, skillId: extra.skillId || d.skillId, threadId: d.threadId, planId: d.planId, playerChoice: d.playerChoice, ...extra };
}

export function skillBecause(sk, detail) {
  const name = sk?.name || 'a skill';
  const what = `you taught him the skill "${name}"${detail ? `: ${detail}` : ''}`;
  return { what, skillId: sk?.id || null, playerChoice: 'taught ' + name };
}

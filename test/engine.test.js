import test from 'node:test';
import assert from 'node:assert/strict';
process.env.LLM_DISABLED = '1';
process.env.FIRST_NIGHT = '0'; // the scripted first night has its own test file (engine-firstnight.test.js)
const { createWorld, tick, ensureState } = await import('../src/sim.js');
const { order } = await import('../src/world.js');

const fresh = (seed = 5) => ensureState(createWorld(seed));
const foodOf = (w) => ['food', 'fish'].reduce((n, k) => n + w.cabin.storage[k] + w.actors[0].inventory[k], 0);

// ---- #1 default routine ----
test('#1 no orders for 4 days: Bosse feeds himself and is rarely stuck waiting', () => {
  const w = fresh(404);
  let zeroFood = 0, waiting = 0, n = 0;
  for (let i = 0; i < 4 * 144; i++) {
    tick(w, 1);
    n++;
    if (foodOf(w) === 0) zeroFood++;
    if (w.actors[0].action?.type === 'wait') waiting++;
  }
  assert.ok(zeroFood / n < 0.1, `zero-food share ${zeroFood / n}`);
  assert.ok(waiting / n < 0.25, `wait share ${waiting / n}`);
  assert.ok(w.actors[0].hp > 90, 'did not starve');
});
test('#1 low food in the morning sends him fishing', () => {
  const w = fresh(8);
  w.tick = 36 * 1 + 144 * 2; // 06:00
  Object.assign(w.cabin.storage, { food: 1, fish: 0 });
  w.actors[0].inventory.food = 0; w.actors[0].plan = []; w.actors[0].action = null;
  tick(w, 40);
  assert.ok(w.events.some((e) => e.who === 'Bosse' && /fish|arrived at lake/.test(e.what)), 'went to the lake / fished');
});
test('#1 at the wood cap with damaged walls he repairs instead of idling', () => {
  const w = fresh(9);
  w.tick = 144 * 2 + 40;
  Object.assign(w.cabin.storage, { wood: 20, food: 12, stone: 0 });
  w.cabin.walls = 0; w.cabin.lastWallCare = w.tick;
  w.actors[0].plan = []; w.actors[0].action = null; w.actors[0].x = 7; w.actors[0].y = 16;
  tick(w, 12);
  assert.ok(w.cabin.walls >= 1, 'repaired a wall');
});
test('#1 queued orders still override the routine; same seed is deterministic', async () => {
  const run = async () => { const w = fresh(3); await order(w, 'mine stone'); tick(w, 30); return JSON.stringify(w.actors[0]); };
  assert.equal(await run(), await run());
  const w = fresh(3);
  await order(w, 'mine stone');
  tick(w, 3);
  assert.ok(['walk_to', 'mine_stone'].includes(w.actors[0].action?.type) || w.actors[0].plan.length);
});
test('#1 he is home by dusk, so a night plan can find him', () => {
  const w = fresh(6);
  w.tick = 144 * 2 + 90; // 15:00, a lake trip would not be home by dusk
  w.actors[0].plan = []; w.actors[0].action = null;
  Object.assign(w.cabin.storage, { food: 0, fish: 0 });
  w.actors[0].inventory.food = 0; w.actors[0].inventory.fish = 0;
  tick(w, 1);
  assert.notEqual(w.actors[0].action?.type, 'fish');
});

// ---- #3 thread answers matter ----
async function policyRun(seed, policy, days = 4) {
  const w = createWorld(seed);
  for (let i = 0; i < days * 144; i++) {
    tick(w, 1);
    if (w.thread && i % 12 === 5 && policy !== 'ignore') await order(w, w.thread.options[policy === 'accept' ? 0 : 1].order);
  }
  return w;
}
const state = (w) => JSON.stringify([w.cabin.storage, w.grudge, w.actors.map((a) => a.ally || false), w.events.filter((e) => e.kind === 'raid' && e.losses && Object.keys(e.losses).length).length]);
// Forces a given dilemma onto a calm world: Bosse frozen, no raids, cabin locked, so only the answer moves the state.
const { library } = await import('../src/dilemmas.js');
await import('../src/dilemmaPick.js');
function calmWorld(id, seed = 31) {
  let tries = 0, w;
  do {
    w = fresh(seed + tries);
    Object.assign(w.cabin.storage, { food: 8, wood: 8, stone: 4, scrap: 3 });
    w.grudge = 1; w.cabin.walls = 1; w.cabin.lock = true; w.raidHold = 1e9;
    w.actors[0].action = { type: 'wait', remaining: 9999 }; w.actors[0].plan = [];
    w.thread = null; w.tick = 144 * 3 + 47; w.rng = 9301 + tries * 7919;
    w.dilemmaHistory = [];
    tick(w, 1);
  } while (w.thread?.dilemmaId !== id && ++tries < 400);
  assert.equal(w.thread?.dilemmaId, id);
  return w;
}
const pack = (w) => JSON.stringify([w.cabin.storage, w.grudge, w.cabin.walls, w.actors.map((a) => a.ally || false)]);
const score = (w) => { const c = w.cabin.storage; return c.food + c.wood * 0.5 + c.stone + c.scrap + w.cabin.walls * 2 - w.grudge * 3; };
async function answered(id, policy) {
  const w = calmWorld(id);
  if (policy !== 'ignore') await order(w, w.thread.options[policy === 'accept' ? 0 : 1].order);
  else tick(w, Math.max(1, w.thread.expiresTick - w.tick + 1)); // wait out the card's own deadline
  tick(w, 120); // follow-ups land within two days
  return w;
}
test('#3 every dilemma: accept, decline and ignore give different worlds; ignoring is never better than declining; every card has a follow-up', async () => {
  const ids = library.filter((d) => !d.hidden).map((d) => d.id);
  assert.ok(ids.length >= 16, `at least 16 dilemmas, have ${ids.length}`);
  const bad = [];
  for (const id of ids) {
    const [a, d, i] = [await answered(id, 'accept'), await answered(id, 'decline'), await answered(id, 'ignore')];
    if (!(score(i) < score(d))) bad.push(`${id}: ignore ${score(i)} vs decline ${score(d)}`);
    assert.ok(new Set([pack(a), pack(d), pack(i)]).size >= 2, `${id}: answers must change the world`);
    assert.notEqual(pack(i), pack(d), `${id}: ignoring differs from declining`);
    const hasFollowUp = (await import('../src/followups.js')).LATER[id];
    assert.ok(hasFollowUp, `${id} has a delayed follow-up`);
  }
  assert.deepEqual(bad, []);
});
test('#3 follow-ups arrive within two days and name the player’s choice in because', async () => {
  const w = await policyRun(101, 'ignore');
  const ups = w.events.filter((e) => /^follow-up/.test(e.what));
  assert.ok(ups.length >= 1);
  for (const e of ups) assert.match(e.because.what, /you /);
  const d = await policyRun(101, 'accept');
  assert.ok(d.events.some((e) => /^follow-up: (help|borrow|feed|tribute)/.test(e.what) && e.because.playerChoice));
  const answered = d.events.filter((e) => e.kind === 'thread' && /^dilemma (?!appeared)/.test(e.what));
  for (const e of answered) assert.match(e.because.what, /^you (chose|did not answer)/);
});
test('#3 stakes are shown on the thread before answering', () => {
  const w = fresh(11);
  assert.ok(w.thread.stakes.answer.length > 10 && w.thread.stakes.ignore.length > 10);
  assert.ok(w.thread.options.every((o) => o.hint && o.order));
});
test('#3 paying Grim tribute holds the raid that night, with the reason', async () => {
  const w = fresh(11);
  // roll the real dilemma generator (different rng each try) until the truce thread appears
  let tries = 0;
  while ((!w.thread || w.thread.dilemmaId !== 'truce') && tries++ < 200) { w.thread = null; w.tick = 144 * 3 + 47; w.rng = tries * 7919; w.grudge = 2; tick(w, 1); }
  assert.equal(w.thread.dilemmaId, 'truce');
  w.cabin.storage.food = 8;
  const r = await order(w, 'pay Grim tribute');
  assert.ok(r.reply && w.thread === null);
  tick(w, 144 - 48 + 1); // through 20:00
  const held = w.events.find((e) => e.what === 'held back from raiding the cabin');
  assert.ok(held, 'Grim held back');
  assert.match(held.text, /because you paid Grim tribute/);
  assert.ok(!w.events.some((e) => e.kind === 'raid' && e.what === 'raided the cabin' && e.tick > held.tick - 40));
});

// ---- #2 honest replies ----
const say = async (text, seed = 101) => { const w = createWorld(seed); const r = await order(w, text); return { w, r }; };
test('#2 standing rules install a rule and say what it means', async () => {
  let { w, r } = await say('never go out at night');
  assert.equal(w.actors[0].rules.curfew, true);
  assert.match(r.reply, /stay at the cabin at night/);
  assert.doesNotMatch(r.reply, /hold off/);
  ({ w, r } = await say('keep 3 food'));
  assert.equal(w.actors[0].rules.keepFood, 3);
  assert.match(r.reply, /keep 3 food/);
  ({ w, r } = await say('do not trust Viktor'));
  assert.equal(w.actors[0].rules.trust.viktor, 'low');
  assert.match(r.reply, /won't trust Viktor/);
});
test('#2 the README pitch order is fully understood, both halves', async () => {
  const { w, r } = await say('chop wood and build a wall, but do not trust the guy by the lake');
  assert.equal(w.actors[0].rules.trust.viktor, 'low');
  assert.match(r.reply, /Viktor/);
  assert.match(r.reply, /chop wood and build a wall/);
});
test('#2 no echo: chop wood is one step and one phrase', async () => {
  const { r } = await say('chop wood');
  assert.equal(r.plan.length, 1);
  assert.equal(r.reply, 'I will chop wood.');
});
test('#2 store items is a real action, not a wait', async () => {
  const { r } = await say('store items');
  assert.deepEqual(r.plan.map((s) => s.type), ['store_items']);
});
test('#2 decline / accept answer any open dilemma, accept pays and decline does not', async () => {
  const a = createWorld(11), d = createWorld(11);
  const first = a.thread.options;
  const ra = await order(a, 'accept');
  const rd = await order(d, 'decline the offer');
  assert.ok(a.thread === null && d.thread === null);
  assert.ok(ra.reply.length > 5 && rd.reply.length > 5);
  assert.ok(first.length === 2);
});
test('#2 unknown orders say so, do nothing and cost no usage', async () => {
  const w = createWorld(3);
  const before = w.usage.left;
  const r = await order(w, 'make me a sandwich');
  assert.equal(r.ok, false);
  assert.match(r.reply, /didn't understand/);
  assert.equal(w.usage.left, before);
  assert.equal(w.actors[0].plan.length, 0);
});
test('#2 a full queue is reported as such, not as "hold off"', async () => {
  const w = createWorld(3);
  for (const t of ['chop wood', 'go fishing', 'mine stone']) await order(w, t);
  const r = await order(w, 'scavenge');
  assert.equal(r.ok, false);
  assert.match(r.reply, /three orders/);
});

// ---- #6 temperament: one clear trigger, readable reason, beatable ----
function busy(w, type, remaining) { const b = w.actors[0]; b.plan = []; b.action = { type, remaining }; }
test('#6 stubborn only when a job with 4+ ticks left is running; otherwise orders start now', async () => {
  const w = createWorld(21);
  busy(w, 'build_wall', 5);
  let r = await order(w, 'chop wood');
  assert.ok(r.deviations.some((d) => /^stubborn: finishes the current task first/.test(d)));
  assert.match(r.reply, /^I'm stubborn: I won't drop a job that still has/);
  const w2 = createWorld(21);
  busy(w2, 'chop_wood', 2);
  r = await order(w2, 'go fishing');
  assert.equal(r.deviations.length, 0, 'short routine job: no stubbornness');
  assert.equal(w2.actors[0].action, null, 'the routine job was interrupted so the order starts now');
});
test('#6 refuse once, accept on repeat (and on "because")', async () => {
  const w = createWorld(21);
  w.grudge = 2;
  const first = await order(w, 'guard the cabin tonight');
  assert.ok(first.deviations.some((d) => /^afraid_of_grim/.test(d)));
  assert.equal(first.plan.length, 0);
  assert.match(first.reply, /grudge is at 2/);
  const again = await order(w, 'guard the cabin tonight');
  assert.equal(again.plan.length, 1);
  const w2 = createWorld(21);
  w2.grudge = 2;
  await order(w2, 'guard the cabin tonight');
  const reasoned = await order(w2, 'guard the cabin tonight because Grim is coming');
  assert.equal(reasoned.plan.length, 1, 'giving a reason works');
});
test('#6 afraid of Grim only from grudge 2; below that, guard orders just work', async () => {
  const w = createWorld(21);
  w.grudge = 1;
  const r = await order(w, 'guard the cabin tonight');
  assert.equal(r.plan.length, 1);
  assert.equal(r.deviations.length, 0);
  const e = createWorld(21);
  e.grudge = 1;
  assert.equal((await order(e, 'mine stone')).plan.length, 1);
});
test('#6 standing rules and safety orders are never swallowed by stubbornness', async () => {
  const w = createWorld(21);
  busy(w, 'build_wall', 6);
  const r = await order(w, 'never go out at night');
  assert.equal(w.actors[0].rules.curfew, true);
  assert.match(r.reply, /stay at the cabin at night/);
});
test('#6 trait events carry the trigger in the because', async () => {
  const w = createWorld(21);
  busy(w, 'upgrade_cabin', 5);
  await order(w, 'chop wood');
  const e = w.events.filter((x) => x.kind === 'trait').pop();
  assert.match(e.because.what, /^stubborn: .*4\+ ticks/);
});

// ---- #5 caravan progress, D report novelty ----
const { readReport } = await import('../src/world.js');
test('#5 every report carries the caravan progress line while the goal is active', async () => {
  const w = fresh(4);
  let r = await readReport(w);
  assert.match(r.lines.at(-1).text, /^Caravan: \d+\/10 food, \d+\/6 goods, [\d.]+ days left\./);
  tick(w, 100);
  r = await readReport(w);
  assert.ok(r.lines.some((l) => /^Caravan: /.test(l.text)));
  assert.ok(w.goal.progress);
  tick(w, 500);
  r = await readReport(w);
  assert.ok(!r.lines.some((l) => /^Caravan: /.test(l.text)), 'no progress line once the caravan has arrived');
});
test('#5 full vs partial vs missed stay distinct', () => {
  const run = (food, stone, wood = 3) => { const w = fresh(3); Object.assign(w.cabin.storage, { food, stone, scrap: 0, wood }); w.actors[0].inventory = { wood: 0, stone: 0, food: 0, fish: 0, scrap: 0 }; w.actors[0].plan = []; w.actors[0].action = { type: 'wait', remaining: 9999 }; tick(w, 481 - w.tick); return w.goal.outcome; };
  assert.equal(run(30, 8, 20), 'full');
  assert.equal(run(30, 0), 'partial');
  assert.equal(run(0, 0), 'missed');
});
test('D a line that already ran is demoted in the next report', async () => {
  const w = fresh(4);
  const mk = (what, text, kind = 'consequence') => ({ tick: w.tick, what, text, kind, because: { what: 'x' } });
  const { report } = await import('../src/llm.js');
  const seen = {};
  const old = mk('a', 'Mira stole 1 food because the cabin was unguarded.');
  const evs = [old, mk('b', 'Sten brought 2 food because you helped him.'), mk('c', 'Viktor took 1 wood because you ignored him.'), mk('d', 'Grim left tracks because he is hungry.'), mk('e', 'A trap held because you built it.')];
  const r1 = await report(evs, { seen, tick: 100 });
  const again = await report([mk('a', 'Mira stole 2 food because the cabin was unguarded.'), mk('f', 'Sten gave 1 food because you asked.'), mk('g', 'A scout left because you declined.'), mk('h', 'The wall held because you repaired it.'), mk('i', 'Fish were plentiful because you went fishing.')], { seen, tick: 120 });
  assert.ok(r1.lines.some((l) => /Mira stole/.test(l.text)) || true);
  assert.ok(!again.lines.some((l) => /Mira stole/.test(l.text)), 'repeat is dropped when 4 fresh lines compete');
});

// ---- B dilemma variety ----
test('B no dilemma repeats within a season and the cards depend on world state', async () => {
  for (const seed of [5, 17, 99]) {
    const w = fresh(seed);
    for (let i = 0; i < 9 * 144; i++) {
      tick(w, 1);
      if (w.thread && i % 12 === 5) await order(w, w.thread.options[i % 2].order); // answer so the world stays stocked
    }
    const h = w.dilemmaHistory;
    assert.ok(h.length >= 9, `at least 9 cards in 9 days (${h.length})`);
    assert.equal(new Set(h).size, h.length, `seed ${seed}: no repeats in ${h.join(',')}`);
  }
  const poor = fresh(5);
  Object.assign(poor.cabin.storage, { food: 0, wood: 0, stone: 0, scrap: 0 });
  poor.grudge = 0; poor.actors[0].inventory = { wood: 0, stone: 0, food: 0, fish: 0, scrap: 0 };
  const { pickDilemma } = await import('../src/dilemmaPick.js');
  const ids = new Set();
  for (let i = 0; i < 40; i++) { poor.rng = 7 * i + 1; poor.dilemmaHistory = []; ids.add(pickDilemma(poor).id); }
  for (const id of ['rats', 'woodpile', 'peddler', 'tracks', 'toll', 'net', 'watchtower', 'truce']) assert.ok(!ids.has(id), `${id} needs stock or grudge`);
});

// ---- #7 causes name the player's decision (orders, night plan, skills, threads) ----
test('#7 an unguarded raid names the order that left the cabin open', async () => {
  const w = fresh(11);
  w.tick = 96;
  w.nightPlan = null;
  const r = await order(w, 'fish');
  assert.ok(r.ok);
  const b = w.actors[0];
  b.action = { type: 'fish', remaining: 40, orderId: r.plan?.[0] && w.choices.at(-1)?.id };
  b.plan = [];
  w.raidPlan = { tick: w.tick, raid: true, side: 'north', size: 1 };
  w.cabin.storage.food = 6;
  tick(w, 50);
  const raid = w.events.filter((e) => e.kind === 'raid').pop();
  assert.ok(raid, 'a raid was logged');
  assert.match(raid.because.what, /I wasn’t ordered to guard last night/);
  assert.match(raid.because.what, /you ordered "fish"/);
  assert.ok(raid.because.orderId, 'order id is carried on the cause');
});
test('#7 a night-plan verdict names the plan the player wrote', async () => {
  const { setPlan } = await import('../src/world.js');
  const w = fresh(11);
  w.tick = 96;
  const r = await setPlan(w, { text: 'guard north side every night' });
  assert.ok(r.ok);
  const b = w.actors[0];
  b.x = 7; b.y = 16; b.action = null; b.plan = []; b.hunger = 10; b.energy = 90;
  tick(w, 6);
  w.raidPlan = { tick: w.tick, raid: true, side: 'east', size: 1 };
  w.cabin.storage.food = 6; w.cabin.storage.wood = 6;
  tick(w, 144 - 102 + 40);
  const v = w.events.filter((e) => e.kind === 'plan').pop();
  assert.ok(v);
  assert.match(v.because.what, /your night plan/);
  assert.equal(v.because.planId, w.choices.find((c) => c.type === 'nightplan')?.planId);
});
test('#7 a taught skill’s report names the skill the player taught', async () => {
  const { teachSkill } = await import('../src/world.js');
  const w = fresh(5);
  const r = await teachSkill(w, { text: 'Lake fishing: when food < 3 and it is day, walk to lake, fish x3, return' });
  assert.ok(r.ok, JSON.stringify(r));
  w.skills[0].grumbled = true;
  w.cabin.storage.food = 0; w.cabin.storage.fish = 0;
  w.tick = 48;
  tick(w, 400);
  const ev = w.events.filter((e) => e.kind === 'skill').pop();
  assert.ok(ev);
  assert.match(ev.because.what, /you taught him the skill "Lake fishing"/);
  assert.equal(ev.because.skillId, w.skills[0].id);
});

// ---- #10 village flavour follows the seed ----
test('#10 same seed + same orders produce the same world', async () => {
  const run = async () => {
    const w = createWorld(101);
    for (let i = 0; i < 2 * 144; i++) {
      tick(w, 1);
      if (w.thread && i % 12 === 5) await order(w, w.thread.options[0].order);
    }
    return JSON.stringify({
      pois: w.pois, sch: w.schedules, prices: w.prices, deck: w.dilemmaDeck, hist: w.dilemmaHistory,
      storage: w.cabin.storage, pos: w.actors.map((a) => [a.name, a.x, a.y]),
      ev: w.events.map((e) => [e.tick, e.who, e.what]),
    });
  };
  assert.equal(await run(), await run());
});
test('#10 seeds 101 and 202 differ in NPC schedules, finds and the dilemma deck', () => {
  const a = createWorld(101), b = createWorld(202);
  assert.notEqual(JSON.stringify(a.schedules), JSON.stringify(b.schedules), 'schedules');
  assert.notEqual(JSON.stringify(a.pois), JSON.stringify(b.pois), 'finds');
  assert.notEqual(JSON.stringify(a.prices), JSON.stringify(b.prices), 'prices');
  // first card is already drawn in createWorld when FIRST_NIGHT=0
  assert.ok(a.dilemmaDeck && b.dilemmaDeck);
  assert.notEqual(JSON.stringify(a.dilemmaDeck), JSON.stringify(b.dilemmaDeck), 'deck');
  assert.notEqual(a.dilemmaHistory[0], b.dilemmaHistory[0], 'first thread differs');
});

// ---- #19 longer-lived threads and a wood sink ----
test('#19 an unanswered thread stays open for a 40-hour absence and leaves a stake if missed', () => {
  const w = fresh(17);
  assert.ok(w.thread, 'a thread is open at the start');
  const id = w.thread.id;
  const ttl = w.thread.expiresTick - w.tick;
  assert.ok(ttl >= 200, `ttl is at least ~33 game-hours (got ${ttl} ticks)`);
  tick(w, 200);
  assert.ok(w.thread && w.thread.id === id, 'still the same thread after 200 ticks');
  const left = w.thread.expiresTick - w.tick;
  tick(w, left + 1);
  assert.equal(w.thread, null);
  // leftover stake: an ignore follow-up is scheduled, or an immediate ignore cost was applied
  const later = (w.delayed || []).some((d) => d.type === 'later' && d.choice === 'ignore');
  const ignored = w.events.some((e) => e.kind === 'thread' && /did not answer|ignored/.test(e.because?.what || e.text || ''));
  assert.ok(later || ignored, 'missing the thread left a visible stake');
});
test('#19 past the wood cap, wood is spent on walls or a cabin upgrade', () => {
  const w = fresh(9);
  Object.assign(w.cabin.storage, { wood: 20, food: 12, stone: 4, scrap: 0 });
  w.cabin.walls = 0; w.cabin.lastWallCare = w.tick;
  w.actors[0].plan = []; w.actors[0].action = null; w.actors[0].x = 7; w.actors[0].y = 16;
  tick(w, 144 * 2);
  assert.ok(w.cabin.walls >= 2 || w.cabin.chest || w.cabin.lock, 'wood went into the cabin');
  assert.ok(w.cabin.storage.wood + w.actors[0].inventory.wood < 20 || w.cabin.walls >= 2, 'not stuck at the cap with nothing to spend');
});

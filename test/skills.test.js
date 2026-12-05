import test from 'node:test';
import assert from 'node:assert/strict';
process.env.LLM_DISABLED = '1';
const { createWorld, tick, ensureState, addSkill, useSkillNow } = await import('../src/sim.js');
const { teachSkill, order, skillsView } = await import('../src/world.js');
const S = await import('../src/skills.js');

const fresh = (seed = 5) => ensureState(createWorld(seed));
const LAKE = 'Lake fishing: when food < 3 and it is day, walk to lake, fish x3, return';

test('regex parser reads name, trigger and steps; validator accepts', () => {
  const p = S.parseSkillText(LAKE);
  assert.equal(p.name, 'Lake fishing');
  assert.deepEqual(p.when, [{ k: 'food', op: '<', v: 3 }, { k: 'time', v: 'day' }]);
  const v = S.validateSkill(p, []);
  assert.ok(v.ok, v.errors.join());
  assert.equal(v.skill.steps.filter((s) => s.type === 'fish').length, 3);
  assert.equal(v.skill.path, 'angler');
});
test('validator rejects unknown actions, places and people', () => {
  assert.equal(S.validateSkill({ name: 'x1', steps: [{ type: 'teleport' }] }, []).ok, false);
  assert.equal(S.validateSkill({ name: 'x1', steps: [{ type: 'walk_to', region: 'moon' }] }, []).ok, false);
  assert.equal(S.validateSkill({ name: 'x1', steps: [{ type: 'steal_from', npc: 'Nobody' }] }, []).ok, false);
  assert.equal(S.validateSkill({ name: 'x1', when: [{ k: 'gold', op: '<', v: 3 }], steps: [{ type: 'fish' }] }, []).ok, false);
});
test('skill fires on its trigger while away, gains are reported, practice rises', async () => {
  const w = fresh();
  const r = await teachSkill(w, { text: LAKE });
  assert.ok(r.ok, JSON.stringify(r));
  const b = w.actors[0];
  w.skills[0].grumbled = true; // skip the stubborn first-use grumble (covered by its own test); skills outrank the default routine
  w.cabin.storage.food = 0; w.cabin.storage.fish = 0;
  w.tick = 48; // daylight
  tick(w, 400);
  const sk = w.skills[0];
  assert.ok(sk.uses >= 1, 'skill used at least once');
  const ev = w.events.filter((e) => e.kind === 'skill');
  assert.ok(ev.length && /^Used Lake fishing/.test(ev[0].text) && ev[0].because);
  sk.uses = 2; tick(w, 1); sk.uses = 3; ensureState(w);
  assert.equal(sk.level, 2);
});
test('stubborn: first use of a new skill is preceded by a grumble with a because', async () => {
  const w = fresh();
  await teachSkill(w, { text: LAKE });
  w.cabin.storage.food = 0; w.cabin.storage.fish = 0; w.tick = 48;
  tick(w, 30);
  const g = w.events.find((e) => /grumbled/.test(e.what));
  assert.ok(g && g.because.what.startsWith('stubborn'));
});
test('steal skill: risk, notoriety, emerging title, NPC reactions', async () => {
  const w = fresh(7);
  const r = await teachSkill(w, { text: 'Pickpocket: walk to lake, steal from Viktor x2, return' });
  assert.ok(r.ok, JSON.stringify(r));
  assert.equal(w.skills[0].path, 'thief');
  w.skills[0].uses = 1; w.skills[0].grumbled = true;
  for (let i = 0; i < 4; i++) { useSkillNow(w, 'Pickpocket'); tick(w, 60); w.actors[0].plan = []; }
  assert.ok(w.rep.notoriety > 0, 'notoriety rose');
  assert.ok(w.events.some((e) => /stole|caught stealing/.test(e.what)), 'steal resolved');
  assert.equal(w.title.title, 'Bosse the Thief');
  assert.ok(w.events.some((e) => /offered to team up/.test(e.what)), 'Mira reacts');
});
test('usage: orders, skills and MCP share one pool; skills cost more but run free; refills at midnight', async () => {
  const w = fresh();
  const max = w.usage.max;
  const r1 = await teachSkill(w, { text: LAKE });
  assert.equal(w.usage.left, max - 3, 'teaching costs 3');
  assert.equal(r1.usage.left, max - 3);
  const before = w.usage.left;
  w.skills[0].grumbled = true;
  w.cabin.storage.food = 0; w.cabin.storage.fish = 0; w.tick = 40;
  tick(w, 90);
  assert.ok(w.skills[0].uses >= 1, 'skill ran');
  assert.equal(w.usage.left, before, 'autonomous skill runs are free');
  w.usage.left = 2;
  w.usage.day = Math.floor(w.tick / 144);
  assert.equal((await order(w, 'chop wood')).ok !== false, true);
  const low = await order(w, 'fish');
  assert.match(low.reply, /running low|out of usage/);
  const none = await order(w, 'mine stone');
  assert.equal(none.ok, false);
  assert.match(none.message, /usage is spent/);
  const t = await teachSkill(w, { text: 'Another: fish' });
  assert.equal(t.ok, false);
  w.tick = Math.ceil((w.tick + 1) / 144) * 144;
  ensureState(w);
  assert.equal(w.usage.left, w.usage.max, 'refilled at midnight');
});
test('teach-by-doing offers Save-as-skill after two orders in a row', async () => {
  const w = fresh();
  await order(w, 'go fishing');
  await order(w, 'chop wood');
  const v = skillsView(w);
  assert.ok(v.offer && v.offer.steps.length >= 2);
});
test('report merges repeated skill use into one line', () => {
  const ev = [1, 2].map((t) => ({ kind: 'skill', skillId: 's1', skillName: 'Lake fishing', runGain: { fish: 2 }, runFails: 0, tick: t, text: 'x', because: 'y' }));
  const m = S.mergeSkillEvents(ev);
  assert.equal(m.length, 1);
  assert.equal(m[0].text, 'Used Lake fishing x2: +4 fish');
});
test('Viktor charges a surcharge once Bosse has been stealing', () => {
  const w = fresh();
  const [b, v] = [w.actors[0], w.actors.find((a) => a.name === 'Viktor')];
  w.rep.notoriety = 3;
  b.x = v.x; b.y = v.y; b.inventory.fish = 6; v.inventory.food = 5; v.inventory.fish = 0;
  b.plan = [{ type: 'trade_with', npc: 'Viktor', give: 'fish', want: 'food' }];
  tick(w, 4);
  const e = w.events.find((x) => /surcharge/.test(x.what));
  assert.ok(e && /stealing/.test(e.because.what), 'surcharge with a because');
});
test('Grim sometimes holds back from raiding a known thief, and says why', () => {
  let held = 0;
  for (let seed = 1; seed <= 24; seed++) {
    const w = fresh(seed);
    w.title = { path: 'thief', title: 'Bosse the Thief' };
    w.rep.notoriety = 5; w.grudge = 0; w.tick = 119;
    tick(w, 2);
    const e = w.events.find((x) => /held back from raiding/.test(x.what));
    if (e) { held++; assert.match(e.because.what, /respects Bosse the Thief/); assert.ok(!w.actors.find((a) => a.name === 'Grim').raiding); }
  }
  assert.ok(held > 3, 'Grim hesitated in some seeds: ' + held);
});

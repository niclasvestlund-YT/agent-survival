import { becauseOf } from './cause.js';
// Season goal (minimal): get Bosse and the camp through winter. Winter starts on a fixed day, each cold night
// burns firewood and food, the season ends with a score (survived) or a eulogy (died).
export const WINTER_START = 1296; // Day 10 00:00 (matches the "winter is coming" deadline)
export const WINTER_NIGHTS = 5;
export const WINTER_END = WINTER_START + WINTER_NIGHTS * 144;
// The cold deepens each night: more firewood, more food and a stronger wall are needed.
export const needsFor = (n) => ({ wood: 10 + 4 * n, food: 3 + n, wall: Math.min(5, 1 + n) });
// In winter the lake is iced over and the cold slows the axe, so the stores have to be built before the frost.
export const chopYield = (w, base) => (w.winter ? Math.max(1, Math.floor(base / 2)) : base);
export const fishYield = (w, roll) => (w.winter ? (roll < 0.4 ? 3 : 0) : roll < 0.9 ? 5 : 0);
export const NIGHT_NEEDS = needsFor(1);

const day = (tick) => Math.floor(tick / 144) + 1;

export function winterView(w) {
  const x = w.winter;
  const b = w.actors[0];
  const st = w.cabin.storage;
  return {
    started: !!x,
    startsDay: day(WINTER_START),
    endsDay: day(WINTER_END),
    night: x ? Math.min(WINTER_NIGHTS, Math.floor((w.tick - WINTER_START) / 144) + 1) : 0,
    nights: WINTER_NIGHTS,
    perNight: NIGHT_NEEDS,
    stock: { wood: st.wood + b.inventory.wood, food: st.food + st.fish + b.inventory.food + b.inventory.fish },
    wall: w.cabin.walls,
    over: !!w.season?.over,
    outcome: w.season?.outcome || null,
  };
}

function lastWords(w) {
  const t = w.title?.path;
  if (t === 'thief') return 'He always said the best things in life were borrowed.';
  if (t === 'trader') return 'He swore every deal he ever made was fair, more or less.';
  if (t === 'builder') return 'He left the walls a little taller than he found them.';
  if (t === 'angler') return 'The lake will miss him, or at least the fish will not.';
  return 'He was stubborn to the end, and kind of fond of the wood pile.';
}
export function composeEulogy(w, cause) {
  const b = w.actors[0];
  const name = w.title?.title || 'Bosse';
  const steals = w.choices.filter((c) => c.type === 'steal').length;
  const skills = w.skills || [];
  const best = [...skills].sort((a, c) => (c.uses || 0) - (a.uses || 0))[0];
  const lines = [
    `${name} died on Day ${day(w.tick)} ${cause.because}.`,
    `He lasted ${day(w.tick) - 1} days${best ? `, his best skill was ${best.name} (level ${best.level}, used ${best.uses || 0} times)` : ''}${steals ? ` and he stole ${steals} time${steals > 1 ? 's' : ''}` : ''}.`,
    lastWords(w),
  ];
  return { name, text: lines.join(' '), lines, cause: cause.what, tick: w.tick };
}
export function scoreSeason(w) {
  const v = winterView(w);
  const allies = w.actors.filter((a) => a.ally).length;
  const parts = {
    survived: 60,
    health: Math.round(w.actors[0].hp / 2),
    unhurt_nights: (w.winter?.nights || []).filter((x) => x.damage === 0).length * 10,
    food: Math.min(20, v.stock.food),
    firewood: Math.min(20, v.stock.wood),
    walls: v.wall * 8,
    fields: (w.build?.fields?.length || 0) * 5,
    allies: allies * 10,
    skills: Math.min(20, (w.skills || []).reduce((n, s) => n + (s.level || 1), 0) * 2),
    caravan: w.goal?.outcome === 'full' ? 15 : w.goal?.outcome === 'partial' ? 5 : 0,
  };
  const score = Object.values(parts).reduce((a, b) => a + b, 0);
  return { score, parts };
}

/** Called once per tick after the day's other rules. `log(w, who, what, where, extra)` is sim's logger. */
export function seasonStep(w, log, where) {
  // SEASON=0 switches the season off (dev only).
  if (process.env.SEASON === '0') return;
  const b = w.actors[0];
  if (w.season?.over) return;
  // Death: hunger, cold and scavenging injuries can kill; raids and thieving never reduce hp below 1.
  if (b.hp <= 0 && !b.dead) {
    const cause = b.lastDamage || { what: 'hunger', because: 'of hunger' };
    b.dead = true;
    b.action = null;
    b.plan = [];
    w.nightPlan = null;
    const eulogy = composeEulogy(w, cause);
    w.season = { over: true, outcome: 'died', tick: w.tick, eulogy, score: 0 };
    w.legacy = [...(w.legacy || []), { name: eulogy.name, outcome: 'died', day: day(w.tick), cause: cause.what }];
    log(w, 'Bosse', 'died', where('cabin'), {
      kind: 'death',
      because: { what: cause.because ? `he died ${cause.because}` : cause.what },
      text: eulogy.text,
    });
    return;
  }
  if (w.tick === WINTER_START && !w.winter) {
    const v = winterView({ ...w, winter: {} });
    w.winter = { startTick: w.tick, frozen: true, stockAtStart: v.stock, total: WINTER_NIGHTS, wallAtStart: w.cabin.walls, nights: [] };
    const needsOk = v.stock.wood >= 15 && v.stock.food >= 20 && w.cabin.walls >= 2;
    log(w, 'Bosse', 'winter began', where('cabin'), {
      kind: 'winter',
      because: { what: needsOk ? 'you stocked up in time' : `the camp only had ${v.stock.wood} wood, ${v.stock.food} food and wall level ${w.cabin.walls}` },
      text: `Winter has begun. We have ${v.stock.wood} wood, ${v.stock.food} food and wall level ${w.cabin.walls}; the cold gets worse every night: night one burns ${NIGHT_NEEDS.wood} wood and ${NIGHT_NEEDS.food} food, and by night five it takes ${needsFor(5).wood} wood, ${needsFor(5).food} food and wall level ${needsFor(5).wall}.`,
    });
  }
  if (w.winter && w.tick > WINTER_START && w.tick <= WINTER_END && w.tick % 144 === 0) {
    const st = w.cabin.storage;
    const n = Math.floor((w.tick - WINTER_START) / 144);
    const need = needsFor(n);
    const woodMissing = Math.max(0, need.wood - st.wood);
    st.wood -= need.wood - woodMissing;
    let foodMissing = need.food;
    for (const k of ['food', 'fish']) {
      const take = Math.min(st[k], foodMissing);
      st[k] -= take;
      foodMissing -= take;
    }
    const wallGap = Math.max(0, need.wall - w.cabin.walls);
    const raw = woodMissing * 9 + wallGap * 20 + foodMissing * 6;
    const damage = Math.round(raw * (b.hp < 50 ? 1.5 : 1)); // frostbite: a weakened Bosse suffers more
    w.winter.nights.push({ tick: w.tick, need, woodMissing, foodMissing, wallGap, damage });
    if (damage > 0) {
      b.hp = Math.max(0, b.hp - damage);
      const why = [woodMissing && `the cabin was ${woodMissing} wood short`, foodMissing && `${foodMissing} food short`, wallGap && `the wall was ${wallGap} level${wallGap > 1 ? 's' : ''} too low`].filter(Boolean).join(' and ');
      b.lastDamage = { what: 'the cold', because: `of the cold on winter night ${n} because ${why}` };
      log(w, 'Bosse', 'cold night hurt', where('cabin'), {
        kind: 'winter',
        because: becauseOf(w, why, 'winter'),
        text: `Winter night ${n} hurt Bosse (-${damage} health) because ${why}.`,
      });
    } else
      log(w, 'Bosse', 'cold night survived', where('cabin'), {
        kind: 'winter',
        because: { what: 'the camp had enough firewood, food and wall' },
        text: `Winter night ${n} passed safely because the camp had enough firewood, food and wall (${need.wood} wood, ${need.food} food, wall ${need.wall}).`,
      });
  }
  if (w.winter && w.tick >= WINTER_END && !w.season && b.hp > 0) {
    const { score, parts } = scoreSeason(w);
    const hurt = w.winter.nights.filter((x) => x.damage > 0).length;
    w.season = { over: true, outcome: 'survived', tick: w.tick, score, parts };
    w.legacy = [...(w.legacy || []), { name: w.title?.title || 'Bosse', outcome: 'survived', day: day(w.tick), score }];
    log(w, 'Bosse', 'survived the winter', where('cabin'), {
      kind: 'winter',
      because: { what: hurt ? `${hurt} of ${WINTER_NIGHTS} nights hurt but the camp held` : 'the camp was well prepared' },
      text: `${w.title?.title || 'Bosse'} and the camp survived the winter with a score of ${score}.`,
    });
  }
}

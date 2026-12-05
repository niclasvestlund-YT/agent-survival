// Seed-derived village flavour (issue #10). Same seed => same village; different seeds
// should not share NPC schedules, finds, prices, or the dilemma deck. Uses a private
// stream derived from the world seed so mid-run `w.rng` (raids, fishing) is not shifted
// by how many rolls we take at init.

const stream = (seed, salt) => {
  const s = { rng: (seed >>> 0) ^ salt };
  return () => (s.rng = (Math.imul(s.rng, 1664525) + 1013904223) >>> 0) / 4294967296;
};
const pick = (n, arr) => arr[Math.floor(n() * arr.length)];

const MIRA_ROUTES = [
  ['town', 'mountain', 'town'],
  ['town', 'forest', 'lake'],
  ['mountain', 'town', 'forest'],
  ['lake', 'town', 'mountain'],
  ['forest', 'town', 'mountain'],
];
const VIKTOR_DAYS = ['fish', 'fish', 'scavenge', 'fish'];
const STEN_DAYS = [
  { day: 'mine_stone' },
  { day: 'mine_stone' },
  { morning: 'chop_wood', afternoon: 'mine_stone' },
  { day: 'mine_stone' },
];
const GRIM_DAYS = ['town', 'town', 'mountain', 'forest'];

/** Apply seed-derived POIs, NPC schedules, prices and a shuffled dilemma deck. */
export function seedVillage(w) {
  const n = stream(w.seed ?? 42, 0xc0ffee);
  // Keep the three named finds near their regions so they can still be stumbled on, but vary loot and amount.
  const jitter = () => Math.floor(n() * 3) - 1;
  const lootOf = (fallback) => (n() < 0.65 ? fallback : pick(n, ['food', 'wood', 'scrap', 'stone']));
  w.pois = [
    { name: 'crate', x: 20 + jitter(), y: 22 + jitter(), loot: lootOf('food'), amount: 1 + Math.floor(n() * 4) },
    { name: 'campfire', x: 14 + jitter(), y: 10 + jitter(), loot: lootOf('wood'), amount: 1 + Math.floor(n() * 3) },
    { name: 'hidden stash', x: 32 + jitter(), y: 7 + jitter(), loot: lootOf('scrap'), amount: 2 + Math.floor(n() * 3) },
  ];
  w.schedules = {
    Mira: { dests: pick(n, MIRA_ROUTES), homeFrom: 96 + Math.floor(n() * 24), homeUntil: 10 + Math.floor(n() * 10) },
    Viktor: { day: pick(n, VIKTOR_DAYS), night: n() < 0.3 ? 'sleep' : 'wait' },
    Sten: { ...pick(n, STEN_DAYS), night: 'sleep' },
    Grim: { day: pick(n, GRIM_DAYS), night: n() < 0.2 ? 'forest' : 'cabin' },
  };
  w.prices = {
    viktorCheat: Math.round((0.25 + n() * 0.45) * 100) / 100,
  };
  return w;
}

/** Fisher–Yates shuffle of dilemma ids, private stream, stable for a seed. */
export function dilemmaDeck(w, ids) {
  if (w.dilemmaDeck) return w.dilemmaDeck;
  const n = stream(w.seed ?? 42, 0xd1e11a);
  const deck = ids.slice();
  for (let i = deck.length - 1; i > 0; i--) {
    const j = Math.floor(n() * (i + 1));
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }
  return (w.dilemmaDeck = deck);
}

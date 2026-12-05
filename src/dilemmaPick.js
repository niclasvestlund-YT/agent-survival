// Dilemma selection (issue B): the base library plus the extra pack, conditional on world state, and
// no repeats within a season (history resets with a new world). Falls back to the least recently used card.
import { library } from './dilemmas.js';
import { EXTRA } from './dilemma-pack.js';
import { dilemmaDeck } from './village.js';
if (!library.some((d) => d.id === EXTRA[0].id)) library.push(...EXTRA);
export function pickDilemma(w) {
  const history = w.dilemmaHistory || [];
  const b = w.actors[0], c = w.cabin.storage;
  const eligible = (d) => {
    if (d.when) return d.when(w);
    if (d.id === 'storm') return w.cabin.walls > 0;
    if (d.id === 'sick_sten') return !w.actors.find((a) => a.name === 'Sten').ally;
    if (d.id === 'truce') return w.grudge > 0;
    if (d.id === 'map' || d.id === 'scout') return c.wood + b.inventory.wood > 0;
    return true;
  };
  const live = library.filter((d) => !d.hidden && eligible(d));
  let pool = live.filter((d) => !history.includes(d.id));
  if (!pool.length) {
    const lastUse = (d) => history.lastIndexOf(d.id);
    pool = [...live].sort((x, y) => lastUse(x) - lastUse(y)).slice(0, 3); // least recently used
  }
  if (!pool.length) pool = library.filter((d) => !d.hidden).slice(0, 1);
  // Walk a seed-shuffled deck so two seeds do not share a thread schedule (issue #10).
  // Eligibility and the no-repeat history still apply. Mid-run w.rng is left alone.
  const order = dilemmaDeck(w, library.map((d) => d.id));
  const ranked = [...pool].sort((a, b) => order.indexOf(a.id) - order.indexOf(b.id));
  return ranked[0];
}

// Fabel-bot regression (reviewer "Fabel"): lazy vs smart over a full season.
// Lazy: order "fish" once a day, always pick the first dilemma option, never order walls or a night plan.
// Smart: night plan, walls, stock food/wood, pick the survival-better dilemma option, teach a fishing skill.
// Does not change winter/threat/pace; it only records numbers. Usage:
//   node playtest/fabel.mjs [outfile.md]
process.env.LLM_DISABLED = '1';
import fs from 'node:fs';
import { createWorld, tick } from '../src/sim.js';
import { order, setPlan, teachSkill, readReport } from '../src/world.js';
import { definition } from '../src/dilemmas.js';
import { laterFor } from '../src/followups.js';
import { WINTER_END, scoreSeason } from '../src/winter.js';

const dayOf = (t) => Math.floor(t / 144) + 1;
const stocks = (w) => {
  const c = w.cabin.storage, b = w.actors[0].inventory;
  return {
    food: c.food + c.fish + b.food + b.fish,
    wood: c.wood + b.wood,
    stone: c.stone + b.stone,
    walls: w.cabin.walls,
    hp: Math.round(w.actors[0].hp),
  };
};
const scoreEff = (eff = {}) =>
  (eff.wall || 0) * 6 + (eff.food || 0) * 2 + (eff.wood || 0) + (eff.stone || 0) + (eff.scrap || 0)
  + (eff.ally ? 8 : 0) + (eff.unally ? -8 : 0) + (eff.grudge || 0) * -4 + (eff.debt ? -10 : 0)
  + (eff.raidHold ? 5 : 0) + (eff.settleDebt ? 3 : 0);

function smartOrder(thread, w) {
  const d = definition(thread);
  if (!d) return thread.options[0].order;
  const food = stocks(w).food;
  let best = 0, bestS = -1e9;
  d.options.forEach((o, i) => {
    const later = laterFor(d.id, o[0]);
    let s = scoreEff(o[5]) + scoreEff(later?.effect);
    // A loan is worth taking when the pantry is thin; debt is cheaper than a hungry winter.
    if (o[5]?.debt && food < 12) s += 8;
    if ((o[5]?.food || 0) > 0 && food < 16) s += 4;
    if (s > bestS) { bestS = s; best = i; }
  });
  return d.options[best][2];
}

async function play(seed, style) {
  const w = createWorld(seed);
  const days = [];
  let lastDay = dayOf(w.tick);
  let fishToday = false;
  let taught = false;
  let planned = false;
  const start = w.tick;
  // Cap a little past winter's end so the season can close.
  const limit = WINTER_END + 12;
  while (w.tick < limit && !w.season?.over) {
    const day = dayOf(w.tick);
    if (day !== lastDay) {
      fishToday = false;
      lastDay = day;
    }
    const dawn = w.tick % 144 === 36;
    if (dawn || w.tick === start) {
      const report = await readReport(w);
      const st = stocks(w);
      const newLines = (report.lines || []).filter((l) => l.kind !== 'quiet' && !/^Caravan: /.test(l.text || ''));
      days.push({
        day,
        tick: w.tick,
        ...st,
        alive: !w.actors[0].dead,
        reportLines: newLines.length,
        reportTexts: newLines.map((l) => l.text),
        thread: w.thread?.dilemmaId || null,
        caravan: w.goal?.outcome || w.goal?.status,
      });
    }
    if (style === 'smart' && !planned) {
      const r = await setPlan(w, { text: 'guard the cabin every night, flee if 3+ come' });
      planned = !!r?.ok;
    }
    if (style === 'smart' && !taught) {
      const r = await teachSkill(w, { text: 'Lake fishing: when food < 3 and it is day, walk to lake, fish x3, return' });
      taught = !!r?.ok;
    }
    if (w.thread) {
      const text = style === 'lazy' ? w.thread.options[0].order : smartOrder(w.thread, w);
      await order(w, text);
    }
    // One order a day, at mid-morning (08:00 is tick % 144 === 48).
    if (w.tick % 144 === 48 && !fishToday) {
      fishToday = true;
      if (style === 'lazy') await order(w, 'fish');
      else {
        const st = stocks(w);
        // Winter starts day 10 and burns 14–30 wood a night; a smart player hoards firewood after day 7
        // and only spends wood on walls when the reserve stays above the next night's need.
        const winterSoon = day >= 8;
        const reserve = winterSoon ? 20 : 8;
        const wallTarget = winterSoon ? 5 : 4;
        if (!winterSoon && st.wood >= 6 && st.stone >= 2 && day <= 7) await order(w, 'upgrade the cabin');
        else if (st.walls < wallTarget && st.wood >= 2 + reserve) await order(w, st.walls < 2 ? 'repair the wall' : 'build the wall');
        else if (st.food < (winterSoon ? 16 : 10)) await order(w, 'fish');
        else if (st.wood < (winterSoon ? 30 : 18)) await order(w, 'chop wood');
        else await order(w, 'store supplies');
      }
    }
    tick(w, 1);
  }
  if (!w.season?.over && w.tick >= WINTER_END) {
    // one more tick to let seasonStep close the book if we landed exactly on the end
    tick(w, 4);
  }
  const end = stocks(w);
  const scored = w.season?.outcome === 'survived' ? (w.season.score ?? scoreSeason(w).score) : (w.season?.score ?? 0);
  // Novelty: unique normalized report lines / all collected report lines
  const norm = (t) => (t || '').toLowerCase().replace(/\d+/g, '#').replace(/\b(mira|grim|sten|viktor|bosse)\b/g, 'npc');
  const all = days.flatMap((d) => d.reportTexts);
  const unique = new Set(all.map(norm));
  const routineWalls = (w.events || []).filter((e) => /built wall|repaired the cabin walls/.test(e.what)).length;
  return {
    seed, style,
    outcome: w.season?.outcome || (w.actors[0].dead ? 'died' : 'unfinished'),
    score: scored,
    parts: w.season?.parts || null,
    daysLived: dayOf(w.tick) - 1,
    end, uniqueReports: unique.size, reportLines: all.length,
    novelty: all.length ? Math.round((unique.size / all.length) * 100) : 0,
    routineWalls, wallsEnd: end.walls,
    skills: (w.skills || []).map((s) => s.name),
    history: w.dilemmaHistory || [],
    days,
  };
}

const seeds = [101, 202];
const rows = [];
for (const seed of seeds)
  for (const style of ['lazy', 'smart'])
    rows.push(await play(seed, style));

const line = (r) =>
  `| ${r.seed} | ${r.style} | ${r.outcome} | ${r.score} | ${r.daysLived} | ${r.end.hp} | ${r.end.food} | ${r.end.wood} | ${r.wallsEnd} | ${r.routineWalls} | ${r.uniqueReports}/${r.reportLines} (${r.novelty}%) | ${(r.parts && r.outcome === 'survived') ? Object.entries(r.parts).map(([k, v]) => `${k}:${v}`).join(', ') : '—'} |`;

let md = `# Fabel-bot regression (lazy vs smart, full season)

Lazy: order \`fish\` once a day, always take the first dilemma option, never order walls or a night plan.
Smart: night plan (guard the cabin, flee at 3+), teach a fishing skill, build or repair walls, keep food and wood up, pick the dilemma option with the better survival effect.
Seeds 101 and 202, \`LLM_DISABLED=1\`, through winter end (or death). Winter/threat/pace were not changed in this harness.

| seed | style | outcome | score | days lived | end hp | end food | end wood | walls | wall jobs (any source) | unique / report lines (novelty) | score parts |
|---|---|---|---|---|---|---|---|---|---|---|---|
`;
for (const r of rows) md += line(r) + '\n';

md += `\n## Per-day (walls / food / hp / new report lines)\n\n`;
for (const r of rows) {
  md += `### seed ${r.seed} ${r.style} — ${r.outcome}, score ${r.score}\n\n`;
  md += `| day | walls | food | wood | hp | report lines |\n|---|---|---|---|---|---|\n`;
  for (const d of r.days) md += `| ${d.day} | ${d.walls} | ${d.food} | ${d.wood} | ${d.hp} | ${d.reportLines} |\n`;
  md += '\n';
}

// Did lazy coast?
md += '## Does lazy clearly do worse?\n\n';
for (const seed of seeds) {
  const L = rows.find((r) => r.seed === seed && r.style === 'lazy');
  const S = rows.find((r) => r.seed === seed && r.style === 'smart');
  const better = (S.outcome === 'survived' && L.outcome !== 'survived') || (S.score > L.score && S.outcome === L.outcome) || (S.wallsEnd > L.wallsEnd && S.score >= L.score);
  md += `- Seed ${seed}: lazy ${L.outcome} ${L.score} (walls ${L.wallsEnd}, routine/order wall jobs ${L.routineWalls}) vs smart ${S.outcome} ${S.score} (walls ${S.wallsEnd}). ${better ? 'Smart finishes ahead.' : 'Smart did not clearly beat lazy — see notes.'}\n`;
}

console.log(md);
const out = process.argv[2] || new URL('./FABEL.md', import.meta.url).pathname;
fs.writeFileSync(out, md);
const json = new URL('./fabel.json', import.meta.url).pathname;
fs.writeFileSync(json, JSON.stringify(rows.map(({ days, ...rest }) => ({ ...rest, days: days.map(({ reportTexts, ...d }) => d) })), null, 2));

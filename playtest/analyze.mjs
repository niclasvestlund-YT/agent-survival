// Computes playtest metrics from playtest/logs/*.json -> playtest/metrics.json + playtest/METRICS.md
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const DIR = path.dirname(fileURLToPath(import.meta.url));
const LOGS = process.env.PT_LOGS || path.join(DIR, 'logs');
const files = fs
  .readdirSync(LOGS)
  .filter((f) => f.endsWith('.json'))
  .sort();
// Heuristics on the English `because` text of each report line (the game ships English only).
const GENERIC = /an earlier meeting or a chance|no notable events|the caravan goal|^$/i;
const PLAYER_LINK =
  /\b(you|your|player|ordered|orders?|chose|declin\w*|accept\w*|taught|skill|night plan|plan said|rule|did not answer|ignored|told him|sent him)\b/i;
const norm = (t) =>
  t
    .toLowerCase()
    .replace(/\d+/g, '#')
    .replace(/day # \d\d:\d\d/g, 'day # time')
    .replace(/\b(mira|grim|sten|viktor|bosse)\b/g, 'NPC');
const out = { seeds: {} };
const allLines = [];
for (const f of files) {
  const d = JSON.parse(fs.readFileSync(path.join(LOGS, f)));
  const days = 4,
    S = d.samples,
    fin = d.finalState;
  const orders = d.log.filter((l) => l.type === 'order'),
    answers = d.log.filter((l) => l.type === 'thread_answer');
  const dayOf = (t) => Math.min(days - 1, Math.floor((t - d.startTick) / 144));
  const perDay = Array(days).fill(0);
  for (const o of orders) {
    const s = d.log
      .slice(0, d.log.indexOf(o))
      .filter((l) => l.type === 'session')
      .at(-1);
    perDay[dayOf(s.tick)]++;
  }
  // order quality: no-ops (nothing queued, no rule) and trait refusals/deviations
  const answered = new Set(answers.map((a) => a.thread?.id));
  const noop = orders.filter((o) => {
    const r = o.result || {};
    if (['dilemma', 'nightplan', 'skill'].includes(r.source)) return false;
    if (r.ok === false) return true; // rejected (e.g. queue full / out of usage): nothing happened
    return !(r.plan || []).some((st) => st.type !== 'wait') && !Object.keys(r.rules || {}).some((k) => {
      const v = r.rules[k];
      return Array.isArray(v) ? v.length : v && typeof v === 'object' ? Object.keys(v).length : v !== undefined;
    });
  }).length;
  const refused = orders.filter((o) => (o.result?.deviations || []).some((x) => /^(stubborn|afraid_of_grim|greedy)/.test(x) && !/finishes the current task/.test(x))).length;
  const stubbornFinish = orders.filter((o) => (o.result?.deviations || []).some((x) => /finishes the current task/.test(x))).length;
  // reports
  const reports = d.log.filter((l) => l.type === 'report').map((l) => l.result);
  let lines = 0,
    surprising = 0,
    tracedPlayer = 0,
    tracedWorld = 0,
    generic = 0,
    quiet = 0,
    progressLines = 0,
    offerLines = 0;
  const kinds = {};
  const rep = [];
  for (const r of reports)
    for (const l of r.lines || []) {
      lines++;
      kinds[l.kind] = (kinds[l.kind] || 0) + 1;
      allLines.push({ seed: d.seed, text: l.text, n: norm(l.text) });
      if (/^Caravan: /.test(l.text)) {
        progressLines++;
        continue;
      }
      if (l.kind === 'quiet') {
        quiet++;
        continue;
      }
      if (l.kind === 'thread' && /Answer before/i.test(l.text)) {
        offerLines++;
        continue;
      }
      surprising++;
      if (GENERIC.test(l.because || '')) generic++;
      else if (PLAYER_LINK.test(l.because || '')) tracedPlayer++;
      else tracedWorld++;
    }
  // thread outcomes
  const threadEv = fin.events.filter((e) => e.kind === 'thread');
  const threadOutcomes = d.log
    .filter((l) => l.type === 'report')
    .flatMap((l) => (l.result.thread?.resolvedLast ? [l.result.thread.resolvedLast] : []));
  // caravan
  const g = fin.goal;
  const caravan = {
    outcome: g.outcome,
    foodHave: g.foodHave,
    foodNeeded: g.foodNeeded,
    goodsHave: g.goodsHave,
    goodsNeeded: g.goodsNeeded,
    reward: g.reward,
  };
  // idle
  const act = {};
  for (const s of S) {
    const k = s.bosse.act || 'null';
    act[k] = (act[k] || 0) + 1;
  }
  const idleTicks = S.filter((s) => !s.bosse.act || s.bosse.act === 'wait').length;
  // A single null sample is just the tick between two actions; "stuck" = wait, or null right after null/wait.
  const stuckTicks = S.filter((x, i) => {
    const prev = S[i - 1]?.bosse.act;
    return x.bosse.act === 'wait' || (!x.bosse.act && i > 0 && (!prev || prev === 'wait'));
  }).length;
  const noPlanTicks = S.filter((s) => s.bosse.plan === 0).length;
  const nightIdle = S.filter((s) => {
    const h = s.tick % 144;
    return (h < 36 || h >= 120) && (!s.bosse.act || s.bosse.act === 'wait');
  }).length;
  const dayWait = S.filter((s) => {
    const h = s.tick % 144;
    return h >= 36 && h < 120 && (!s.bosse.act || s.bosse.act === 'wait');
  }).length;
  const dayTicks = S.filter((s) => {
    const h = s.tick % 144;
    return h >= 36 && h < 120;
  }).length;
  const walking = S.filter((s) => s.bosse.act === 'walk_to').length;
  // curves at end of each day
  const curve = [];
  for (let i = 0; i <= days; i++) {
    const s = S.reduce((b, x) =>
      Math.abs(x.tick - (d.startTick + i * 144)) < Math.abs(b.tick - (d.startTick + i * 144)) ? x : b,
    );
    curve.push({
      day: i,
      food: s.bosse.inv.food + s.bosse.inv.fish + s.cabin.food + s.cabin.fish,
      wood: s.bosse.inv.wood + s.cabin.wood,
      stone: s.bosse.inv.stone + s.cabin.stone,
      scrap: s.bosse.inv.scrap + s.cabin.scrap,
      walls: s.walls,
      hp: Math.round(s.bosse.hp),
      hunger: Math.round(s.bosse.hunger),
    });
  }
  const zeroFood = S.filter((s) => s.bosse.inv.food + s.bosse.inv.fish + s.cabin.food + s.cabin.fish === 0).length;
  // losses
  const raids = fin.events.filter((e) => e.kind === 'raid'),
    raidLoss = raids.filter((e) => e.losses && Object.keys(e.losses).length).length;
  const thefts = fin.events.filter((e) => /stole/.test(e.what || '')).length;
  const minHp = Math.min(...S.map((s) => s.bosse.hp)),
    anyDeath = S.some((s) => s.actors.some((a) => a[4] <= 0));
  // repetition within seed
  const texts = reports.flatMap((r) => (r.lines || []).map((l) => l.text));
  const uniq = new Set(texts).size;
  const nn = allLines.filter((l) => l.seed === d.seed).map((l) => l.n);
  const uniqN = new Set(nn).size;
  out.seeds[d.seed] = {
    style: d.style,
    via: d.log[0].via,
    orders: orders.length,
    noopOrders: noop,
    refusedOrders: refused,
    stubbornDelays: stubbornFinish,
    threadAnswers: answers.length,
    threadsIgnored: d.log.filter((l) => l.type === 'thread_ignored').length,
    ordersPerDay: perDay,
    decisionsPerDay: +(orders.length / days).toFixed(1),
    reportLines: lines,
    quietLines: quiet,
    reportsWithProgress: `${reports.filter((r) => (r.lines || []).some((l) => /^Caravan: /.test(l.text))).length}/${reports.length}`,
    offerLines,
    surprisingLines: surprising,
    surprisingTracedToPlayerChoice: tracedPlayer,
    surprisingTracedToWorldState: tracedWorld,
    surprisingGenericCause: generic,
    lineKinds: kinds,
    threadOutcomes: threadOutcomes.map((o) => `${o.npc}: ${o.choice} -> ${o.text}`),
    caravan,
    bosseActionTicks: act,
    stuckPct: +((100 * stuckTicks) / S.length).toFixed(0),
    waitPct: +((100 * (act.wait || 0)) / S.length).toFixed(0),
    idleOrWaitPct: +((100 * idleTicks) / S.length).toFixed(0),
    noPlanPct: +((100 * noPlanTicks) / S.length).toFixed(0),
    daytimeWaitPct: +((100 * dayWait) / dayTicks).toFixed(0),
    walkingPct: +((100 * walking) / S.length).toFixed(0),
    curve,
    ticksWithZeroFood: zeroFood,
    zeroFoodPct: +((100 * zeroFood) / S.length).toFixed(0),
    raids: raids.length,
    raidsWithLoss: raidLoss,
    thefts,
    minBosseHp: minHp,
    anyDeath,
    pathViolations: d.violations,
    uniqueReportLines: `${uniq}/${texts.length}`,
    uniqueAfterNormalizing: `${uniqN}/${nn.length}`,
  };
}
const cnt = {};
for (const l of allLines) cnt[l.n] = (cnt[l.n] || 0) + 1;
out.topRepeatedNormalized = Object.entries(cnt)
  .sort((a, b) => b[1] - a[1])
  .slice(0, 8);
out.totals = { lines: allLines.length, uniqueNormalized: Object.keys(cnt).length };
fs.writeFileSync(path.join(DIR, 'metrics.json'), JSON.stringify(out, null, 1));
let md =
  '# Playtest metrics (generated by playtest/analyze.mjs)\n\n| seed | style | orders | dec/day | report lines | surprising | traced→player | traced→world | generic | no-op orders | refused | idle/null+wait % | stuck % | wait % | zero-food % | raids (loss) | min hp | caravan | path viol. |\n|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|\n';
for (const [s, m] of Object.entries(out.seeds))
  md += `| ${s} | ${m.style} | ${m.orders} | ${m.decisionsPerDay} | ${m.reportLines} | ${m.surprisingLines} | ${m.surprisingTracedToPlayerChoice} | ${m.surprisingTracedToWorldState} | ${m.surprisingGenericCause} | ${m.noopOrders} | ${m.refusedOrders} | ${m.idleOrWaitPct} | ${m.stuckPct} | ${m.waitPct} | ${m.zeroFoodPct} | ${m.raids} (${m.raidsWithLoss}) | ${Math.round(m.minBosseHp)} | ${m.caravan.outcome} ${m.caravan.foodHave}/${m.caravan.foodNeeded}f ${m.caravan.goodsHave}/${m.caravan.goodsNeeded}g | ${m.pathViolations} |\n`;
md +=
  '\nTop repeated report lines (normalized): ' +
  JSON.stringify(out.topRepeatedNormalized) +
  '\n\n```json\n' +
  JSON.stringify(out.seeds, null, 1) +
  '\n```\n';
const hist = path.join(DIR, 'METRICS-history.md');
if (fs.existsSync(hist)) md += '\n---\n\n' + fs.readFileSync(hist, 'utf8');
fs.writeFileSync(path.join(DIR, 'METRICS.md'), md);
console.log(md.slice(0, 3500));

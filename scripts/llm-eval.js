import { createWorld, tick } from '../src/sim.js';
import { order, readReport } from '../src/world.js';
import { reportValidation, totalCost } from '../src/llm.js';
import * as llm from '../src/llm.js';

const start = totalCost(), reasons = {}, accepted = [];
let lines = 0, passed = 0, reports = 0, reportPass = 0;
const negatives = [
  ['Zelda stole 2 food because the cabin was unguarded.', 'unsupported_word'],
  ['Mira stole 9 food because the cabin was unguarded.', 'number'],
  ['Mira stole 2 food because she was hungry.', 'unsupported_word'],
  ['Mira stole 2 food because the cabin was unguarded at 12, 14.', 'coordinates_or_tick'],
];
const fact = {text:'Mira stole 2 food because the cabin was unguarded.', because:'the cabin was unguarded'};
for (const [text, expected] of negatives) {
  const actual = reportValidation(text, fact);
  console.log(`Negative: ${actual ? 'REJECTED' : 'FAILED'} (${actual || 'accepted'}; expected ${expected})`);
  if (!actual) process.exitCode = 1;
}
for (let seed = 1; seed <= 5; seed++) {
  const w = createWorld(seed);
  for (let day = 0; day < 4; day++) {
    const disabled = process.env.LLM_DISABLED;
    process.env.LLM_DISABLED = '1';
    await order(w, ['chop wood', 'guard cabin tonight', 'fish', 'talk to Sten'][day]);
    if (disabled === undefined) delete process.env.LLM_DISABLED; else process.env.LLM_DISABLED = disabled;
    tick(w, [120, 144, 144, 144][day]);
    await readReport(w);
    const results = llm.reportDiagnostics;
    reports++;
    if (results.length && results.every(x => !x.reason)) reportPass++;
    for (const x of results) {
      lines++;
      if (!x.reason) { passed++; if (accepted.length < 6) accepted.push(x); }
      else reasons[x.reason] = (reasons[x.reason] || 0) + 1;
    }
  }
}
const pct = (a,b) => b ? (100*a/b).toFixed(1) : '0.0';
console.log(`Lines: ${passed}/${lines} (${pct(passed,lines)}%); reports: ${reportPass}/${reports} (${pct(reportPass,reports)}%)`);
console.log(`Rejections: ${JSON.stringify(reasons)}; cost: $${(totalCost()-start).toFixed(6)}; cumulative: $${totalCost().toFixed(6)}`);
for (const x of accepted) console.log(`Accepted: ${x.text}\nFact: ${JSON.stringify(x.fact)}`);

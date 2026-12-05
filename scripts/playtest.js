import fs from 'node:fs';
import { createWorld, tick, clock } from '../src/sim.js';
import { order, readReport } from '../src/world.js';
let w = createWorld(42),
  output = ['# Playtest', ''];
for (let text of [
  "gather wood and build a wall, but don't trust the guy by the lake",
  'go fish at the lake and trade fish for stone with Viktor',
  'guard the cabin tonight',
]) {
  let result = await order(w, text);
  output.push(
    `Order: ${text}`,
    `Plan (${result.source}): ${JSON.stringify(result.plan)}; rules: ${JSON.stringify(result.rules)}; ${result.message}`,
    '',
  );
  tick(w, 60);
}
tick(w, 162);
let awayStart = w.tick;
w.lastReadTick = awayStart;
tick(w, 60);
let r = await readReport(w);
output.push(
  `Simulated through ${clock(w.tick)}; away for 10 hours from ${clock(awayStart)}.`,
  '',
  '## Key events',
  ...w.events
    .filter((e) => e.kind === 'raid' || /cheat|told Grim|wall|trade/.test(e.what))
    .map((e) => `- ${clock(e.tick)}: ${e.who} ${e.what}`),
  '',
  '## Away report',
  r.report,
  '',
  `Bosse: ${r.dialogue}`,
  '',
);
fs.mkdirSync('notes', { recursive: true });
fs.writeFileSync('notes/playtest-output.md', output.join('\n'));
console.log(output.join('\n'));

import fs from 'node:fs';
import { createWorld, tick, clock } from '../src/sim.js';
import { order, readReport } from '../src/world.js';
const seed = Number(process.env.SEED || 3),
  answer = process.env.ANSWER === '1',
  offline = process.env.LLM_DISABLED === '1',
  w = createWorld(seed),
  out = [`# Playtest seed ${seed}, ${answer ? 'answering' : 'ignoring'}, LLM ${offline ? 'off' : 'on'}`, ''];
function advance(target) {
  while (w.tick < target) {
    tick(w);
    for (const a of w.actors.filter((a) => a.raiding && a.action?.type === 'walk_to'))
      if (w.tick % 5 === 0)
        out.push(`- ${clock(w.tick)} (tick ${w.tick}): ${a.name} heading to the cabin at ${a.x},${a.y}`);
  }
}
async function give(text) {
  let r = await order(w, text);
  out.push(
    `**${clock(w.tick)} (tick ${w.tick}), order:** ${text}`,
    `- Reply: ${r.reply}`,
    `- Source: ${r.source}; plan: ${JSON.stringify(r.plan)}`,
    '',
  );
}
async function read() {
  let r = await readReport(w);
  out.push(
    `## Report ${clock(w.tick)} (tick ${w.tick})`,
    ...r.lines.map((x) => `> ${x.text} [${x.source}]`),
    `- Thread: ${JSON.stringify(r.thread)}`,
    `- Dramatic: ${JSON.stringify(r.dramatic)}`,
    '',
  );
  return r;
}
await give('hugg ved');
await read();
if (answer) await give('handla med Mira');
advance(192);
await read();
if (answer) await give('prata med Sten');
advance(336);
await read();
if (answer) {
  await give('prata med Viktor');
  await give('fiska');
  await give('fiska');
  await give('bryt sten');
  await give('bryt sten');
  await give('leta i staden');
}
advance(479);
await read();
advance(480);
await read();
advance(540);
await read();
out.push(
  '## Events',
  ...w.events
    .filter((e) => e.sv)
    .map((e) => `- ${clock(e.tick)} (tick ${e.tick}): ${e.sv} ${JSON.stringify(e.because)}`),
  '',
  `Goal: ${JSON.stringify(w.goal)}`,
);
let text = out.join('\n') + '\n',
  suffix = offline ? '-offline' : '-llm';
fs.writeFileSync(`notes/session-playtest-seed${seed}${suffix}.md`, text);
if (seed === 3) fs.writeFileSync(`notes/session-playtest${offline ? '-offline' : ''}.md`, text);
console.log(text);

// Playtest driver: spawns the real server on a spare port with LLM_DISABLED=1 and plays 4 in-game days per seed
// through the HTTP API (and MCP for the "offline" seed). Raw logs go to playtest/logs/.
// Usage: node playtest/run.mjs [seed ...]   (default: all five)
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createWorld } from '../src/sim.js';
import { worldGrid, isWalkable } from '../src/path.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PORT = Number(process.env.PT_PORT || 8795);
const BASE = `http://127.0.0.1:${PORT}`;
const LOGS = path.join(ROOT, 'playtest', 'logs');
fs.mkdirSync(LOGS, { recursive: true });
const grid = worldGrid();

const STYLES = {
  101: {
    style: 'cautious',
    sessions: [
      [0, ['chop wood', 'build a wall']],
      [10, ['never go out at night', 'guard the cabin tonight']],
      [24, ['do not trust Viktor', 'keep 3 food', 'chop wood']],
      [34, ['guard the cabin tonight', 'repair walls']],
      [48, ['store items', 'go fishing']],
      [58, ['guard the cabin tonight']],
      [72, ['build a wall', 'chop wood']],
      [82, ['guard the cabin tonight']],
    ],
    answer: 'decline',
  },
  202: {
    style: 'greedy',
    sessions: [
      [0, ['chop wood', 'mine stone', 'scavenge in town']],
      [12, ['go fishing', 'trade fish for food with Viktor']],
      [24, ['craft axe', 'chop wood']],
      [36, ['scavenge', 'mine stone']],
      [48, ['chop wood', 'build a wall']],
      [60, ['scavenge']],
      [72, ['mine stone', 'go fishing']],
      [84, ['chop wood']],
    ],
    answer: 'accept',
  },
  303: {
    style: 'social',
    sessions: [
      [0, ['talk to Sten', 'trade with Mira']],
      [12, ['talk to Sten', 'chop wood']],
      [24, ['talk to Viktor', 'go fishing']],
      [36, ['prata med Sten']],
      [48, ['trade with Mira', 'build a wall']],
      [60, ['pay tribute to Grim', 'talk to Viktor']],
      [72, ['talk to Sten', 'chop wood']],
      [84, ['trade with Mira']],
    ],
    answer: 'accept',
  },
  404: {
    style: 'ignorer',
    sessions: [
      [0, ['chop wood and build a wall']],
      [24, []],
      [48, []],
      [72, []],
    ],
    answer: 'ignore',
  },
  505: {
    style: 'offline-mcp',
    mcp: true,
    sessions: [
      [0, ['chop wood', 'build a wall', 'guard the cabin tonight']],
      [40, ['fiska', 'talk to Sten', 'hugg ved']],
      [88, ['store items']],
    ],
    answer: 'accept',
  },
};

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function http(method, url, body) {
  const r = await fetch(BASE + url, { method, body: body ? JSON.stringify(body) : undefined });
  return r.json();
}

async function mcpClient() {
  const { Client } = await import('@modelcontextprotocol/sdk/client/index.js');
  const { StreamableHTTPClientTransport } = await import('@modelcontextprotocol/sdk/client/streamableHttp.js');
  const c = new Client({ name: 'playtest', version: '1' });
  await c.connect(new StreamableHTTPClientTransport(new URL(BASE + '/mcp')));
  const call = async (name, args) => JSON.parse((await c.callTool({ name, arguments: args || {} })).content[0].text);
  return { call, close: () => c.close() };
}

async function playSeed(seed) {
  const cfg = STYLES[seed];
  const dir = fs.mkdtempSync(`/tmp/pt-${seed}-`);
  fs.mkdirSync(path.join(dir, 'data'));
  fs.symlinkSync(path.join(ROOT, 'web'), path.join(dir, 'web'));
  fs.writeFileSync(path.join(dir, 'data/world.json'), JSON.stringify(createWorld(seed)));
  const srv = spawn('node', [path.join(ROOT, 'src/server.js')], {
    cwd: dir,
    env: { ...process.env, PORT: String(PORT), TICK_MS: '3600000', LLM_DISABLED: '1', OPENAI_API_KEY: '' },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  let slog = '';
  srv.stdout.on('data', (d) => (slog += d));
  srv.stderr.on('data', (d) => (slog += d));
  for (let i = 0; i < 50; i++) {
    try {
      await http('GET', '/api/look');
      break;
    } catch {
      await sleep(100);
    }
  }
  const mcp = cfg.mcp ? await mcpClient() : null;
  const log = [];
  const push = (e) => log.push(e);
  const give = async (text) => {
    const r = mcp ? await mcp.call('give_order', { text }) : await http('POST', '/api/order', { text });
    push({ type: 'order', via: mcp ? 'mcp' : 'http', text, result: r });
    return r;
  };
  const readRep = async () => {
    const r = mcp ? await mcp.call('read_report') : await http('GET', '/api/report');
    push({ type: 'report', result: r });
    return r;
  };
  let s0 = await http('GET', '/api/state');
  const startTick = s0.tick;
  const endTick = startTick + 4 * 144;
  const samples = [];
  let violations = 0;
  const sessions = cfg.sessions.map(([h, o]) => ({ tick: startTick + h * 6, orders: o, done: false }));
  push({ type: 'start', seed, style: cfg.style, startTick, endTick, via: mcp ? 'mcp' : 'http' });
  for (;;) {
    const st = await http('GET', '/api/state');
    for (const a of st.actors) if (!isWalkable(grid, a.x, a.y)) violations++;
    const b = st.actors[0];
    samples.push({
      tick: st.tick,
      bosse: {
        x: b.x,
        y: b.y,
        act: b.action?.type || null,
        plan: b.plan.length,
        hp: b.hp,
        hunger: b.hunger,
        energy: b.energy,
        inv: b.inventory,
      },
      cabin: st.cabin.storage,
      walls: st.cabin.walls,
      actors: st.actors.map((a) => [a.name, a.x, a.y, a.action?.type || (a.raiding ? 'raiding' : null), a.hp]),
      thread: st.thread ? { npc: st.thread.npc, expires: st.thread.expiresTick } : null,
      goal: st.goal && {
        foodHave: st.goal.foodHave,
        goodsHave: st.goal.goodsHave,
        foodNeeded: st.goal.foodNeeded,
        goodsNeeded: st.goal.goodsNeeded,
      },
    });
    for (const ses of sessions)
      if (!ses.done && st.tick >= ses.tick) {
        ses.done = true;
        push({ type: 'session', tick: st.tick, planned: ses.orders });
        if (mcp) {
          push({ type: 'mcp_look', result: await mcp.call('look_around') });
        }
        const rep = await readRep();
        const th = rep.thread || st.thread;
        for (const o of ses.orders) await give(o);
        if (th && cfg.answer !== 'ignore') {
          const t = th.npc || 'Mira';
          // Answer with a real dilemma option (accept = first option, decline = second); fall back to plain words.
          const opts = th.options || [];
          const ans =
            cfg.answer === 'accept'
              ? opts[0]?.order || `trade with ${t}`
              : opts[1]?.order || 'decline the offer';
          push({ type: 'thread_answer', tick: st.tick, thread: th, answer: cfg.answer });
          await give(ans);
        } else if (th) push({ type: 'thread_ignored', tick: st.tick, thread: th });
      }
    if (st.tick >= endTick) break;
    await http('POST', '/api/ff', { hours: 1 / 6 });
  }
  const finalRep = await readRep();
  const fin = await http('GET', '/api/state');
  push({ type: 'end', tick: fin.tick, violations });
  fs.writeFileSync(
    path.join(LOGS, `seed${seed}-${cfg.style}.json`),
    JSON.stringify({
      seed,
      style: cfg.style,
      startTick,
      endTick,
      log,
      samples,
      finalState: fin,
      violations,
      serverLog: slog.slice(0, 2000),
    }),
  );
  if (mcp) await mcp.close();
  srv.kill();
  await sleep(300);
  console.log(
    `seed ${seed} (${cfg.style}) done: ${log.filter((l) => l.type === 'order').length} orders, violations=${violations}`,
  );
}

const seeds = process.argv.slice(2).map(Number).filter(Boolean);
for (const s of seeds.length ? seeds : Object.keys(STYLES).map(Number)) await playSeed(s);

import { teachSkill, saveOffer, dismissOffer, forget, skillsView, setPlan, nightView, build, newSeason } from './world.js';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js';
import { z } from 'zod';
import { load, save, order, readReport, catchup } from './world.js';
import { tick, clock } from './sim.js';
import { usageView } from './usage.js';
import { guard } from './auth.js';
import { tickMs, freezeMs, paceView } from './pace.js';
let world = load();
catchup(world, Date.now() - (world.lastSeen || Date.now()));
save(world);
world.lastVisit ||= Date.now();
const touch = () => (world.lastVisit = Date.now());
(function loop() {
  if (Date.now() - (world.lastVisit || 0) < freezeMs()) {
    tick(world);
    save(world);
  }
  setTimeout(loop, tickMs(world.tick));
})();
const json = (res, x, status = 200) => {
  res.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(x));
};
const look = () => ({
  time: clock(world.tick),
  usage: usageView(world),
  actors: world.actors.map(({ name, x, y, action }) => ({ name, x, y, action })),
  cabin: world.cabin,
  events: world.events.slice(-12),
});
async function body(req) {
  let s = '';
  for await (const chunk of req) {
    s += chunk;
    if (s.length > 10000) throw Error('Request too large');
  }
  return JSON.parse(s || '{}');
}
function mcp() {
  let s = new McpServer({ name: 'agent-survival', version: '1.0.0' }),
    wrap = (fn) => async (args) => ({ content: [{ type: 'text', text: JSON.stringify(await fn(args)) }] });
  s.registerTool(
    'status',
    { description: "World status, including Bosse's usage (shared brain-power pool: orders cost 1, teaching a skill 3, a night plan 3; refills at midnight)" },
    wrap(() => ({ ...world, usageStatus: usageView(world), pace: paceView(world) })),
  );
  s.registerTool('look_around', { description: 'Look around' }, wrap(look));
  s.registerTool(
    'read_report',
    { description: 'Read and mark away report' },
    wrap(async () => {
      let r = await readReport(world);
      save(world);
      return r;
    }),
  );
  s.registerTool(
    'give_order',
    { description: 'Give Bosse an order', inputSchema: { text: z.string().max(1000) } },
    wrap(async ({ text }) => {
      let r = await order(world, text);
      save(world);
      return r;
    }),
  );
  s.registerTool('list_skills', { description: "List Bosse's skills (name, trigger, practice level), his emerging title and any pending Save-as-skill offer" }, wrap(() => skillsView(world)));
  s.registerTool(
    'place_structure',
    {
      description: 'Place a wall segment, trap or field on a tile near the cabin (x 2-12, y 9-21), or remove one. Costs 1 usage plus materials from the cabin stores.',
      inputSchema: { type: z.enum(['wall', 'trap', 'field', 'remove']), x: z.number(), y: z.number() },
    },
    wrap(async (args) => {
      let r = build(world, args);
      save(world);
      return r;
    }),
  );
  s.registerTool(
    'set_night_plan',
    {
      description:
        'Set (or cancel) Bosse\'s standing night plan, e.g. "guard north side, flee if Grim brings 3+". Parsed to side + flee threshold. Costs 3 usage from the same pool as orders; the morning report says how the plan held or broke.',
      inputSchema: { text: z.string().max(400) },
    },
    wrap(async ({ text }) => {
      let r = await setPlan(world, { text }, 'mcp');
      save(world);
      return r;
    }),
  );
  s.registerTool(
    'teach_skill',
    {
      description:
        'Teach Bosse a skill. Give plain words in `text` (e.g. "Lake fishing: when food < 3 and it is day, walk to the lake, fish x3, return") or a structured `skill`. Validated against game rules; spends the same shared action budget as orders.',
      inputSchema: {
        text: z.string().max(600).optional(),
        skill: z
          .object({
            name: z.string().max(40),
            when: z.array(z.object({ k: z.string(), op: z.string().optional(), v: z.union([z.number(), z.string()]) })).max(3).optional(),
            steps: z.array(z.object({ type: z.string(), region: z.string().optional(), npc: z.string().optional(), give: z.string().optional(), want: z.string().optional(), repeat: z.number().optional(), ticks: z.number().optional() })).max(12),
          })
          .optional(),
      },
    },
    wrap(async (args) => {
      let r = await teachSkill(world, args, 'mcp');
      save(world);
      return r;
    }),
  );
  return s;
}
http
  .createServer(
    guard(async (req, res) => {
      try {
        let u = new URL(req.url, 'http://localhost');
        if (u.pathname.startsWith('/api/') || u.pathname === '/mcp') touch();
        if (u.pathname === '/mcp') {
          let server = mcp(),
            transport = new StreamableHTTPServerTransport({ sessionIdGenerator: undefined });
          res.on('close', () => {
            transport.close();
            server.close();
          });
          await server.connect(transport);
          await transport.handleRequest(req, res);
          return;
        }
        if (u.pathname === '/api/state' && req.method === 'GET') return json(res, { ...world, pace: paceView(world) });
        if (u.pathname === '/api/look' && req.method === 'GET') return json(res, look());
        if (u.pathname === '/api/report' && req.method === 'GET') {
          let r = await readReport(world);
          save(world);
          return json(res, r);
        }
        if (u.pathname === '/api/order' && req.method === 'POST') {
          let b = await body(req);
          if (typeof b.text !== 'string' || !b.text.trim() || b.text.length > 1000)
            return json(res, { error: 'Provide text, up to 1000 characters.' }, 400);
          let r = await order(world, b.text);
          save(world);
          return json(res, r);
        }
        if (u.pathname === '/api/newseason' && req.method === 'POST') {
          if (!world.season?.over) return json(res, { error: 'The season is not over yet.' }, 400);
          world = newSeason(world);
          save(world);
          return json(res, { ok: true, seed: world.seed });
        }
        if (u.pathname === '/api/build' && req.method === 'POST') {
          let b = await body(req);
          let r = build(world, b);
          if (!b.dry) save(world);
          return json(res, r, r.ok || b.dry ? 200 : 400);
        }
        if (u.pathname === '/api/nightplan' && req.method === 'GET') return json(res, nightView(world));
        if (u.pathname === '/api/nightplan' && req.method === 'POST') {
          let b = await body(req);
          let r = await setPlan(world, b, 'written');
          save(world);
          return json(res, r, r.ok ? 200 : 400);
        }
        if (u.pathname === '/api/skills' && req.method === 'GET') return json(res, skillsView(world));
        if (u.pathname === '/api/skills/teach' && req.method === 'POST') {
          let b = await body(req);
          let r = await teachSkill(world, b, 'written');
          save(world);
          return json(res, r, r.ok ? 200 : 400);
        }
        if (u.pathname === '/api/skills/save' && req.method === 'POST') {
          let b = await body(req);
          let r = await saveOffer(world, b);
          save(world);
          return json(res, r, r.ok ? 200 : 400);
        }
        if (u.pathname === '/api/skills/dismiss' && req.method === 'POST') {
          let r = dismissOffer(world);
          save(world);
          return json(res, r);
        }
        if (u.pathname === '/api/skills/forget' && req.method === 'POST') {
          let b = await body(req);
          let r = forget(world, String(b.id || ''));
          save(world);
          return json(res, r);
        }
        if (u.pathname === '/api/ff' && req.method === 'POST') {
          let b = await body(req),
            h = Number(b.hours);
          if (!Number.isFinite(h) || h < 0 || h > 720)
            return json(res, { error: 'Hours must be 0–720' }, 400);
          tick(world, Math.round(h * 6));
          save(world);
          return json(res, { tick: world.tick });
        }
        let p =
          u.pathname === '/' || u.pathname === '/index.html'
            ? 'web/art.html'
            : 'web/' + u.pathname.slice(1);
        p = path.resolve(p);
        if (!p.startsWith(path.resolve('web') + path.sep))
          return json(res, { error: 'Not found' }, 404);
        let ext = path.extname(p);
        res.writeHead(200, {
          'Content-Type':
            { '.html': 'text/html', '.js': 'text/javascript', '.png': 'image/png', '.css': 'text/css', '.ogg': 'audio/ogg', '.wav': 'audio/wav', '.mp3': 'audio/mpeg', '.ttf': 'font/ttf' }[
              ext
            ] || 'application/octet-stream',
        });
        fs.createReadStream(p)
          .on('error', () => res.destroy())
          .pipe(res);
      } catch {
        if (!res.headersSent) json(res, { error: 'Request failed' }, 500);
        else res.end();
      }
    }),
  )
  .listen(Number(process.env.PORT) || 8787, () =>
    console.log('Agent survival listening on port ' + (Number(process.env.PORT) || 8787)),
  );

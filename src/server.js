import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js';
import { z } from 'zod';
import { load, save, order, readReport, catchup } from './world.js';
import { tick, clock } from './sim.js';
import { guard } from './auth.js';
let world = load();
catchup(world, Date.now() - (world.lastSeen || Date.now()));
save(world);
let rate = Math.max(100, Number(process.env.TICK_MS) || 5000);
setInterval(() => {
  tick(world);
  save(world);
}, rate);
const json = (res, x, status = 200) => {
  res.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(x));
};
const look = () => ({
  time: clock(world.tick),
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
    { description: 'World status' },
    wrap(() => world),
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
  return s;
}
http
  .createServer(
    guard(async (req, res) => {
      try {
        let u = new URL(req.url, 'http://localhost');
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
        if (u.pathname === '/api/state' && req.method === 'GET') return json(res, world);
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
            : u.pathname === '/classic.html'
              ? 'web/index.html'
              : u.pathname.startsWith('/vendor/')
                ? u.pathname.slice(1)
                : 'web/' + u.pathname.slice(1);
        p = path.resolve(p);
        if (!p.startsWith(path.resolve('web') + path.sep) && !p.startsWith(path.resolve('vendor') + path.sep))
          return json(res, { error: 'Not found' }, 404);
        let ext = path.extname(p);
        res.writeHead(200, {
          'Content-Type':
            { '.html': 'text/html', '.js': 'text/javascript', '.png': 'image/png', '.css': 'text/css' }[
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

// Static server for the prototype: node prototypes/bug-night/serve.mjs  ->  http://localhost:8820/
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const here = path.dirname(fileURLToPath(import.meta.url));
const assets = path.resolve(here, '../../web/render');
const types = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.png': 'image/png', '.ogg': 'audio/ogg', '.ttf': 'font/ttf', '.css': 'text/css' };
http.createServer((req, res) => {
  const u = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  const rel = u === '/' ? 'index.html' : u.slice(1);
  const base = rel.startsWith('render/') ? path.resolve(here, '../../web') : here;
  const p = path.resolve(base, rel);
  if (!p.startsWith(base + path.sep) || !fs.existsSync(p) || fs.statSync(p).isDirectory()) { res.writeHead(404); return res.end('not found'); }
  res.writeHead(200, { 'Content-Type': types[path.extname(p)] || 'application/octet-stream' });
  fs.createReadStream(p).pipe(res);
}).listen(Number(process.env.PORT) || 8820, () => console.log('Bug Night on http://localhost:' + (process.env.PORT || 8820) + '/'));

// Password protection for every route (pages, /api/*, /mcp).
// - Browser: POST /login with the password -> signed, HttpOnly session cookie.
// - Scripts / MCP clients: "Authorization: Bearer <token>" where token is
//   GAME_MCP_TOKEN (if set) or GAME_PASSWORD.
// No secrets are stored on disk or in git; everything comes from env vars.
import crypto from 'node:crypto';

const PASSWORD = process.env.GAME_PASSWORD || '';
const MCP_TOKEN = process.env.GAME_MCP_TOKEN || '';
const COOKIE = 'game_session';
const MAX_AGE_S = 30 * 24 * 3600;

export const authEnabled = !!PASSWORD;
if (!authEnabled && process.env.NODE_ENV === 'production') {
  console.error('GAME_PASSWORD is required when NODE_ENV=production. Refusing to start.');
  process.exit(1);
}
if (!authEnabled) console.warn('WARNING: GAME_PASSWORD not set, the game is OPEN (local dev only).');

const sha = (s) => crypto.createHash('sha256').update(String(s)).digest();
const safeEq = (a, b) => crypto.timingSafeEqual(sha(a), sha(b));
const key = sha('session-key:' + PASSWORD); // changing the password logs everyone out
const sign = (exp) => crypto.createHmac('sha256', key).update(String(exp)).digest('base64url');

function makeSession() {
  const exp = Math.floor(Date.now() / 1000) + MAX_AGE_S;
  return `${exp}.${sign(exp)}`;
}
function validSession(v) {
  const [exp, mac] = String(v || '').split('.');
  if (!exp || !mac || !(Number(exp) > Date.now() / 1000)) return false;
  try {
    return safeEq(mac, sign(exp));
  } catch {
    return false;
  }
}
function cookies(req) {
  const out = {};
  for (const part of String(req.headers.cookie || '').split(';')) {
    const i = part.indexOf('=');
    if (i > 0) out[part.slice(0, i).trim()] = decodeURIComponent(part.slice(i + 1).trim());
  }
  return out;
}
function bearerOk(req) {
  const m = /^Bearer\s+(.+)$/i.exec(req.headers.authorization || '');
  if (!m) return false;
  return safeEq(m[1].trim(), PASSWORD) || (!!MCP_TOKEN && safeEq(m[1].trim(), MCP_TOKEN));
}
const isHttps = (req) =>
  (req.headers['x-forwarded-proto'] || '').split(',')[0].trim() === 'https' || !!req.socket.encrypted;
const clientIp = (req) =>
  req.headers['fly-client-ip'] ||
  (req.headers['x-forwarded-for'] || '').split(',')[0].trim() ||
  req.socket.remoteAddress ||
  '?';

// Tiny brute-force limiter: 8 wrong passwords per IP per 10 minutes.
const fails = new Map();
function limited(ip) {
  const now = Date.now(),
    list = (fails.get(ip) || []).filter((t) => now - t < 600000);
  fails.set(ip, list);
  return list.length >= 8;
}

const page = (
  msg = '',
) => `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Agent Survival</title><style>
body{margin:0;min-height:100vh;display:grid;place-items:center;background:#1d2525;color:#eee8d4;font:16px system-ui,sans-serif}
form{width:min(320px,86vw);background:#303a31;border:1px solid #72805c;padding:22px}h1{margin:0 0 14px;font-size:20px;color:#f5d485}
input{width:100%;font:inherit;padding:12px;border:0;background:#e6dfc7;color:#222;box-sizing:border-box}
button{width:100%;margin-top:10px;padding:12px;border:0;background:#d6a652;color:#201b13;font:bold 16px system-ui}p{color:#ff9790;margin:10px 0 0;min-height:1em}
</style></head><body><form method="post" action="/login"><h1>🌲 Agent Survival</h1><input type="password" name="password" placeholder="Password" autocomplete="current-password" autofocus required><button>Enter</button><p>${msg}</p></form></body></html>`;

async function readForm(req) {
  let s = '';
  for await (const c of req) {
    s += c;
    if (s.length > 2000) throw Error('too large');
  }
  return new URLSearchParams(s);
}

export function guard(handler) {
  if (!authEnabled) return handler;
  return async (req, res) => {
    const url = new URL(req.url, 'http://localhost');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'no-referrer');

    if (url.pathname === '/login') {
      const html = (code, msg) => {
        res.writeHead(code, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' });
        res.end(page(msg));
      };
      if (req.method === 'POST') {
        const ip = clientIp(req);
        if (limited(ip)) return html(429, 'Too many attempts. Try again in a few minutes.');
        let pw = '';
        try {
          pw = (await readForm(req)).get('password') || '';
        } catch {
          return html(400, 'Bad request.');
        }
        if (safeEq(pw, PASSWORD)) {
          res.writeHead(303, {
            'Set-Cookie': `${COOKIE}=${makeSession()}; Path=/; Max-Age=${MAX_AGE_S}; HttpOnly; SameSite=Lax${isHttps(req) ? '; Secure' : ''}`,
            Location: '/',
            'Cache-Control': 'no-store',
          });
          return res.end();
        }
        fails.get(ip).push(Date.now());
        await new Promise((r) => setTimeout(r, 800));
        return html(401, 'Wrong password.');
      }
      return html(200);
    }
    if (url.pathname === '/logout') {
      res.writeHead(303, {
        'Set-Cookie': `${COOKIE}=; Path=/; Max-Age=0; HttpOnly; SameSite=Lax`,
        Location: '/login',
      });
      return res.end();
    }

    if (bearerOk(req) || validSession(cookies(req)[COOKIE])) return handler(req, res);

    const wantsHtml =
      req.method === 'GET' &&
      /text\/html/.test(req.headers.accept || '') &&
      !url.pathname.startsWith('/api/') &&
      url.pathname !== '/mcp';
    if (wantsHtml) {
      res.writeHead(302, { Location: '/login', 'Cache-Control': 'no-store' });
      return res.end();
    }
    res.writeHead(401, {
      'Content-Type': 'application/json',
      'WWW-Authenticate': 'Bearer realm="agent-survival"',
      'Cache-Control': 'no-store',
    });
    res.end(JSON.stringify({ error: 'Unauthorized' }));
  };
}

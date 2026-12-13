// Claude Sessions: a local web page for browsing your Claude Code sessions. Run: node server.cjs  ->  http://localhost:4567
// It never writes, deletes or runs anything: it only reads files under ~/.claude (plus CLAUDE.md files).
// This file starts the server, checks every request and routes it; the work happens in server/*.cjs.
const http = require('http'), fs = require('fs'), path = require('path'), crypto = require('crypto');
const { HOME, expand, tilde } = require('./server/paths.cjs');
const { sessions, find, readLines, subagents, subagentFile, usageTotals } = require('./server/sessions.cjs');
const { readable, configGroups, claudeDir, beforeAfter } = require('./server/setup.cjs');

const PORT = Number(process.env.CLAUDE_SESSIONS_PORT) || 4567; // change it with CLAUDE_SESSIONS_PORT=… (startServer.sh reads it too)
const PUBLIC = path.join(__dirname, 'public');

// Who may read your sessions: only someone holding the key. It's kept in .token in this folder, readable by you only,
// and stays the same across restarts. startServer.sh and the app menu hand it to the page once in the address (#key=…,
// a part browsers never send to any server); the page keeps it in its own storage (tied to this exact address and port)
// and sends it with every API request. Without it, another user on the same computer could open this port and read
// your sessions. Other websites can't get it either, and the custom header it travels in makes the browser refuse
// their requests anyway; the Host check stops DNS rebinding.
const KEY_FILE = path.join(__dirname, '.token');
function loadKey() {
  try { const k = fs.readFileSync(KEY_FILE, 'utf8').trim(); if (/^[0-9a-f]{48}$/.test(k)) { fs.chmodSync(KEY_FILE, 0o600); return k; } } catch {}
  const k = crypto.randomBytes(24).toString('hex'); fs.writeFileSync(KEY_FILE, k + '\n', { mode: 0o600 }); return k;
}
const KEY = loadKey();
const isKey = k => typeof k === 'string' && k.length === KEY.length && crypto.timingSafeEqual(Buffer.from(k), Buffer.from(KEY));
const HOSTS = new Set([`127.0.0.1:${PORT}`, `localhost:${PORT}`]);
const ORIGINS = new Set([...HOSTS].map(h => `http://${h}`));

// The page checks this on every answer and warns you when the server running is older than the page (restart needed).
// Raise it whenever the API changes, together with UI_VERSION in public/js/core.js.
const UI_VERSION = '8';

// The browser may only run this page's own script files, load its own styles and fonts, and talk to this server.
// Transcripts contain text from websites and tools; this is a second line of defence behind the page's HTML escaping.
const CSP = "default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self'; " +
  "connect-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'";
const SAFE = { 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'no-referrer', 'Cross-Origin-Resource-Policy': 'same-origin', 'Cross-Origin-Opener-Policy': 'same-origin' };

for (const sig of ['SIGINT', 'SIGTERM']) process.on(sig, () => process.exit(0));
process.on('uncaughtException', e => console.error('Unexpected error:', e));
process.on('unhandledRejection', e => console.error('Unexpected error:', e));

class HttpError extends Error { constructor(code, msg) { super(msg); this.code = code; } }
const send = (res, code, body, type = 'application/json') => {
  res.writeHead(code, { 'Content-Type': type, 'Cache-Control': 'no-store', 'X-UI-Version': UI_VERSION, ...SAFE });
  res.end(typeof body === 'string' ? body : JSON.stringify(body));
};

// The page's own files from public/: styles, scripts and fonts only, and nothing outside that folder
const TYPES = { '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.woff2': 'font/woff2' };
function serveStatic(pathname, res) {
  let f; try { f = path.resolve(PUBLIC, '.' + decodeURIComponent(pathname)); } catch { throw new HttpError(400, 'Bad path'); }
  const type = TYPES[path.extname(f)];
  if (!type || !f.startsWith(PUBLIC + path.sep) || !fs.existsSync(f) || !fs.statSync(f).isFile()) throw new HttpError(404, 'Not found');
  // Fonts never change; styles and scripts are re-read on every load so a page reload always shows the current version
  res.writeHead(200, { 'Content-Type': type, 'Cache-Control': type === 'font/woff2' ? 'max-age=31536000' : 'no-store', ...SAFE });
  res.end(fs.readFileSync(f));
}

async function handle(req, res) {
  if (!HOSTS.has(req.headers.host)) throw new HttpError(403, 'Unknown host');
  if (req.headers.origin && !ORIGINS.has(req.headers.origin)) throw new HttpError(403, 'Cross-site request blocked');
  if (req.method !== 'GET' && req.method !== 'HEAD') throw new HttpError(405, 'This page is read-only');
  const u = new URL(req.url, 'http://x');

  if (u.pathname === '/') {
    // The page itself holds nothing private (all data comes from the API); it gets your home folder to show paths as ~/…
    const attr = v => String(v).replace(/[&"<>]/g, c => ({ '&': '&amp;', '"': '&quot;', '<': '&lt;', '>': '&gt;' }[c]));
    const html = fs.readFileSync(path.join(PUBLIC, 'index.html'), 'utf8').replace('</head>', `<meta name="home" content="${attr(HOME)}"></head>`);
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'Content-Security-Policy': CSP, ...SAFE });
    return res.end(html);
  }
  if (/^\/(css|js|fonts)\//.test(u.pathname)) return serveStatic(u.pathname, res);
  if (!u.pathname.startsWith('/api/')) throw new HttpError(404, 'Not found');
  if (!isKey(req.headers['x-key'])) throw new HttpError(401, 'This page needs its key. Open it with ./startServer.sh or the app menu.');
  const session = () => { const s = find(u.searchParams.get('id')); if (!s) throw new HttpError(404, 'Session not found'); return s; };

  switch (u.pathname) {
    case '/api/ping': return send(res, 200, { ok: true }); // lets startServer.sh check that the server on this port is ours
    case '/api/sessions': return send(res, 200, sessions());
    case '/api/usage': return send(res, 200, usageTotals());
    case '/api/stat': { const s = session(); return send(res, 200, { size: s.size, mtime: s.mtime }); } // polled while a session is open
    case '/api/session': { const s = session(); return send(res, 200, { ...s, subagents: subagents(s), lines: await readLines(s.file) }); }
    case '/api/subagent': { // one subagent's own transcript
      const s = session(), a = u.searchParams.get('agent') || '', f = subagentFile(s, a);
      if (!f) throw new HttpError(400, 'Invalid subagent id');
      if (!fs.existsSync(f)) throw new HttpError(404, 'This subagent left no transcript');
      return send(res, 200, { ...(subagents(s).find(x => x.agentId === a) || {}), lines: await readLines(f) }); // meta.json can't replace the transcript
    }
    case '/api/before': { // a file Claude edited: as it was before the session, and as it is now
      const r = beforeAfter(session(), path.resolve(u.searchParams.get('path') || ''));
      if (!r) throw new HttpError(404, 'This session saved no original of that file');
      return send(res, 200, r);
    }
    case '/api/readme': return send(res, 200, { content: fs.readFileSync(path.join(__dirname, 'README.md'), 'utf8') }); // About this app
    case '/api/claude-dir': return send(res, 200, claudeDir());
    case '/api/config': return send(res, 200, configGroups(u.searchParams.get('cwd') ? expand(u.searchParams.get('cwd')) : ''));
    case '/api/file': { // read one settings, CLAUDE.md, memory, skill, command or plan file
      const f = expand(u.searchParams.get('path') || '');
      if (!readable(f)) throw new HttpError(403, `This page can only show Claude Code's own files, not ${tilde(f)}`);
      if (!fs.existsSync(f)) return send(res, 200, { content: '', missing: true });
      return send(res, 200, { content: fs.readFileSync(f, 'utf8') });
    }
  }
  throw new HttpError(404, 'Not found');
}

http.createServer(async (req, res) => {
  try { await handle(req, res); }
  catch (e) {
    if (!(e instanceof HttpError)) console.error(e); // details go to server.log, not to the page
    if (res.headersSent) return res.end();
    send(res, e instanceof HttpError ? e.code : 500, { error: e instanceof HttpError ? e.message : 'Server error (details are in server.log)' });
  }
}).on('error', e => {
  if (e.code !== 'EADDRINUSE') throw e;
  console.error(`Port ${PORT} is already in use. ./startServer.sh stops an older Claude Sessions server by itself;\n` +
    `if another program uses the port, start this one on another: CLAUDE_SESSIONS_PORT=4568 ./startServer.sh`);
  process.exit(1);
}).listen(PORT, '127.0.0.1', () => console.log(`Claude Sessions on http://localhost:${PORT}`));

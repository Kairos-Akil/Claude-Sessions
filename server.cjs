// Claude Sessions: a local web page for browsing your Claude Code sessions. Run: node server.cjs  ->  http://localhost:4567
// It never writes, deletes or runs anything: it only reads files under ~/.claude (plus CLAUDE.md files), and lists the
// names and change times (never the contents) of the files in a session's folder, for Files changed.
// This file starts the server, checks every request and routes it; the work happens in server/*.cjs.
const http = require('http'), fs = require('fs'), path = require('path'), crypto = require('crypto');
const { HOME, CLAUDE, expand, tilde } = require('./server/paths.cjs');
const { sessions, find, readLines, readSession, readNewLines, subagents, subagentFile, subagentChanges, usageTotals } = require('./server/sessions.cjs');
const { readable, configGroups, claudeDir, beforeAfter } = require('./server/setup.cjs');
const { changedFiles, recording, scannable } = require('./server/touched.cjs');
const { BUILT_FOR, APP_VERSION } = require('./server/claude-version.cjs');

const PORT = Number(process.env.CLAUDE_SESSIONS_PORT) || 4567; // change it with CLAUDE_SESSIONS_PORT=… (startServer.sh reads it too)
const PUBLIC = path.join(__dirname, 'public');

// Who may read your sessions: only someone holding the key. It's kept in .token in this folder, readable by you only,
// and stays the same across restarts. startServer.sh and the app menu hand it to the page once in the address (#key=…,
// a part browsers never send to any server); the page keeps it in its own storage (tied to this exact address and port)
// and sends it with every API request. Without it, another user on the same computer could open this port and read
// your sessions. Other websites can't get it either, and the custom header it travels in makes the browser refuse
// their requests anyway; the Host check stops DNS rebinding.
// On Windows, chmod doesn't make a file private (it only sets read-only), so there the key lives in %LOCALAPPDATA%,
// which Windows keeps private to your user. start.cjs looks in the same place.
const KEY_FILE = process.platform === 'win32' && process.env.LOCALAPPDATA ? path.join(process.env.LOCALAPPDATA, 'Claude Sessions', '.token') : path.join(__dirname, '.token');
function loadKey() {
  try { const k = fs.readFileSync(KEY_FILE, 'utf8').trim(); if (/^[0-9a-f]{48}$/.test(k)) { fs.chmodSync(KEY_FILE, 0o600); return k; } } catch {}
  const k = crypto.randomBytes(24).toString('hex'); fs.mkdirSync(path.dirname(KEY_FILE), { recursive: true }); fs.writeFileSync(KEY_FILE, k + '\n', { mode: 0o600 }); return k;
}
const KEY = loadKey();
// Compared as bytes: a key with non-ASCII characters can match in length as text but not as bytes
const isKey = k => { if (typeof k !== 'string') return false; const a = Buffer.from(k), b = Buffer.from(KEY); return a.length === b.length && crypto.timingSafeEqual(a, b); };
const HOSTS = new Set([`127.0.0.1:${PORT}`, `localhost:${PORT}`]);
const ORIGINS = new Set([...HOSTS].map(h => `http://${h}`));

// The page checks this on every answer and warns you when the server running is older than the page (restart needed).
// Raise it whenever the API changes, together with UI_VERSION in public/js/core.js.
const UI_VERSION = '13';

// The browser may only run this page's own script files, load its own styles and fonts, and talk to this server.
// Transcripts contain text from websites and tools; this is a second line of defence behind the page's HTML escaping.
const CSP = "default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self'; " +
  "connect-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'";
const SAFE = { 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'no-referrer', 'Cross-Origin-Resource-Policy': 'same-origin', 'Cross-Origin-Opener-Policy': 'same-origin' };

for (const sig of ['SIGINT', 'SIGTERM']) process.on(sig, () => process.exit(0));
// start.cjs stops the server it finds in .pid-<port> before starting a new one; removed again when this server stops
const PID_FILE = path.join(__dirname, `.pid-${PORT}`);
process.on('exit', () => { try { if (fs.readFileSync(PID_FILE, 'utf8') === String(process.pid)) fs.unlinkSync(PID_FILE); } catch {} });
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
  if (!isKey(req.headers['x-key'])) throw new HttpError(401, 'This page needs its key. Open it with the start script or the app menu.');
  const session = () => { const s = find(u.searchParams.get('id')); if (!s) throw new HttpError(404, 'Session not found'); return s; };

  switch (u.pathname) {
    // The start script checks the server is ours; About shows the folder, and which Claude Code this app was made for
    // next to the one you use (the version in your most recent session)
    case '/api/ping': return send(res, 200, { ok: true, app: APP_VERSION, claude: tilde(CLAUDE), builtFor: BUILT_FOR, using: sessions().find(s => s.version)?.version || '' });
    case '/api/sessions': return send(res, 200, sessions());
    case '/api/usage': return send(res, 200, usageTotals());
    // Not called "stat": ad and tracker blockers (uBlock Origin, DuckDuckGo, Brave) block addresses like /api/stat
    case '/api/latest': { const s = session(); return send(res, 200, { size: s.size, mtime: s.mtime, state: s.state, proc: s.proc, procSince: s.procSince }); } // polled while a session is open
    case '/api/session': { const s = session(); return send(res, 200, { ...s, subagents: subagents(s), ...await readSession(s.file) }); }
    case '/api/new': { // what a session added after byte "from" (live updates while it's open)
      const s = session(), from = Number(u.searchParams.get('from'));
      if (!Number.isSafeInteger(from) || from < 0) throw new HttpError(400, 'Invalid position');
      const r = readNewLines(s.file, from);
      return send(res, 200, r ? { ...s, subagents: subagents(s), ...r } : { reset: true });
    }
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
    case '/api/touched': { // files in the session's folder that changed while it ran (see server/touched.cjs)
      const s = session(), from = Date.parse(s.started) || 0;
      const rec = recording(s.cwd);
      if (!s.cwd || !from || !scannable(s.cwd) || !fs.existsSync(s.cwd)) return send(res, 200, { files: [], partial: false, ...rec });
      return send(res, 200, { ...changedFiles(s.cwd, from - 2000, s.mtime + 5000), ...rec });
    }
    case '/api/agent-changes': return send(res, 200, { agents: await subagentChanges(session()) }); // files subagents changed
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

// CLAUDE_SESSIONS_DEBUG=1 ./startServer.sh writes every API request to server.log: when it came in, and whether and how
// fast it was answered (or "no answer" when the browser gave up on it first). For finding out why a page doesn't update.
const DEBUG = process.env.CLAUDE_SESSIONS_DEBUG === '1';
let reqNo = 0;
function debugLog(req, res) {
  const n = ++reqNo, t0 = Date.now(), what = `#${n} ${req.url.replace(/[?&]?(id|path)=[^&]*/g, '').slice(0, 100)}`;
  const ua = /Firefox/.test(req.headers['user-agent'] || '') ? 'firefox' : /Chrome/.test(req.headers['user-agent'] || '') ? 'chrome' : 'other';
  console.log(`${new Date(t0).toISOString().slice(11, 23)} → ${what} (${ua}, connection ${req.socket.remotePort})`);
  let done = false;
  res.on('finish', () => { done = true; console.log(`${new Date().toISOString().slice(11, 23)} ← ${what} ${res.statusCode} in ${Date.now() - t0} ms`); });
  res.on('close', () => { if (!done) console.log(`${new Date().toISOString().slice(11, 23)} ✕ ${what} no answer (closed after ${Date.now() - t0} ms)`); });
}

http.createServer(async (req, res) => {
  if (DEBUG && req.url.startsWith('/api/')) debugLog(req, res);
  try { await handle(req, res); }
  catch (e) {
    if (!(e instanceof HttpError)) console.error(e); // details go to server.log, not to the page
    if (res.headersSent) return res.end();
    send(res, e instanceof HttpError ? e.code : 500, { error: e instanceof HttpError ? e.message : 'Server error (details are in server.log)' });
  }
}).on('error', e => {
  if (e.code !== 'EADDRINUSE') throw e;
  console.error(`Port ${PORT} is already in use. The start script (startServer.sh, startServer.cmd or node start.cjs) stops an\n` +
    `older Claude Sessions server by itself; if another program uses the port, start on another: CLAUDE_SESSIONS_PORT=4568`);
  process.exit(1);
}).listen(PORT, '127.0.0.1', () => {
  fs.writeFileSync(PID_FILE, String(process.pid), { mode: 0o600 });
  console.log(`Claude Sessions ${APP_VERSION} on http://localhost:${PORT}${DEBUG ? ' (debug log on)' : ''}`);
});

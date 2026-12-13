// Read-only local web UI for browsing Claude Code sessions. Run: node server.cjs  ->  http://localhost:4567
// It never writes, deletes or runs anything: every endpoint only reads files under ~/.claude (plus CLAUDE.md files).
const http = require('http'), fs = require('fs'), path = require('path'), os = require('os'), crypto = require('crypto');
const HOME = os.homedir(), CLAUDE = path.join(HOME, '.claude'), PROJ = path.join(CLAUDE, 'projects');
const PORT = 4567;

// Only our own page may use the API: it gets this per-run token embedded in the HTML and sends it as a header.
// A custom header forces a CORS preflight, which other websites can't pass; the Host check stops DNS rebinding.
// Your sessions are private, so this still matters even though nothing can be changed.
const TOKEN = crypto.randomBytes(24).toString('hex');
const HOSTS = new Set([`127.0.0.1:${PORT}`, `localhost:${PORT}`]);
const ORIGINS = new Set([...HOSTS].map(h => `http://${h}`));
const ID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

for (const sig of ['SIGINT', 'SIGTERM']) process.on(sig, () => process.exit(0));
process.on('uncaughtException', e => console.error('Unexpected error:', e));
process.on('unhandledRejection', e => console.error('Unexpected error:', e));

const expand = p => path.resolve(String(p).replace(/^~(?=$|\/)/, HOME));
const tilde = p => p.startsWith(HOME) ? '~' + p.slice(HOME.length) : p;
const isDir = p => { try { return fs.statSync(p).isDirectory(); } catch { return false; } };

// Text Claude Code puts in the user turn that you didn't type
const INJECTED = /^\s*(<(local-command-|command-(name|message|args)|system-reminder|task-notification|user-prompt-submit-hook)|\[Request interrupted)/;

// A real prompt typed by the user (not a tool result or text Claude Code injects; pasted text counts as yours)
function promptText(j) {
  if (j.type !== 'user' || j.isMeta || j.isCompactSummary) return '';
  const c = j.message?.content;
  const t = typeof c === 'string' ? c : Array.isArray(c) ? (c.find(b => b?.type === 'text')?.text || '') : '';
  if (INJECTED.test(t)) return '';
  return t.replace(/<\/?pasted_content[^>]*>/g, ' ').trim();
}

// Project folder names are paths with every non-alphanumeric character turned into '-'.
// Rebuild the real path by walking the disk and matching each entry's encoded name. '' if the folder is gone.
const decoded = new Map();
function decodeProject(name) {
  if (decoded.has(name)) return decoded.get(name);
  const enc = n => n.replace(/[^a-zA-Z0-9]/g, '-');
  const walk = (dir, rest) => {
    if (!rest) return dir;
    let entries; try { entries = fs.readdirSync(dir); } catch { return null; }
    for (const e of entries) {
      const pre = '-' + enc(e);
      if (rest === pre || rest.startsWith(pre + '-')) { const r = walk(path.join(dir, e), rest.slice(pre.length)); if (r) return r; }
    }
    return null;
  };
  const r = walk('/', name) || '';
  decoded.set(name, r);
  return r;
}

const dayKey = t => { const d = new Date(t); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };

// What the session is doing, judged from its last message:
// done = Claude finished its answer, question / plan = Claude is waiting for your answer or approval,
// tool = a tool is running (or Claude Code is waiting for your permission to run it), working = Claude is thinking
function stateOf(last) {
  if (!last) return 'done';
  if (last.type === 'assistant') {
    const c = last.message?.content, b = Array.isArray(c) ? c.filter(x => x?.type === 'tool_use').at(-1) : null;
    if (last.message?.stop_reason === 'tool_use' || b) return b?.name === 'AskUserQuestion' ? 'question' : b?.name === 'ExitPlanMode' ? 'plan' : 'tool';
    return 'done';
  }
  const c = last.message?.content, t = typeof c === 'string' ? c : Array.isArray(c) ? (c.find(x => x?.type === 'text')?.text || '') : '';
  return /^\s*\[Request interrupted/.test(t) || /<local-command-stdout>/.test(t) ? 'done' : 'working';
}

const cache = new Map(); // file -> { mtime, info }, so the overview only re-parses changed sessions
function summarize(file, mtime) {
  const hit = cache.get(file);
  if (hit && hit.mtime === mtime) return hit.info;
  const info = { title: '', firstPrompt: '', lastPrompt: '', prompts: 0, cwd: '', started: '', model: '' };
  // Usage for the Usage page: per day, per hour of day and per model. One reply can be stored as several lines
  // sharing a message id and the same usage numbers, so each message id is counted once.
  const usage = { days: {} }, seen = new Set();
  const day = t => (usage.days[dayKey(t)] ??= { prompts: 0, out: 0, read: 0, replies: 0, h: Array(24).fill(0), m: {} }); // h = your messages per hour of day, m = tokens Claude wrote per model
  let last = null;
  for (const l of fs.readFileSync(file, 'utf8').split('\n')) {
    if (!l) continue;
    let j; try { j = JSON.parse(l); } catch { continue; }
    if (!j || typeof j !== 'object') continue;
    if (typeof j.cwd === 'string') info.cwd ||= j.cwd;
    if (typeof j.entrypoint === 'string') info.entry ||= j.entrypoint;
    if (!info.started && j.timestamp) info.started = j.timestamp;
    if (j.type === 'ai-title') info.title = String(j.aiTitle || '');
    if (j.type === 'custom-title') info.custom = String(j.customTitle || '');
    if (j.type === 'user' || j.type === 'assistant') last = j;
    const ts = Date.parse(j.timestamp) || 0;
    if (j.type === 'assistant' && j.message?.model && j.message.model !== '<synthetic>') {
      info.model = j.message.model;
      const u = j.message.usage, id = j.message.id;
      if (u && id && ts && !seen.has(id)) {
        seen.add(id);
        const out = u.output_tokens || 0, read = (u.input_tokens || 0) + (u.cache_read_input_tokens || 0) + (u.cache_creation_input_tokens || 0);
        const d = day(ts); d.out += out; d.read += read; d.replies++; d.m[j.message.model] = (d.m[j.message.model] || 0) + out;
      }
    }
    const p = promptText(j);
    if (p) {
      info.prompts++; info.firstPrompt ||= p.slice(0, 200); info.lastPrompt = p.slice(0, 200);
      if (ts) { const d = day(ts); d.prompts++; d.h[new Date(ts).getHours()]++; }
    }
  }
  info.title = info.custom || info.title || info.firstPrompt.slice(0, 80) || '(empty session)';
  info.state = stateOf(last);
  // Started by a program (Agent SDK, e.g. a plugin's background review) instead of by you in the terminal ("cli")
  info.auto = /^sdk/.test(info.entry || '');
  cache.set(file, { mtime, info, usage });
  return info;
}
const usageOf = s => cache.get(s.file)?.usage;

function projectDirs() {
  if (!isDir(PROJ)) return [];
  return fs.readdirSync(PROJ).filter(p => isDir(path.join(PROJ, p)));
}
function hasMemoryFiles(m) { return isDir(m) && fs.readdirSync(m).some(f => f.endsWith('.md')); }

function sessionInfo(p, f) {
  const dir = path.join(PROJ, p), file = path.join(dir, f), id = f.slice(0, -6);
  let st; try { st = fs.statSync(file); } catch { return null; } // e.g. a dangling symlink
  if (!st.isFile() || !ID_RE.test(id)) return null;
  const memory = path.join(dir, 'memory');
  const s = { id, project: p, file, memory, hasMemory: hasMemoryFiles(memory), mtime: st.mtimeMs, size: st.size, ...summarize(file, st.mtimeMs) };
  s.cwd ||= decodeProject(p); // sessions that never recorded a folder
  return s;
}
function sessions() {
  const out = [];
  for (const p of projectDirs())
    for (const f of fs.readdirSync(path.join(PROJ, p))) if (f.endsWith('.jsonl')) { const s = sessionInfo(p, f); if (s) out.push(s); }
  return out.sort((a, b) => b.mtime - a.mtime);
}
function find(id) {
  if (!ID_RE.test(id || '')) return null;
  for (const p of projectDirs()) if (fs.existsSync(path.join(PROJ, p, id + '.jsonl'))) return sessionInfo(p, id + '.jsonl');
  return null;
}

// The Setup panel may only show Claude Code's own files: settings, CLAUDE.md, memory, skills, subagent
// definitions, custom commands and plans. The real path (after following symlinks) must match too.
const READABLE = /(\/CLAUDE\.md|\/\.claude\/settings(\.local)?\.json|\/\.claude\/(skills\/[^/]+\/SKILL\.md|agents\/[^/]+\.md|commands\/[^/]+\.md|plans\/[^/]+\.md))$/;
function readable(f) {
  const ok = p => {
    const rel = path.relative(PROJ, p).split(path.sep);
    if (rel.length === 3 && rel[0] !== '..' && rel[1] === 'memory' && rel[2].endsWith('.md')) return true;
    return READABLE.test(p);
  };
  if (!ok(f)) return false;
  try { return ok(fs.realpathSync(f)); } catch { return true; } // a file that doesn't exist yet is shown as "not created"
}

// Subagents keep their own transcript next to the session: <project>/<session id>/subagents/agent-<id>.jsonl (+ .meta.json)
const AGENT_RE = /^[a-z0-9]{1,40}$/i;
function subagents(s) {
  const dir = path.join(PROJ, s.project, s.id, 'subagents');
  if (!isDir(dir)) return [];
  const out = [];
  for (const f of fs.readdirSync(dir)) {
    const m = /^agent-([a-z0-9]+)\.jsonl$/i.exec(f); if (!m) continue;
    let meta = {}; try { meta = JSON.parse(fs.readFileSync(path.join(dir, `agent-${m[1]}.meta.json`), 'utf8')); } catch {}
    out.push({ agentId: m[1], ...meta });
  }
  return out;
}
// Only the line types the page shows; skips large internal lines such as api-request-blob
async function readLines(file) {
  const lines = [];
  for (const l of (await fs.promises.readFile(file, 'utf8')).split('\n')) {
    if (!l) continue;
    try { const j = JSON.parse(l); if (j && ['user', 'assistant', 'attachment'].includes(j.type)) lines.push(j); } catch {}
  }
  return lines;
}
// Size and file count of a folder, stopping after a limit so a huge folder can't stall the server
function du(p, budget = { n: 20000 }) {
  let size = 0, files = 0;
  let st; try { st = fs.lstatSync(p); } catch { return { size, files }; }
  if (!st.isDirectory()) return { size: st.size, files: 1 };
  let entries; try { entries = fs.readdirSync(p); } catch { return { size, files }; }
  for (const e of entries) {
    if (--budget.n < 0) break;
    const r = du(path.join(p, e), budget); size += r.size; files += r.files;
  }
  return { size, files };
}
// Before / after for a file Claude edited: Claude Code saves each file as it was before Claude's first change in a
// session (~/.claude/file-history/<session>/<hash>@v1, used by /rewind); the session file says which hash belongs to
// which path. Only paths listed there can be read, so this never opens arbitrary files.
const MAX_TEXT = 3e6;
function readText(f) {
  try { const st = fs.statSync(f); if (!st.isFile()) return null; if (st.size > MAX_TEXT) return { tooBig: true };
    const b = fs.readFileSync(f); return b.includes(0) ? { binary: true } : { text: b.toString('utf8') }; } catch { return null; }
}
function beforeAfter(s, file) {
  let hash = null, known = false;
  for (const l of fs.readFileSync(s.file, 'utf8').split('\n')) {
    if (!l.includes('"file-history-snapshot"')) continue;
    let j; try { j = JSON.parse(l); } catch { continue; }
    for (const [k, v] of Object.entries(j.snapshot?.trackedFileBackups || {})) {
      const full = path.isAbsolute(k) ? k : path.resolve(s.cwd || v?.realParentDir || '/', k);
      if (full !== file) continue;
      known = true; if (v?.backupFileName) hash ??= String(v.backupFileName).split('@')[0];
    }
  }
  if (!known) return null;
  const dir = path.join(CLAUDE, 'file-history', s.id), v1 = hash && /^[0-9a-f]+$/.test(hash) ? path.join(dir, hash + '@v1') : null;
  return { before: v1 && fs.existsSync(v1) ? readText(v1) : null, created: !!hash && !(v1 && fs.existsSync(v1)), saved: !!hash, now: readText(file) };
}

const mdFiles = (dir, pattern) => { try { return fs.readdirSync(dir).filter(f => pattern.test(f)).sort(); } catch { return []; } };

class HttpError extends Error { constructor(code, msg) { super(msg); this.code = code; } }
// The page checks this on every answer and warns you when the server running is older than the page (restart needed).
// Raise it whenever the API changes, together with UI_VERSION in index.html.
const UI_VERSION = '6';
const send = (res, code, body, type = 'application/json') => {
  res.writeHead(code, { 'Content-Type': type, 'Cache-Control': 'no-store', 'X-UI-Version': UI_VERSION });
  res.end(typeof body === 'string' ? body : JSON.stringify(body));
};

async function handle(req, res) {
  if (!HOSTS.has(req.headers.host)) throw new HttpError(403, 'Unknown host');
  if (req.headers.origin && !ORIGINS.has(req.headers.origin)) throw new HttpError(403, 'Cross-site request blocked');
  if (req.method !== 'GET' && req.method !== 'HEAD') throw new HttpError(405, 'This page is read-only');
  const u = new URL(req.url, 'http://x');

  if (u.pathname === '/') {
    const html = fs.readFileSync(path.join(__dirname, 'index.html'), 'utf8').replace('</head>', `<meta name="token" content="${TOKEN}"></head>`);
    return send(res, 200, html, 'text/html; charset=utf-8');
  }
  if (u.pathname.startsWith('/fonts/')) { // self-hosted fonts, so the page never contacts Google
    const f = path.join(__dirname, 'fonts', path.basename(u.pathname));
    if (!f.endsWith('.woff2') || !fs.existsSync(f)) throw new HttpError(404, 'Not found');
    res.writeHead(200, { 'Content-Type': 'font/woff2', 'Cache-Control': 'max-age=31536000' });
    return res.end(fs.readFileSync(f));
  }
  if (!u.pathname.startsWith('/api/')) throw new HttpError(404, 'Not found');
  const tok = String(req.headers['x-token'] || '');
  if (tok.length !== TOKEN.length || !crypto.timingSafeEqual(Buffer.from(tok), Buffer.from(TOKEN))) throw new HttpError(403, 'Missing or wrong token. Reload the page.');

  if (u.pathname === '/api/sessions') return send(res, 200, sessions());

  if (u.pathname === '/api/usage') { // everything the Usage page shows, added up over all sessions
    const days = {}, projects = {};
    for (const s of sessions()) {
      const us = usageOf(s); if (!us) continue;
      const p = projects[s.cwd || s.project] ??= { path: s.cwd || s.project, days: {} };
      for (const [d, v] of Object.entries(us.days)) {
        const t = days[d] ??= { prompts: 0, out: 0, read: 0, replies: 0, sessions: 0, h: Array(24).fill(0), m: {} };
        // automatic sessions count for tokens, but their prompts were written by a program, not by you
        const yours = s.auto ? 0 : 1;
        if (yours) v.h.forEach((n, i) => t.h[i] += n);
        for (const [m, n] of Object.entries(v.m)) t.m[m] = (t.m[m] || 0) + n; t.prompts += v.prompts * yours; t.out += v.out; t.read += v.read; t.replies += v.replies; t.sessions++;
        const pd = p.days[d] ??= { prompts: 0, out: 0, sessions: 0 }; pd.prompts += v.prompts * yours; pd.out += v.out; pd.sessions++;
      }
    }
    return send(res, 200, { days, projects: Object.values(projects) });
  }

  if (u.pathname === '/api/stat') { // cheap "has this session changed?" check, polled while a session is open
    const s = find(u.searchParams.get('id')); if (!s) throw new HttpError(404, 'Session not found');
    return send(res, 200, { size: s.size, mtime: s.mtime });
  }

  if (u.pathname === '/api/session') {
    const s = find(u.searchParams.get('id')); if (!s) throw new HttpError(404, 'Session not found');
    return send(res, 200, { ...s, subagents: subagents(s), lines: await readLines(s.file) });
  }

  if (u.pathname === '/api/subagent') { // one subagent's own transcript
    const s = find(u.searchParams.get('id')); if (!s) throw new HttpError(404, 'Session not found');
    const a = u.searchParams.get('agent') || '';
    if (!AGENT_RE.test(a)) throw new HttpError(400, 'Invalid subagent id');
    const f = path.join(PROJ, s.project, s.id, 'subagents', `agent-${a}.jsonl`);
    if (!fs.existsSync(f)) throw new HttpError(404, 'This subagent left no transcript');
    return send(res, 200, { lines: await readLines(f), ...(subagents(s).find(x => x.agentId === a) || {}) });
  }

  if (u.pathname === '/api/before') { // a file Claude edited: as it was before the session, and as it is now
    const s = find(u.searchParams.get('id')); if (!s) throw new HttpError(404, 'Session not found');
    const r = beforeAfter(s, path.resolve(u.searchParams.get('path') || ''));
    if (!r) throw new HttpError(404, 'This session saved no original of that file');
    return send(res, 200, r);
  }

  if (u.pathname === '/api/claude-dir') { // what's inside ~/.claude, for the "Claude folder" map
    const entries = (isDir(CLAUDE) ? fs.readdirSync(CLAUDE) : []).map(name => {
      const p = path.join(CLAUDE, name); let dir = false; try { dir = fs.statSync(p).isDirectory(); } catch {}
      return { name, dir, ...du(p) };
    }).sort((a, b) => b.dir - a.dir || a.name.localeCompare(b.name));
    const cj = path.join(HOME, '.claude.json'); let extra = null;
    try { extra = { name: '~/.claude.json', size: fs.statSync(cj).size }; } catch {}
    return send(res, 200, { root: tilde(CLAUDE), entries, extra });
  }

  if (u.pathname === '/api/config') { // every settings, CLAUDE.md and memory file, for the side panel
    const cwd = u.searchParams.get('cwd') ? expand(u.searchParams.get('cwd')) : '';
    const item = (label, p, sub) => ({ label, path: p, sub, exists: fs.existsSync(p) });
    const settings = [item('All projects', path.join(CLAUDE, 'settings.json'))];
    const instructions = [item('All projects', path.join(CLAUDE, 'CLAUDE.md'))];
    if (cwd && isDir(cwd) && cwd !== HOME) { // in your home folder these would be the same files as "All projects"
      settings.push(item('This project (shared)', path.join(cwd, '.claude', 'settings.json')),
                    item('This project (only me)', path.join(cwd, '.claude', 'settings.local.json')));
      instructions.push(item('This project', path.join(cwd, 'CLAUDE.md')));
    }
    const cwdOf = {}; for (const s of sessions()) cwdOf[s.project] ||= s.cwd;
    const memory = [];
    for (const p of projectDirs()) {
      const m = path.join(PROJ, p, 'memory'); if (!isDir(m)) continue;
      const files = fs.readdirSync(m).filter(f => f.endsWith('.md')).sort((a, b) => (b === 'MEMORY.md') - (a === 'MEMORY.md') || a.localeCompare(b));
      for (const f of files) memory.push(item(f, path.join(m, f), tilde(cwdOf[p] || decodeProject(p) || p)));
    }
    if (cwd) memory.sort((a, b) => (b.sub === tilde(cwd)) - (a.sub === tilde(cwd))); // current folder first
    // Skills, subagent definitions and custom slash commands: yours (~/.claude) and this project's (.claude)
    const roots = [[CLAUDE, 'Yours (all projects)']];
    if (cwd && isDir(cwd) && cwd !== HOME) roots.push([path.join(cwd, '.claude'), 'This project']);
    const skills = [], agents = [], commands = [];
    for (const [r, sub] of roots) {
      for (const d of mdFiles(path.join(r, 'skills'), /^[^.]/)) { const f = path.join(r, 'skills', d, 'SKILL.md'); if (fs.existsSync(f)) skills.push(item(d, f, sub)); }
      for (const f of mdFiles(path.join(r, 'agents'), /\.md$/)) agents.push(item(f.slice(0, -3), path.join(r, 'agents', f), sub));
      for (const f of mdFiles(path.join(r, 'commands'), /\.md$/)) commands.push(item('/' + f.slice(0, -3), path.join(r, 'commands', f), sub));
    }
    // Plan files written in plan mode, newest first
    const pdir = path.join(CLAUDE, 'plans');
    const plans = mdFiles(pdir, /\.md$/).map(f => ({ f, t: fs.statSync(path.join(pdir, f)).mtimeMs })).sort((a, b) => b.t - a.t).slice(0, 40)
      .map(({ f }) => item(f.slice(0, -3).replace(/-/g, ' '), path.join(pdir, f)));
    return send(res, 200, [{ kind: 'settings', title: 'Settings', items: settings },
      { kind: 'instructions', title: 'Instructions (CLAUDE.md)', items: instructions },
      { kind: 'memory', title: 'Memory', items: memory },
      { kind: 'skills', title: 'Skills', items: skills },
      { kind: 'agents', title: 'Subagent definitions', items: agents },
      { kind: 'commands', title: 'Custom commands', items: commands },
      { kind: 'plans', title: 'Plans', items: plans }]);
  }

  if (u.pathname === '/api/file') { // read one settings, CLAUDE.md or memory file
    const f = expand(u.searchParams.get('path') || '');
    if (!readable(f)) throw new HttpError(403, `This page can only show settings, CLAUDE.md and memory files, not ${tilde(f)}`);
    if (!fs.existsSync(f)) return send(res, 200, { content: '', missing: true });
    return send(res, 200, { content: fs.readFileSync(f, 'utf8') });
  }
  throw new HttpError(404, 'Not found');
}

http.createServer(async (req, res) => {
  try { await handle(req, res); }
  catch (e) {
    if (!(e instanceof HttpError)) console.error(e);
    if (res.headersSent) return res.end();
    send(res, e instanceof HttpError ? e.code : 500, { error: e.message || 'Server error' });
  }
}).on('error', e => {
  if (e.code !== 'EADDRINUSE') throw e;
  console.error(`Port ${PORT} is already in use, probably by an older Claude UI server.\n` +
    `Just open http://localhost:${PORT}, or stop the old one with:  fuser -k ${PORT}/tcp`);
  process.exit(1);
}).listen(PORT, '127.0.0.1', () => console.log(`Claude Sessions on http://localhost:${PORT}`));

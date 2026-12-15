// Reading sessions: the list with titles and state, one session's transcript, its subagents, and usage numbers
const fs = require('fs'), path = require('path');
const { CLAUDE, PROJ, ID_RE, isDir } = require('./paths.cjs');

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
  const drive = process.platform === 'win32' && /^([A-Za-z])-(-.*)$/.exec(name); // C:\Users\x is stored as C--Users-x
  const r = (drive ? walk(drive[1] + ':\\', drive[2]) : walk('/', name)) || '';
  decoded.set(name, r);
  return r;
}

const dayKey = t => { const d = new Date(t); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };

// What the session is doing, judged from its last message:
// done = Claude finished its answer, question / plan = Claude is waiting for your answer or approval,
// tool = a tool is running (or Claude Code is waiting for your permission to run it), working = Claude is thinking
// Claude Code writes a "turn_duration" line the moment a turn ends, and every reply line says how it stopped:
// "tool_use" (more is coming, also on text written between tool calls) or "end_turn" (that was the answer).
function stateOf(last) {
  if (!last || last.type === 'system') return 'done'; // the turn_duration line: the turn is over
  if (last.type === 'assistant') {
    const c = last.message?.content, b = Array.isArray(c) ? c.filter(x => x?.type === 'tool_use').at(-1) : null;
    if (b) return b.name === 'AskUserQuestion' ? 'question' : b.name === 'ExitPlanMode' ? 'plan' : 'tool';
    return last.message?.stop_reason === 'tool_use' ? 'working' : 'done';
  }
  const c = last.message?.content, t = typeof c === 'string' ? c : Array.isArray(c) ? (c.find(x => x?.type === 'text')?.text || '') : '';
  return /^\s*\[Request interrupted/.test(t) || /<local-command-stdout>/.test(t) ? 'done' : 'working';
}

const cache = new Map(); // file -> { mtime, info, usage }, so the list only re-parses changed sessions
function summarize(file, mtime) {
  const hit = cache.get(file);
  if (hit && hit.mtime === mtime) return hit.info;
  const info = { title: '', firstPrompt: '', lastPrompt: '', prompts: 0, cwd: '', started: '', model: '' };
  // Usage for the Usage page: per day, per hour of day and per model. One reply can be stored as several lines
  // sharing a message id and the same usage numbers, so each message id is counted once.
  const usage = { days: {} }, seen = new Set();
  const day = t => (usage.days[dayKey(t)] ??= { prompts: 0, out: 0, read: 0, replies: 0, h: Array(24).fill(0), m: {} }); // h = your messages per hour of day, m = tokens Claude wrote per model
  let last = null, leaf = '';
  const msgs = new Set(); // ids of the messages in this file, to spot sessions that are copies of another (see sessions())
  for (const l of fs.readFileSync(file, 'utf8').split('\n')) {
    if (!l) continue;
    let j; try { j = JSON.parse(l); } catch { continue; }
    if (!j || typeof j !== 'object') continue;
    if (typeof j.cwd === 'string') info.cwd ||= j.cwd;
    if (typeof j.entrypoint === 'string') info.entry ||= j.entrypoint;
    if (!info.started && j.timestamp) info.started = j.timestamp;
    if (j.type === 'ai-title') info.title = String(j.aiTitle || '');
    if (j.type === 'custom-title') info.custom = String(j.customTitle || '');
    if (j.type === 'user' || j.type === 'assistant' || (j.type === 'system' && j.subtype === 'turn_duration')) last = j;
    if ((j.type === 'user' || j.type === 'assistant') && typeof j.uuid === 'string') { msgs.add(j.uuid); leaf = j.uuid; }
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
  cache.set(file, { mtime, info, usage, msgs, leaf });
  return info;
}

function projectDirs() {
  if (!isDir(PROJ)) return [];
  try { return fs.readdirSync(PROJ).filter(p => isDir(path.join(PROJ, p))); } catch { return []; }
}
function hasMemoryFiles(m) { return isDir(m) && fs.readdirSync(m).some(f => f.endsWith('.md')); }

function sessionInfo(p, f) {
  const dir = path.join(PROJ, p), file = path.join(dir, f), id = f.slice(0, -6);
  let st; try { st = fs.statSync(file); } catch { return null; } // e.g. a dangling symlink
  if (!st.isFile() || !ID_RE.test(id)) return null;
  const memory = path.join(dir, 'memory');
  // A file that can't be read (e.g. left root-owned by `sudo claude`, or too big) is listed, not fatal
  let info; try { info = summarize(file, st.mtimeMs); } catch (e) { info = { title: `(can't read this session: ${e.code || 'too big or damaged'})`, firstPrompt: '', lastPrompt: '', prompts: 0, cwd: '', started: '', model: '', state: 'done', auto: false }; }
  let hasMemory = false; try { hasMemory = hasMemoryFiles(memory); } catch {}
  const s = { id, project: p, file, memory, hasMemory, mtime: st.mtimeMs, size: st.size, ...info };
  s.cwd ||= decodeProject(p); // sessions that never recorded a folder
  return s;
}
// Resuming a session can save the conversation again under a new id: the new file copies every message so far and
// carries on, the old file stays behind. Claude Code's /resume list hides the old one; here it's marked (copyOf: the
// session that holds the whole conversation), hidden unless you switch it on in Settings, and counted once on Usage.
// A copy: its last message is also in another session of the same folder that goes on past it. Of two files with the
// same last message, the one with the bigger id counts as the copy.
function copyOf(s, others) {
  const me = cache.get(s.file); if (!me?.leaf) return '';
  return others.find(t => {
    const o = t !== s && cache.get(t.file);
    return o && o.msgs.has(me.leaf) && (o.leaf !== me.leaf || t.id < s.id);
  })?.id || '';
}

// What a running Claude Code is doing right now. Each terminal session keeps a small status file in
// ~/.claude/sessions/<pid>.json: status busy, idle or waiting; waitingFor, e.g. "permission prompt"; and statusUpdatedAt,
// when that status began. The transcript can't tell these apart: while Claude Code waits for your permission, nothing
// is written to it. Only these files are read (never the .key files next to them), and only for processes still running.
const RUN_DIR = path.join(CLAUDE, 'sessions');
const alive = pid => { if (!Number.isSafeInteger(pid) || pid <= 0) return false; try { process.kill(pid, 0); return true; } catch (e) { return e.code === 'EPERM'; } };
function running() {
  const m = new Map();
  let files; try { files = fs.readdirSync(RUN_DIR); } catch { return m; }
  for (const f of files) {
    if (!/^\d+\.json$/.test(f)) continue;
    let j; try { j = JSON.parse(fs.readFileSync(path.join(RUN_DIR, f), 'utf8')); } catch { continue; }
    if (!j || typeof j.sessionId !== 'string' || !['busy', 'idle', 'waiting'].includes(j.status) || !alive(j.pid)) continue;
    const r = { status: j.status, waitingFor: typeof j.waitingFor === 'string' ? j.waitingFor : '', since: Number(j.statusUpdatedAt) || 0 };
    if ((m.get(j.sessionId)?.since || -1) < r.since) m.set(j.sessionId, r);
  }
  return m;
}
// What Claude Code shows as waiting for your permission (a tool, a sandbox exception, a teammate's request, a goal)
const PERMISSION = new Set(['permission prompt', 'sandbox request', 'worker request', 'goal proposal']);
function withRun(s, run) {
  const r = run.get(s.id); if (!r) return s;
  s.proc = r.status; s.procSince = r.since; // procSince: when it started waiting, so the page's timer can leave that out
  if (r.status === 'waiting' && s.state !== 'question' && s.state !== 'plan') {
    if (PERMISSION.has(r.waitingFor)) s.state = 'permission';
    else if (r.waitingFor === 'input needed') s.state = 'question'; // a question from an MCP server
  }
  if (r.status === 'idle' && (s.state === 'working' || s.state === 'tool')) s.state = 'done'; // e.g. stopped mid-tool
  return s;
}

function projectSessions(p, run = running()) {
  const here = [];
  for (const f of (() => { try { return fs.readdirSync(path.join(PROJ, p)); } catch { return []; } })()) if (f.endsWith('.jsonl')) { const s = sessionInfo(p, f); if (s) here.push(withRun(s, run)); }
  for (const s of here) { const c = copyOf(s, here); if (c) s.copyOf = c; }
  return here;
}
function sessions() {
  const run = running();
  return projectDirs().flatMap(p => projectSessions(p, run)).sort((a, b) => b.mtime - a.mtime);
}
function find(id) {
  if (!ID_RE.test(id || '')) return null;
  for (const p of projectDirs()) if (fs.existsSync(path.join(PROJ, p, id + '.jsonl'))) return projectSessions(p).find(s => s.id === id) || null;
  return null;
}

// Only the line types the page shows; skips large internal lines such as api-request-blob.
// permission-mode: which mode each turn ran in (Files changed says why commands' changes weren't recorded).
// turn_duration: the line Claude Code writes when a turn ends, with its length ("Churned for 12s")
const SHOWN = new Set(['user', 'assistant', 'attachment', 'permission-mode']);
function parseShown(text) {
  const lines = [];
  for (const l of text.split('\n')) {
    if (!l) continue;
    try { const j = JSON.parse(l); if (j && (SHOWN.has(j.type) || (j.type === 'system' && j.subtype === 'turn_duration'))) lines.push(j); } catch {}
  }
  return lines;
}
async function readLines(file) { return parseShown(await fs.promises.readFile(file, 'utf8')); }
// A whole session, plus "next": the byte where its last complete line ends. Live updates ask for what comes after it,
// so a growing session costs a few KB per update instead of the whole file (which can be tens of MB).
async function readSession(file) {
  const b = await fs.promises.readFile(file), end = b.lastIndexOf(10) + 1;
  return { lines: parseShown(b.toString('utf8', 0, end)), next: end };
}
// Only the complete lines added after byte "from". null when the file got shorter (rewritten): then start over.
function readNewLines(file, from) {
  const fd = fs.openSync(file, 'r');
  try {
    const size = fs.fstatSync(fd).size; if (from > size) return null;
    const b = Buffer.alloc(size - from); fs.readSync(fd, b, 0, b.length, from);
    const end = b.lastIndexOf(10) + 1; // a line still being written waits for the next update
    return { lines: parseShown(b.toString('utf8', 0, end)), next: from + end };
  } finally { fs.closeSync(fd); }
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
    out.push({ ...meta, agentId: m[1] }); // the id from the file name wins over anything in meta.json
  }
  return out;
}
function subagentFile(s, agent) {
  if (!AGENT_RE.test(agent || '')) return null;
  return path.join(PROJ, s.project, s.id, 'subagents', `agent-${agent}.jsonl`);
}
// The files subagents changed, for the session's Files changed list: from each subagent's transcript only its edits
// and commands, and from their results only what says what changed (not the output text)
const CHANGE_TOOLS = new Set(['Edit', 'Write', 'MultiEdit', 'NotebookEdit', 'Bash']);
async function subagentChanges(s) {
  const out = [];
  for (const a of subagents(s)) {
    let lines; try { lines = await readLines(subagentFile(s, a.agentId)); } catch { continue; }
    const ids = new Set(), keep = [];
    for (const m of lines) {
      const c = m.message?.content; if (!Array.isArray(c)) continue;
      if (m.type === 'assistant') {
        const tools = c.filter(b => b?.type === 'tool_use' && CHANGE_TOOLS.has(b.name));
        for (const b of tools) ids.add(b.id);
        if (tools.length) keep.push({ type: 'assistant', timestamp: m.timestamp, message: { content: tools } });
      } else if (m.type === 'user') {
        const res = c.filter(b => b?.type === 'tool_result' && ids.has(b.tool_use_id)).map(b => ({ type: 'tool_result', tool_use_id: b.tool_use_id, is_error: b.is_error }));
        if (!res.length) continue;
        const r = m.toolUseResult && typeof m.toolUseResult === 'object' ? m.toolUseResult : {};
        keep.push({ type: 'user', timestamp: m.timestamp, message: { content: res },
          toolUseResult: { bashEditDiff: r.bashEditDiff, structuredPatch: r.structuredPatch, userModified: r.userModified, type: r.type, filePath: r.filePath } });
      }
    }
    if (ids.size) out.push({ agentId: a.agentId, description: a.description || '', lines: keep });
  }
  return out;
}

// Everything the Usage page shows, added up over all sessions
function usageTotals() {
  const days = Object.create(null), projects = Object.create(null); // keyed by data from transcripts, so no prototype
  for (const s of sessions()) {
    if (s.copyOf) continue; // everything in it is also in the session it was copied into
    const us = cache.get(s.file)?.usage; if (!us) continue;
    const p = projects[s.cwd || s.project] ??= { path: s.cwd || s.project, days: Object.create(null) };
    for (const [d, v] of Object.entries(us.days)) {
      const t = days[d] ??= { prompts: 0, out: 0, read: 0, replies: 0, sessions: 0, h: Array(24).fill(0), m: Object.create(null) };
      // automatic sessions count for tokens, but their prompts were written by a program, not by you
      const yours = s.auto ? 0 : 1;
      if (yours) v.h.forEach((n, i) => t.h[i] += n);
      for (const [m, n] of Object.entries(v.m)) t.m[m] = (t.m[m] || 0) + n; t.prompts += v.prompts * yours; t.out += v.out; t.read += v.read; t.replies += v.replies; t.sessions++;
      const pd = p.days[d] ??= { prompts: 0, out: 0, sessions: 0 }; pd.prompts += v.prompts * yours; pd.out += v.out; pd.sessions++;
    }
  }
  return { days, projects: Object.values(projects) };
}

module.exports = { sessions, find, readLines, readSession, readNewLines, subagents, subagentFile, subagentChanges, usageTotals, projectDirs, decodeProject };

// Claude's own files for the Setup panel (settings, CLAUDE.md, memory, skills, commands, plans, the ~/.claude map),
// and before / after for files Claude edited
const fs = require('fs'), path = require('path');
const { HOME, CLAUDE, CLAUDE_JSON, PROJ, tilde, isDir } = require('./paths.cjs');
const { sessions, projectDirs, decodeProject } = require('./sessions.cjs');

// The Setup panel may only show Claude Code's own files: settings, CLAUDE.md, memory, skills, subagent
// definitions, custom commands and plans. The real path (after following symlinks) must match too.
// What the Setup panel may open: Claude Code's own files and nothing else.
//  - in the Claude folder (~/.claude or CLAUDE_CONFIG_DIR): settings.json, CLAUDE.md, skills/*/SKILL.md, agents/*.md,
//    commands/*.md, plans/*.md, and each project's memory/*.md
//  - in a project: CLAUDE.md, CLAUDE.local.md, .claude/CLAUDE.md, .claude/settings(.local).json and its skills, agents, commands
// A memory folder may be a link to somewhere else (for example a notes vault), so for memory the target only has to be a
// Markdown file; everything else must also match after following links, so a disguised link can't open other files.
// Project files must belong to a folder you used Claude Code in, or one above it (Claude Code reads CLAUDE.md from the
// folders above too); before and after following links. So a project anywhere on the computer works, but a file that's
// only named like CLAUDE.md somewhere else isn't one of your projects' files. Memory notes must be in your home folder.
const IN_CLAUDE = /^(settings\.json|CLAUDE\.md|skills\/[^/]+\/SKILL\.md|(agents|commands|plans)\/[^/]+\.md)$/;
const IN_PROJECT = /(\/CLAUDE(\.local)?\.md|\/\.claude\/CLAUDE\.md|\/\.claude\/settings(\.local)?\.json|\/\.claude\/(skills\/[^/]+\/SKILL\.md|(agents|commands)\/[^/]+\.md))$/;
const inside = (dir, p) => { const r = path.relative(dir, p); return r && !r.startsWith('..') && !path.isAbsolute(r) ? r.split(path.sep).join('/') : null; };
const isMemory = p => /^[^/]+\/memory\/[^/]+\.md$/.test(inside(PROJ, p) || '');
const slashes = p => p.split(path.sep).join('/'); // the patterns use /; Windows paths use \
const inHome = p => p === HOME || !!inside(HOME, p);
// The project a project file belongs to: the folder holding .claude/, or the one holding CLAUDE.md
const projectOf = p => { const i = slashes(p).lastIndexOf('/.claude/'); return i >= 0 ? p.slice(0, i) : path.dirname(p); };
// A folder you ran Claude Code in (a session's folder) or one above such a folder
const usedFolder = dir => sessions().some(s => s.cwd && (s.cwd === dir || !!inside(dir, s.cwd)));
const allowed = p => isMemory(p) || IN_CLAUDE.test(inside(CLAUDE, p) || '') || (IN_PROJECT.test(slashes(p)) && usedFolder(projectOf(p)));
function readable(f) {
  if (!allowed(f)) return false;
  let real; try { real = fs.realpathSync(f); } catch { return true; } // a file that doesn't exist yet is shown as "not created"
  return isMemory(f) ? real.endsWith('.md') && inHome(real) : allowed(real);
}

// The title and one-line description from a Markdown file's header (--- name: … description: … ---), if it has one
function frontmatter(f) {
  let head = '', fd;
  try { if (!fs.statSync(f).isFile()) return {}; fd = fs.openSync(f, 'r'); const b = Buffer.alloc(4096); head = b.toString('utf8', 0, fs.readSync(fd, b, 0, 4096, 0)); }
  catch { return {}; } finally { if (fd !== undefined) fs.closeSync(fd); }
  const m = /^---\r?\n([\s\S]*?)\r?\n---/.exec(head); if (!m) return {};
  const get = k => (new RegExp(`^${k}:\\s*(.+)$`, 'm').exec(m[1])?.[1] || '').trim().replace(/^(["'])(.*)\1$/, '$2');
  return { title: get('name'), desc: get('description') };
}

const mdFiles = (dir, pattern) => { try { return fs.readdirSync(dir).filter(f => pattern.test(f)).sort(); } catch { return []; } };

// Every settings, CLAUDE.md, memory, skill, subagent, command and plan file, grouped for the Setup panel
function configGroups(cwd) {
  const item = (label, p, sub) => ({ label, path: p, sub, exists: fs.existsSync(p), ...(p.endsWith('.md') ? frontmatter(p) : {}) });
  const settings = [item('All projects', path.join(CLAUDE, 'settings.json'))];
  const instructions = [item('All projects', path.join(CLAUDE, 'CLAUDE.md'))];
  if (cwd && isDir(cwd) && cwd !== HOME) { // in your home folder these would be the same files as "All projects"
    settings.push(item('This project (shared)', path.join(cwd, '.claude', 'settings.json')),
                  item('This project (only me)', path.join(cwd, '.claude', 'settings.local.json')));
    instructions.push(item('This project', path.join(cwd, 'CLAUDE.md')), item('This project (in .claude)', path.join(cwd, '.claude', 'CLAUDE.md')),
                      item('This project (only me)', path.join(cwd, 'CLAUDE.local.md')));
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
  const plans = mdFiles(pdir, /\.md$/).map(f => { let t = 0; try { t = fs.statSync(path.join(pdir, f)).mtimeMs; } catch {} return { f, t }; }).sort((a, b) => b.t - a.t).slice(0, 40)
    .map(({ f }) => item(f.slice(0, -3).replace(/-/g, ' '), path.join(pdir, f)));
  return [{ kind: 'settings', title: 'Settings', items: settings },
    { kind: 'instructions', title: 'Instructions (CLAUDE.md)', items: instructions },
    { kind: 'memory', title: 'Memory', items: memory },
    { kind: 'skills', title: 'Skills', items: skills },
    { kind: 'agents', title: 'Subagent definitions', items: agents },
    { kind: 'commands', title: 'Custom commands', items: commands },
    { kind: 'plans', title: 'Plans', items: plans }];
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
// What's inside ~/.claude, for the "Claude folder" map
function claudeDir() {
  const entries = (isDir(CLAUDE) ? fs.readdirSync(CLAUDE) : []).map(name => {
    const p = path.join(CLAUDE, name); let dir = false; try { dir = fs.statSync(p).isDirectory(); } catch {}
    return { name, dir, ...du(p) };
  }).sort((a, b) => b.dir - a.dir || a.name.localeCompare(b.name));
  let extra = null; // ~/.claude.json lives outside the folder (inside it when CLAUDE_CONFIG_DIR is set, then it's listed above)
  if (!process.env.CLAUDE_CONFIG_DIR) try { extra = { name: tilde(CLAUDE_JSON), size: fs.statSync(CLAUDE_JSON).size }; } catch {}
  return { root: tilde(CLAUDE), entries, extra };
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

module.exports = { readable, configGroups, claudeDir, beforeAfter };

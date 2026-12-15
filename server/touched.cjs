// Files in a session's folder that changed while the session ran, with their last change time. The page matches these
// times against the Bash commands Claude ran, to show files a command changed: the transcript only records changes made
// with Edit and Write, not ones made by commands like sed, cp, git or a script.
// Only names and times are read, never file contents. Big folders (e.g. your home folder) are checked only partly.
const fs = require('fs'), path = require('path');
const { CLAUDE, HOME } = require('./paths.cjs');

// Folders that are huge, generated, or not the project's own files
const SKIP = new Set(['.git', 'node_modules', '.venv', 'venv', '__pycache__', '.cache', 'dist', 'build', '.next', '.nuxt',
  'target', '.gradle', '.idea', 'Pods', '.tox', '.mypy_cache', '.pytest_cache', 'coverage', '.turbo', '.parcel-cache']);
const KEEP_HIDDEN = new Set(['.claude', '.github', '.vscode']); // other hidden folders (.config, .mozilla, …) are skipped
const MAX_ENTRIES = 60000, MAX_MS = 1500, MAX_FILES = 3000;

// Inside Claude Code's own folder (~/.claude) only what Claude may change for you: settings, CLAUDE.md, memory notes,
// skills, subagents, commands, plans. Not Claude Code's bookkeeping (transcripts, history, status files, caches): it
// writes those itself all the time, also while a command runs, so they'd look like the command changed them.
const CLAUDE_DIRS = /^(projects(\/[^/]+(\/memory(\/.*)?)?)?|(skills|agents|commands|plans|output-styles)(\/.*)?)$/;
const CLAUDE_FILES = /^(settings(\.local)?\.json|CLAUDE\.md|keybindings\.json|projects\/[^/]+\/memory\/.+|(skills|agents|commands|plans|output-styles)\/.+)$/;
const inside = (p, dir) => p === dir || p.startsWith(dir + path.sep);
const relClaude = p => path.relative(CLAUDE, p).split(path.sep).join('/');

// The folder comes from the transcript; only folders in your home folder are looked at
const scannable = dir => !!dir && inside(path.resolve(dir), HOME);

function changedFiles(root, from, to) {
  const files = [], t0 = Date.now();
  let seen = 0, partial = false;
  const stack = [root];
  walk: while (stack.length) {
    const dir = stack.pop();
    let entries; try { entries = fs.readdirSync(dir, { withFileTypes: true }); } catch { continue; }
    const inClaude = inside(dir, CLAUDE);
    for (const e of entries) {
      // The limits are checked inside a folder too: one with many thousands of files mustn't hold the server up
      if (++seen > MAX_ENTRIES || ((seen & 255) === 0 && Date.now() - t0 > MAX_MS)) { partial = true; break walk; }
      const p = path.join(dir, e.name);
      if (e.isDirectory()) {
        if (inside(p, CLAUDE) ? p === CLAUDE || CLAUDE_DIRS.test(relClaude(p)) : !SKIP.has(e.name) && (e.name[0] !== '.' || KEEP_HIDDEN.has(e.name))) stack.push(p);
        continue;
      }
      if (!e.isFile() || (inClaude && !CLAUDE_FILES.test(relClaude(p)))) continue; // symlinks, sockets; Claude Code's bookkeeping
      let m; try { m = fs.statSync(p).mtimeMs; } catch { continue; }
      if (m >= from && m <= to) files.push({ path: p, mtime: m });
    }
  }
  files.sort((a, b) => b.mtime - a.mtime);
  return { files: files.slice(0, MAX_FILES), partial: partial || files.length > MAX_FILES };
}

// What decides whether Claude Code records the files a Bash command changed (its "bashEditDiff"): it only can inside a
// git project, and outside auto and bypass mode only when bashEditDiffEnabled is true in your own settings.json.
// setting: true, false, or null when it isn't set (then the permission mode decides).
function inGit(dir) {
  for (let d = path.resolve(dir), i = 0; i < 64; i++) {
    if (fs.existsSync(path.join(d, '.git'))) return true;
    const up = path.dirname(d); if (up === d) return false; d = up;
  }
  return false;
}
function recording(cwd) {
  let setting = null;
  try { const v = JSON.parse(fs.readFileSync(path.join(CLAUDE, 'settings.json'), 'utf8')).bashEditDiffEnabled; if (typeof v === 'boolean') setting = v; } catch {}
  return { git: !!cwd && inGit(cwd), setting };
}

module.exports = { changedFiles, recording, scannable };

// Files in a session's folder that changed while the session ran, with their last change time. The page matches these
// times against the Bash commands Claude ran, to show files a command changed: the transcript only records changes made
// with Edit and Write, not ones made by commands like sed, cp, git or a script.
// Only names and times are read, never file contents. Big folders (e.g. your home folder) are checked only partly.
const fs = require('fs'), path = require('path');

// Folders that are huge, generated, or not the project's own files
const SKIP = new Set(['.git', 'node_modules', '.venv', 'venv', '__pycache__', '.cache', 'dist', 'build', '.next', '.nuxt',
  'target', '.gradle', '.idea', 'Pods', '.tox', '.mypy_cache', '.pytest_cache', 'coverage', '.turbo', '.parcel-cache']);
const KEEP_HIDDEN = new Set(['.claude', '.github', '.vscode']); // other hidden folders (.config, .mozilla, …) are skipped
const MAX_ENTRIES = 60000, MAX_MS = 1500, MAX_FILES = 3000;

function changedFiles(root, from, to) {
  const files = [], t0 = Date.now();
  let seen = 0, partial = false;
  const stack = [root];
  while (stack.length) {
    if (seen > MAX_ENTRIES || Date.now() - t0 > MAX_MS) { partial = true; break; }
    const dir = stack.pop();
    let entries; try { entries = fs.readdirSync(dir, { withFileTypes: true }); } catch { continue; }
    for (const e of entries) {
      seen++;
      const p = path.join(dir, e.name);
      if (e.isDirectory()) { if (!SKIP.has(e.name) && (e.name[0] !== '.' || KEEP_HIDDEN.has(e.name))) stack.push(p); continue; }
      if (!e.isFile()) continue; // symlinks, sockets, …
      let m; try { m = fs.statSync(p).mtimeMs; } catch { continue; }
      if (m >= from && m <= to) files.push({ path: p, mtime: m });
    }
  }
  files.sort((a, b) => b.mtime - a.mtime);
  return { files: files.slice(0, MAX_FILES), partial: partial || files.length > MAX_FILES };
}

module.exports = { changedFiles };

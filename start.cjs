// Starts (or restarts) Claude Sessions and opens it in your browser. Works on Linux, macOS and Windows.
//   node start.cjs                              what startServer.sh and startServer.cmd run
//   CLAUDE_SESSIONS_PORT=4568 node start.cjs    use another port (default 4567)
// It stops this folder's server if it's still running from before (and nothing else), starts the current one in the
// background (it keeps running after you close the terminal; its output goes to server.log), waits until it answers,
// and opens the page with the key that keeps other users of the computer out.
'use strict';
const fs = require('fs'), { spawn, execFileSync } = require('child_process');
process.chdir(__dirname);
if (process.platform !== 'win32') process.umask(0o077); // server.log, .token and the pid file: readable by you only

const PORT = Number(process.env.CLAUDE_SESSIONS_PORT) || 4567;
const PID_FILE = `.pid-${PORT}`; // written by server.cjs, so a restart knows which process to stop
const sleep = ms => new Promise(r => setTimeout(r, ms));
// The key: in this folder, on Windows in %LOCALAPPDATA% (private to you there; see KEY_FILE in server.cjs)
const KEY_FILE = process.platform === 'win32' && process.env.LOCALAPPDATA ? require('path').join(process.env.LOCALAPPDATA, 'Claude Sessions', '.token') : '.token';
const readKey = () => { try { return fs.readFileSync(KEY_FILE, 'utf8').trim(); } catch { return ''; } };
const run = (cmd, args) => { try { return execFileSync(cmd, args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }); } catch { return ''; } };

class Fail extends Error {}
function notify(msg) { // a desktop notification too, for when it was started from an app menu or by double-click
  const p = process.platform === 'linux' ? ['notify-send', ["Claude Sessions didn't start", msg]]
    : process.platform === 'darwin' ? ['osascript', ['-e', `display notification ${JSON.stringify(msg)} with title "Claude Sessions didn't start"`]] : null;
  if (p) try { spawn(p[0], p[1], { stdio: 'ignore', detached: true }).on('error', () => {}).unref(); } catch {}
}

// Who answers on the port: 'ours' (this folder's server: it knows our key), 'none' (nobody), or 'other'
async function who(key, ms = 700) {
  try {
    const r = await fetch(`http://127.0.0.1:${PORT}/api/ping`, { headers: { 'X-Key': key }, signal: AbortSignal.timeout(ms) });
    return r.ok && key ? 'ours' : 'other';
  } catch (e) { return e?.cause?.code === 'ECONNREFUSED' ? 'none' : 'other'; }
}

// The process listening on the port. Older versions wrote no pid file, so then ask the system.
function listenerPid() {
  try { const n = Number(fs.readFileSync(PID_FILE, 'utf8')); if (n > 0) return n; } catch {}
  let out, m;
  if (process.platform === 'win32') {
    out = run('netstat', ['-ano', '-p', 'tcp']);
    m = out.split(/\r?\n/).map(l => l.trim().split(/\s+/)).find(c => c[1] === `127.0.0.1:${PORT}` && c[3] === 'LISTENING');
    return m ? Number(m[4]) : 0;
  }
  out = run('lsof', ['-nP', `-iTCP:${PORT}`, '-sTCP:LISTEN', '-t']);
  if (out.trim()) return Number(out.trim().split('\n')[0]);
  m = /pid=(\d+)/.exec(run('ss', ['-Hltnp', `sport = :${PORT}`]));
  return m ? Number(m[1]) : 0;
}

// Open the page: a new window where the browser supports it (Linux: Firefox and Chromium-based), otherwise a tab
function openBrowser(url) {
  const go = (cmd, args) => new Promise(ok => { const c = spawn(cmd, args, { stdio: 'ignore', detached: true, windowsHide: true }); c.on('error', () => ok(false)); c.on('spawn', () => { c.unref(); ok(true); }); });
  if (process.platform === 'win32') return go('cmd', ['/c', 'start', '', url]);
  if (process.platform === 'darwin') return go('open', [url]);
  const browser = run('xdg-settings', ['get', 'default-web-browser']).trim();
  if (/firefox|librewolf|waterfox|floorp|zen|chrom|brave|vivaldi|edge|opera/.test(browser)) {
    const home = process.env.HOME || '', dirs = [...(process.env.XDG_DATA_HOME || `${home}/.local/share`).split(':'),
      ...(process.env.XDG_DATA_DIRS || '/usr/local/share:/usr/share').split(':'), `${home}/.local/share/flatpak/exports/share`, '/var/lib/flatpak/exports/share', '/var/lib/snapd/desktop'];
    for (const d of dirs) {
      let entry; try { entry = fs.readFileSync(`${d}/applications/${browser}`, 'utf8'); } catch { continue; }
      // The browser's own command from its menu entry, without the placeholders (%u, @@u, @@)
      const exec = /^Exec=(.*)$/m.exec(entry)?.[1]; if (!exec) break;
      const parts = (exec.match(/"[^"]*"|\S+/g) || []).map(a => a.replace(/^"|"$/g, '')).filter(a => !/^%[a-zA-Z]$|^@@[a-z]*$/.test(a));
      if (parts.length) return go(parts[0], [...parts.slice(1), '--new-window', url]).then(ok => ok || go('xdg-open', [url]));
    }
  }
  return go('xdg-open', [url]);
}

async function main() {
  // 1. Stop this folder's server if it's still running from before; leave anything else on the port alone
  const before = await who(readKey(), 3000); // an old server busy loading a big session may take a moment
  if (before === 'other') throw new Fail(`port ${PORT} is used by another program. Start on another port, e.g.: CLAUDE_SESSIONS_PORT=4568 node start.cjs`);
  if (before === 'ours') {
    const pid = listenerPid();
    if (!pid) throw new Fail(`an older Claude Sessions server is still running on port ${PORT} and couldn't be stopped. Stop it, or start on another port.`);
    try { process.kill(pid); } catch {}
    for (let i = 0; i < 30 && await who(readKey()) !== 'none'; i++) await sleep(100);
  }
  // 2. Start the current one, fully detached, so it keeps running after this terminal (or launcher) closes
  const log = fs.openSync('server.log', 'w');
  spawn(process.execPath, ['server.cjs'], { detached: true, stdio: ['ignore', log, log], windowsHide: true, env: process.env }).unref();
  // 3. Wait until it answers (up to 5 seconds), and make sure the answer comes from it: only it knows the key
  let key = '';
  for (let i = 0; i < 25; i++) { key = readKey(); if (key && await who(key) === 'ours') break; key = ''; await sleep(200); }
  if (!key) {
    let tail = ''; try { tail = fs.readFileSync('server.log', 'utf8').trim().split('\n').slice(-3).join(' '); } catch {}
    throw new Fail(`${tail || 'it gave no answer'} (see server.log in ${process.cwd()})`);
  }
  let v = ''; try { v = ' ' + require('./server/claude-version.cjs').APP_VERSION; } catch {}
  console.log(`Claude Sessions${v} on http://localhost:${PORT}`);
  // 4. Open it, handing the page its key in the address (#key=…, a part browsers never send anywhere)
  if (process.env.CLAUDE_SESSIONS_NO_BROWSER !== '1') await openBrowser(`http://localhost:${PORT}/#key=${key}`);
}

main().catch(e => {
  const msg = e instanceof Fail ? e.message : String(e?.message || e);
  console.error(`Claude Sessions didn't start: ${msg}`); notify(msg);
  process.exitCode = 1;
});

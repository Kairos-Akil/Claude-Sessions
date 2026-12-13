// Where Claude Code keeps its files, and small path helpers shared by the server modules
const fs = require('fs'), path = require('path'), os = require('os');

const HOME = os.homedir(), CLAUDE = path.join(HOME, '.claude'), PROJ = path.join(CLAUDE, 'projects');
const ID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i; // a session id

const expand = p => path.resolve(String(p).replace(/^~(?=$|\/)/, HOME));
const tilde = p => p.startsWith(HOME) ? '~' + p.slice(HOME.length) : p;
const isDir = p => { try { return fs.statSync(p).isDirectory(); } catch { return false; } };

module.exports = { HOME, CLAUDE, PROJ, ID_RE, expand, tilde, isDir };

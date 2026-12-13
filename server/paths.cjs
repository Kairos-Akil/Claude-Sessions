// Where Claude Code keeps its files, and small path helpers shared by the server modules
const fs = require('fs'), path = require('path'), os = require('os');

// Claude Code keeps everything in ~/.claude, unless CLAUDE_CONFIG_DIR points somewhere else
const HOME = os.homedir(), CLAUDE = path.resolve(process.env.CLAUDE_CONFIG_DIR || path.join(HOME, '.claude')), PROJ = path.join(CLAUDE, 'projects');
// ~/.claude.json (account, MCP servers, trusted folders) moves into that folder too when CLAUDE_CONFIG_DIR is set
const CLAUDE_JSON = process.env.CLAUDE_CONFIG_DIR ? path.join(CLAUDE, '.claude.json') : path.join(HOME, '.claude.json');
const ID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i; // a session id

const expand = p => path.resolve(String(p).replace(/^~(?=$|[\\/])/, HOME)); // ~/… and ~\… (Windows)
const tilde = p => p.startsWith(HOME) ? '~' + p.slice(HOME.length) : p;
const isDir = p => { try { return fs.statSync(p).isDirectory(); } catch { return false; } };

module.exports = { HOME, CLAUDE, CLAUDE_JSON, PROJ, ID_RE, expand, tilde, isDir };

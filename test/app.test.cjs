// Tests for the parts where a mistake would hurt most: which files may be read, the key, reading transcripts, the
// Usage numbers, and that text from transcripts stays text. Run: node --test test/
// Everything runs against a made-up home folder in the system's temp folder; your real ~/.claude is never touched.
'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const fs = require('fs'), os = require('os'), path = require('path'), { spawn } = require('child_process');

const ROOT = path.join(__dirname, '..');
const HOME = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'cs-home-')));
const OUTSIDE = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'cs-outside-'))); // not in the home folder, no sessions
const FAR = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'cs-far-')));       // a project outside the home folder
process.env.HOME = HOME; process.env.USERPROFILE = HOME; process.env.CLAUDE_CONFIG_DIR = path.join(HOME, '.claude');
const C = path.join(HOME, '.claude'), P = path.join(C, 'projects');
const w = (f, s) => { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, s); return f; };
const enc = p => p.replace(/[^a-zA-Z0-9]/g, '-');
test.after(() => { for (const d of [HOME, OUTSIDE, FAR]) fs.rmSync(d, { recursive: true, force: true }); });

// A small transcript: one prompt, one reply stored as two lines (same message id), one Write that created a file
const PROJECT = path.join(HOME, 'code', 'app'), SID = '11111111-2222-4333-8444-555555555555';
const ts = s => new Date(Date.UTC(2026, 11, 1, 10, 0, s)).toISOString();
const usage = { input_tokens: 10, output_tokens: 100, cache_read_input_tokens: 1000, cache_creation_input_tokens: 0 };
const LINES = [
  { type: 'user', uuid: 'u1', timestamp: ts(0), cwd: PROJECT, sessionId: SID, version: '2.9.0', message: { role: 'user', content: 'Make a file <b>please</b>' } },
  { type: 'assistant', uuid: 'a1', timestamp: ts(2), cwd: PROJECT, message: { id: 'msg1', model: 'claude-opus-5-5', content: [{ type: 'thinking', thinking: 'ok' }], usage } },
  { type: 'assistant', uuid: 'a2', timestamp: ts(3), cwd: PROJECT, message: { id: 'msg1', model: 'claude-opus-5-5', stop_reason: 'tool_use', content: [{ type: 'tool_use', id: 't1', name: 'Write', input: { file_path: PROJECT + '/a.txt', content: 'a\nb\n' } }], usage } },
  { type: 'user', uuid: 'u2', timestamp: ts(4), cwd: PROJECT, message: { role: 'user', content: [{ type: 'tool_result', tool_use_id: 't1', content: 'ok' }] }, toolUseResult: { type: 'create', filePath: PROJECT + '/a.txt', content: 'a\nb\n', structuredPatch: [] } },
];
const SFILE = w(path.join(P, enc(PROJECT), SID + '.jsonl'), LINES.map(l => JSON.stringify(l)).join('\n') + '\n{ this line is broken\n');
fs.mkdirSync(PROJECT, { recursive: true });
// A second session, in a project outside the home folder (e.g. on another drive): only a message, no reply
w(path.join(P, enc(FAR), '22222222-3333-4444-8555-666666666666.jsonl'), JSON.stringify({ type: 'user', uuid: 'f1', timestamp: ts(30), cwd: FAR, message: { role: 'user', content: 'hi' } }) + '\n');

const setup = require(path.join(ROOT, 'server/setup.cjs'));
const sessions = require(path.join(ROOT, 'server/sessions.cjs'));
const { costOf } = require(path.join(ROOT, 'server/prices.cjs'));

test('Claude setup may open Claude Code\'s own files', () => {
  for (const f of [w(path.join(C, 'settings.json'), '{}'), w(path.join(PROJECT, 'CLAUDE.md'), '# hi'),
    w(path.join(P, enc(PROJECT), 'memory', 'units.md'), 'note'), w(path.join(C, 'skills', 'x', 'SKILL.md'), 'skill'),
    w(path.join(FAR, 'CLAUDE.md'), '# far'), w(path.join(FAR, '.claude', 'settings.json'), '{}'), w(path.join(HOME, 'CLAUDE.md'), '# above')])
    assert.equal(setup.readable(f), true, f); // the last three: a project outside the home folder, and a folder above a project
});

test('Claude setup refuses every other file', () => {
  const outside = w(path.join(OUTSIDE, 'CLAUDE.md'), 'only named like one');
  assert.equal(setup.readable('/etc/passwd'), false);
  assert.equal(setup.readable(outside), false, 'a CLAUDE.md in a folder Claude Code was never used in');
  assert.equal(setup.readable(w(path.join(HOME, 'other', 'CLAUDE.md'), 'x')), false, 'one next to a project, not above it');
  assert.equal(setup.readable(w(path.join(C, '.credentials.json'), '{}')), false);
  assert.equal(setup.readable(w(path.join(PROJECT, '.env'), 'SECRET=1')), false);
  assert.equal(setup.readable(path.join(C, '..', 'x', '..', '.ssh', 'CLAUDE.md.txt')), false);
});

test('a link can\'t be used to open other files', { skip: process.platform === 'win32' && 'symlinks need extra rights on Windows' }, () => {
  const disguised = path.join(PROJECT, '.claude', 'CLAUDE.md'); fs.mkdirSync(path.dirname(disguised), { recursive: true });
  fs.symlinkSync(w(path.join(HOME, 'secret.txt'), 'secret'), disguised);
  assert.equal(setup.readable(disguised), false, 'a project\'s CLAUDE.md that is a link to another file');
  const mem = path.join(P, enc(PROJECT), 'memory', 'linked.md');
  fs.symlinkSync(w(path.join(OUTSIDE, 'diary.md'), 'private'), mem);
  assert.equal(setup.readable(mem), false, 'memory note linked to a file outside the home folder');
  const vault = path.join(P, enc(PROJECT), 'memory', 'vault.md');
  fs.symlinkSync(w(path.join(HOME, 'notes', 'vault.md'), 'notes'), vault);
  assert.equal(setup.readable(vault), true, 'memory note linked into a notes folder at home still works');
});

test('a session is read despite a broken line, and its reply counts once', () => {
  const s = sessions.find(SID);
  assert.equal(s.prompts, 1);
  assert.equal(s.title, 'Make a file <b>please</b>');
  const u = sessions.usageTotals(), d = Object.values(u.days)[0];
  assert.equal(d.replies, 1, 'one reply stored as two lines');
  assert.equal(d.m['claude-opus-5-5'][4], 100, 'its output tokens once, not twice');
  assert.equal(d.add, 2, '"a\\nb\\n" is two lines');
});

test('a growing session is read on from where it was left, with the same result as reading it whole', () => {
  const before = sessions.find(SID).prompts, more = { ...LINES[0], uuid: 'u3', timestamp: ts(20), message: { role: 'user', content: 'Thanks!' } };
  const line = JSON.stringify(more) + '\n';
  fs.appendFileSync(SFILE, line.slice(0, 30)); fs.utimesSync(SFILE, new Date(), new Date(Date.now() + 1000));
  assert.equal(sessions.find(SID).prompts, before, 'half a line waits');
  fs.appendFileSync(SFILE, line.slice(30)); fs.utimesSync(SFILE, new Date(), new Date(Date.now() + 2000));
  assert.equal(sessions.find(SID).prompts, before + 1);
  assert.equal(sessions.find(SID).lastPrompt, 'Thanks!');
});

test('API value matches what Claude Code itself calculated', () => {
  const v = costOf('claude-opus-5-5', { output_tokens: 742238, cache_read_input_tokens: 335530221, cache_creation_input_tokens: 4010343, cache_creation: { ephemeral_1h_input_tokens: 3803287 } });
  assert.ok(Math.abs(v - 113.41) < 0.01, String(v));
  assert.equal(costOf('some-unknown-model', usage), 0);
});

test('page and server name the same Claude Code version', () => {
  const page = /const CLAUDE_CODE='([\d.]+)'/.exec(fs.readFileSync(path.join(ROOT, 'public/js/core.js'), 'utf8'))?.[1];
  assert.equal(page, require(path.join(ROOT, 'server/claude-version.cjs')).BUILT_FOR, 'CLAUDE_CODE in core.js and BUILT_FOR in claude-version.cjs');
});

test('text from transcripts stays text on the page', () => {
  const core = fs.readFileSync(path.join(ROOT, 'public/js/core.js'), 'utf8');
  const line = core.split('\n').find(l => /^const esc=/.test(l));
  const esc = new Function(line + ';return esc')();
  assert.equal(esc('<img src=x onerror=alert(1)>"\''), '&lt;img src=x onerror=alert(1)&gt;&quot;&#39;');
});

// The server itself: a copy of the app on a free port, with this test's home folder
test('the server only answers with the right key and host', async t => {
  const app = fs.mkdtempSync(path.join(os.tmpdir(), 'cs-app-'));
  t.after(() => fs.rmSync(app, { recursive: true, force: true }));
  for (const f of ['server.cjs', 'server', 'public']) fs.cpSync(path.join(ROOT, f), path.join(app, f), { recursive: true });
  const port = 41000 + Math.floor(Math.random() * 2000);
  const srv = spawn(process.execPath, ['server.cjs'], { cwd: app, env: { ...process.env, CLAUDE_SESSIONS_PORT: String(port), LOCALAPPDATA: '' }, stdio: ['ignore', 'pipe', 'pipe'] });
  t.after(() => srv.kill());
  await new Promise((ok, no) => { srv.stdout.on('data', ok); srv.on('exit', c => no(new Error('server stopped: ' + c))); setTimeout(() => no(new Error('no start')), 5000); });
  const key = fs.readFileSync(path.join(app, '.token'), 'utf8').trim();
  const get = (p, h = {}) => new Promise((ok, no) => require('http').get({ host: '127.0.0.1', port, path: p, headers: { Host: `localhost:${port}`, ...h } }, r => { let b = ''; r.on('data', c => b += c); r.on('end', () => ok({ status: r.statusCode, body: b })); }).on('error', no));
  assert.equal((await get('/api/sessions')).status, 401, 'no key');
  assert.equal((await get('/api/sessions', { 'X-Key': 'x'.repeat(48) })).status, 401, 'wrong key');
  assert.equal((await get('/api/sessions', { 'X-Key': 'ä'.repeat(47) + 'x' })).status, 401, 'a key with umlauts');
  assert.equal((await get('/api/sessions', { 'X-Key': key, Host: 'evil.example' })).status, 403, 'another host name (DNS rebinding)');
  const ok = await get('/api/sessions', { 'X-Key': key });
  assert.equal(ok.status, 200); assert.ok(JSON.parse(ok.body).some(s => s.id === SID));
  const ping = JSON.parse((await get('/api/ping', { 'X-Key': key })).body);
  assert.equal(ping.using, '2.9.0', 'the Claude Code version from the most recent session');
  assert.match(ping.app, /^\d+\.\d+\.\d+$/, 'the app\'s own version, MAJOR.MINOR.PATCH');
  assert.equal(ping.builtFor, require(path.join(ROOT, 'server/claude-version.cjs')).BUILT_FOR);
  assert.equal((await get('/api/file?path=' + encodeURIComponent('/etc/passwd'), { 'X-Key': key })).status, 403);
  assert.equal((await get('/api/session?id=..%2F..%2Fetc%2Fpasswd', { 'X-Key': key })).status, 404);
  assert.equal((await get('/js/..%2F..%2Fserver.cjs')).status, 404, 'no files outside public/');
});

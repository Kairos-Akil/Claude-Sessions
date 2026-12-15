// Everything the Usage page shows. Each transcript is tallied per day while it's read anyway (sessions.cjs calls
// tallyLine for every line, and the result is cached with the file), then all sessions are added up here.
// History from before the oldest transcript comes from Claude Code's own /stats cache (stats-cache.json): Claude Code
// deletes old transcripts after a while but keeps those totals.
const fs = require('fs'), path = require('path');
const { CLAUDE } = require('./paths.cjs');
const { costOf, costParts, PRICES_AS_OF } = require('./prices.cjs');

const dayKey = t => { const d = new Date(t); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
// Per model and day: [new input, cache write 5 min, cache write 1 hour, cache read, output, of it thinking, web searches
// and fetches, replies, dollars at API prices, and those dollars split: for new input, cache writes, cache reads, output]
const M_LEN = 13;

function newTally() { return { days: Object.create(null), seen: new Set(), runs: new Map(), last: '' }; }
function dayOf(T, ts) {
  return T.days[dayKey(ts)] ??= { prompts: 0, replies: 0, entries: 0, h: Array(24).fill(0), m: Object.create(null), tools: Object.create(null), fail: 0, work: 0, add: 0, del: 0, files: new Set(), compact: 0 };
}
const lineCount = s => typeof s === 'string' && s ? s.replace(/\n$/, '').split('\n').length : 0; // "a\nb\n" is 2 lines
function countHunks(d, hunks) {
  for (const h of Array.isArray(hunks) ? hunks : []) for (const l of h?.lines || []) { if (l?.[0] === '+') d.add++; else if (l?.[0] === '-') d.del++; }
}

// One transcript line. prompt: it's a message you typed (sessions.cjs decides).
function tallyLine(T, j, prompt) {
  if (j.timestamp) T.last = j.timestamp;
  if (j.type === 'cost-state' && j.startTime) { T.runs.set(j.startTime, { at: T.last, models: j.modelUsage || {} }); return; } // a running total per Claude Code run
  const ts = Date.parse(j.timestamp); if (!ts) return;
  if (j.type === 'system' && j.subtype === 'turn_duration') { dayOf(T, ts).work += Number(j.durationMs) || 0; return; }
  if (j.type !== 'user' && j.type !== 'assistant') return;
  const d = dayOf(T, ts), c = j.message?.content;
  d.entries++;
  if (prompt) { d.prompts++; d.h[new Date(ts).getHours()]++; }
  if (j.type === 'assistant') {
    const m = j.message || {}, u = m.usage, model = m.model;
    // One reply can be stored as several lines sharing a message id and the same usage, so each id counts once
    // Claude Code's /stats counts every line, so a reply stored as several lines counts several times there: the
    // repeats are kept apart (dup: [input, cache write, cache read, output]) to correct /stats' numbers below
    if (u && model && model !== '<synthetic>' && m.id && T.seen.has(m.id)) {
      const x = (d.dup ??= Object.create(null))[model] ??= [0, 0, 0, 0];
      x[0] += u.input_tokens || 0; x[1] += u.cache_creation_input_tokens || 0; x[2] += u.cache_read_input_tokens || 0; x[3] += u.output_tokens || 0;
    }
    else if (u && model && model !== '<synthetic>' && m.id) {
      T.seen.add(m.id); d.replies++;
      const r = d.m[model] ??= Array(M_LEN).fill(0), cw = u.cache_creation_input_tokens || 0, cw1 = Math.min(cw, u.cache_creation?.ephemeral_1h_input_tokens || 0);
      r[0] += u.input_tokens || 0; r[1] += cw - cw1; r[2] += cw1; r[3] += u.cache_read_input_tokens || 0; r[4] += u.output_tokens || 0;
      r[5] += u.output_tokens_details?.thinking_tokens || 0; r[6] += (u.server_tool_use?.web_search_requests || 0) + (u.server_tool_use?.web_fetch_requests || 0);
      const c = costParts(model, u); r[7]++; r[8] += c[0] + c[1] + c[2] + c[3] + c[4]; r[9] += c[0]; r[10] += c[1]; r[11] += c[2]; r[12] += c[3];
    }
    if (Array.isArray(c)) for (const b of c) if (b?.type === 'tool_use' && typeof b.name === 'string') d.tools[b.name] = (d.tools[b.name] || 0) + 1;
    return;
  }
  if (j.isCompactSummary) d.compact++;
  if (Array.isArray(c)) for (const b of c) if (b?.type === 'tool_result' && b.is_error) d.fail++;
  // Lines and files changed, as Claude Code recorded them (Edit and Write results, and commands' recorded diffs)
  const r = j.toolUseResult; if (!r || typeof r !== 'object') return;
  if (typeof r.filePath === 'string' && (Array.isArray(r.structuredPatch) || r.type === 'create')) {
    d.files.add(r.filePath);
    if (r.type === 'create' && !r.structuredPatch?.length) d.add += lineCount(r.content); else countHunks(d, r.structuredPatch);
  }
  for (const f of r.bashEditDiff?.files || []) if (typeof f?.filePath === 'string') { d.files.add(f.filePath); countHunks(d, f.hunks); }
  for (const p of r.bashEditDiff?.changedFiles || []) if (typeof p === 'string') d.files.add(p);
}

// Adds one session's tallies (its own and its subagents') into the totals
function addDay(to, d, sub) {
  to.prompts += d.prompts; to.replies += d.replies; to.entries += d.entries; to.fail += d.fail; to.work += d.work; to.add += d.add; to.del += d.del; to.compact += d.compact;
  for (const f of d.files) to.files.add(f); // the same file changed in two sessions that day counts once
  d.h.forEach((n, i) => to.h[i] += n);
  for (const [k, n] of Object.entries(d.tools)) to.tools[k] = (to.tools[k] || 0) + n;
  for (const [k, r] of Object.entries(d.m)) { const t = to.m[k] ??= Array(M_LEN).fill(0); r.forEach((x, i) => t[i] += x); if (sub) { to.sub[0] += r[0] + r[1] + r[2] + r[3] + r[4]; to.sub[1] += r[8]; } }
}
const emptyDay = () => ({ prompts: 0, replies: 0, entries: 0, h: Array(24).fill(0), m: Object.create(null), tools: Object.create(null), fail: 0, work: 0, add: 0, del: 0, files: new Set(), compact: 0, sessions: 0, sub: [0, 0], bg: 0 });
const tokens = r => r[0] + r[1] + r[2] + r[3] + r[4];

// list: the sessions (copies left behind by resuming are skipped: everything in them is in their newer session)
// main(s) and subs(s): the session's own tally and its subagents' tallies
function usageTotals(list, main, subs) {
  const days = Object.create(null), projects = Object.create(null), sessions = [], bgModels = Object.create(null);
  let firstDay = '';
  const all = []; // every tally on disk, copies included: what /stats has counted too (for the history below)
  // A copy left behind by resuming can hold subagents the newer session doesn't (they stay in the old session's
  // folder): they count for the newer one
  const inherited = new Map();
  for (const s of list) if (s.copyOf) inherited.set(s.copyOf, [...(inherited.get(s.copyOf) || []), ...subs(s)]);
  for (const s of list) {
    const T = main(s); if (!T) continue;
    all.push(T, ...subs(s));
    if (s.copyOf) continue;
    const yours = !s.auto; // automatic sessions count for tokens, but their prompts were written by a program, not by you
    const sum = { id: s.id, title: s.title, cwd: s.cwd || s.project, days: Object.create(null) }, seenModels = new Set();
    const p = projects[s.cwd || s.project] ??= { path: s.cwd || s.project, days: Object.create(null) };
    for (const [T2, sub] of [[T, false], ...[...subs(s), ...(inherited.get(s.id) || [])].map(t => [t, true])]) {
      for (const [day, d] of Object.entries(T2.days)) {
        if (!firstDay || day < firstDay) firstDay = day;
        const to = days[day] ??= emptyDay();
        const dd = yours || sub ? d : { ...d, prompts: 0, h: Array(24).fill(0) };
        addDay(to, dd, sub);
        let val = 0, tok = 0, out = 0;
        for (const [m, r] of Object.entries(d.m)) { seenModels.add(m); val += r[8]; tok += tokens(r); out += r[4]; }
        const x = sum.days[day] ??= [0, 0, 0, 0]; x[0] += val; x[1] += tok; x[2] += d.work; x[3] += dd.prompts;
        const y = p.days[day] ??= [0, 0, 0, 0, 0]; y[0] += dd.prompts; y[1] += tok; y[2] += out; y[3] += val; y[4] += d.work;
      }
    }
    // A session counts on each day it was active
    for (const day of Object.keys(sum.days)) days[day].sessions++;
    // Background requests: models Claude Code paid for (in its running totals) that never answered in the transcript,
    // such as a small model writing session titles
    for (const run of T.runs.values()) for (const [m, u] of Object.entries(run.models)) {
      if (seenModels.has(m) || !run.at) continue;
      const day = dayKey(Date.parse(run.at)), b = bgModels[m] ??= [0, 0];
      b[0] += u.outputTokens || 0; b[1] += u.costUSD || 0; (days[day] ??= emptyDay()).bg += u.costUSD || 0;
    }
    sessions.push(sum);
  }
  for (const d of Object.values(days)) d.files = [...d.files]; // the page counts each file once over the whole period
  return { days, projects: Object.values(projects), sessions, bgModels, firstDay, history: history(firstDay, all), pricesAsOf: PRICES_AS_OF };
}
// The history is extra: if stats-cache.json is damaged or has an unexpected shape, the page goes without it
function history(firstDay, tallies) {
  try { return historyOf(firstDay, tallies); }
  catch (e) { console.error('Usage: could not use stats-cache.json:', e.message); return null; }
}

// Claude Code's /stats cache: what it still knows about sessions whose transcripts are gone (Claude Code deletes old
// ones). It keeps per day your activity, sessions and tool calls, and tokens per model as one number; and per model
// all-time tokens by type. The per-day token numbers are incomplete for older days (some days and models are missing),
// the all-time ones are complete. So the deleted sessions' tokens and value per model = all time minus what the
// transcripts on disk hold (up to the day /stats was last brought up to date), priced like Claude Code prices it; then
// spread over the days in proportion to what /stats counted beyond the transcripts that day (or, for a model without
// any, to the activity on days before the oldest transcript). Activity, sessions and tool calls are only taken for the
// days before the oldest transcript (later days: the transcripts say more).
// An estimate: which day a model's use falls on is approximate, the totals are not.
function historyOf(firstDay, tallies) {
  let s; try { s = JSON.parse(fs.readFileSync(path.join(CLAUDE, 'stats-cache.json'), 'utf8')); } catch { return null; }
  if (!s || typeof s !== 'object') return null;
  const asOf = s.lastComputedDate || '', before = d => typeof d === 'string' && (!firstDay || d < firstDay);
  // What the transcripts on disk hold per model, up to asOf, counted once per reply ([input, cache write 5m, write 1h,
  // read, output]) and counted the way /stats counts (once per line: [input, cache write, read, output]); and per day
  const seen = Object.create(null), asStats = Object.create(null), seenDay = Object.create(null);
  for (const T of tallies) for (const [day, d] of Object.entries(T.days)) if (!asOf || day <= asOf)
    for (const [m, r] of Object.entries(d.m)) {
      const x = seen[m] ??= [0, 0, 0, 0, 0]; for (let i = 0; i < 5; i++) x[i] += r[i];
      const dup = d.dup?.[m] || [0, 0, 0, 0], st = asStats[m] ??= [0, 0, 0, 0], raw = [r[0] + dup[0], r[1] + r[2] + dup[1], r[3] + dup[2], r[4] + dup[3]];
      raw.forEach((v, i) => st[i] += v);
      const y = seenDay[day] ??= Object.create(null); y[m] = (y[m] || 0) + raw[0] + raw[1] + raw[2] + raw[3];
    }
  // How much /stats overcounts, per token type: per model where the transcripts show it, else over all models
  const over = (m, i) => { const once = seen[m] ? [seen[m][0], seen[m][1] + seen[m][2], seen[m][3], seen[m][4]][i] : 0; return once > 0 ? asStats[m][i] / once : overAll[i]; };
  const overAll = [0, 1, 2, 3].map(i => { let a = 0, b = 0; for (const m in seen) { a += asStats[m][i]; b += [seen[m][0], seen[m][1] + seen[m][2], seen[m][3], seen[m][4]][i]; } return b > 0 ? a / b : 1; });
  const days = Object.create(null), rest = Object.create(null);
  for (const a of s.dailyActivity || []) if (before(a.date)) days[a.date] = { act: a.messageCount || 0, sessions: a.sessionCount || 0, tools: a.toolCallCount || 0, m: {}, tok: 0, val: 0 };
  for (const [m, u] of Object.entries(s.modelUsage || {})) {
    const x = seen[m] || [0, 0, 0, 0, 0], cwSeen = x[1] + x[2], st = asStats[m] || [0, 0, 0, 0];
    // /stats' total minus what /stats counted of the transcripts on disk, then its overcounting taken out
    const left = (total, i) => Math.max(0, (total || 0) - st[i]) / (over(m, i) || 1);
    const r = { inp: left(u.inputTokens, 0), cw: left(u.cacheCreationInputTokens, 1), cr: left(u.cacheReadInputTokens, 2), out: left(u.outputTokens, 3) };
    const tok = r.inp + r.out + r.cr + r.cw; if (!tok) continue;
    // 1-hour cache writes cost more; /stats doesn't split them, so use the share the transcripts show for this model
    const val = costOf(m, { input_tokens: r.inp, output_tokens: r.out, cache_read_input_tokens: r.cr, cache_creation_input_tokens: r.cw,
      cache_creation: { ephemeral_1h_input_tokens: cwSeen ? r.cw * x[2] / cwSeen : 0 } });
    rest[m] = { tok, val, ...r };
  }
  // Spread each model's remainder over the days it happened on: what /stats counted that day beyond what's on disk
  // (sessions deleted since, also on days that still have other sessions)
  const weights = Object.create(null);
  for (const t of s.dailyModelTokens || []) for (const [m, n] of Object.entries(t.tokensByModel || {})) {
    const extra = n - (seenDay[t.date]?.[m] || 0); if (extra > 0) (weights[m] ??= {})[t.date] = extra;
  }
  for (const [m, r] of Object.entries(rest)) {
    let w = weights[m];
    if (!w) { w = {}; for (const [k, d] of Object.entries(days)) if (d.act) w[k] = d.act; }
    const sum = Object.values(w).reduce((a, b) => a + b, 0); if (!sum) continue;
    for (const [k, n] of Object.entries(w)) {
      const d = days[k] ??= { act: 0, sessions: 0, tools: 0, m: {}, tok: 0, val: 0 }, f = n / sum;
      d.m[m] = [r.tok * f, r.val * f]; d.tok += r.tok * f; d.val += r.val * f;
    }
  }
  return { asOf, first: s.firstSessionDate || '', totalSessions: s.totalSessions || 0, longest: s.longestSession || null, models: rest, days };
}

module.exports = { dayKey, newTally, tallyLine, usageTotals };

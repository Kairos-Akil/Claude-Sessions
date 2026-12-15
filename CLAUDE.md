# Claude Sessions: notes for Claude

A local, read-only web page for browsing Claude Code sessions. Node, no dependencies, no build step.
`./startServer.sh` (or `node start.cjs`) starts it on http://localhost:4567. Tests: `node --test`.

## Where things are
- `server.cjs`: starts the server, checks the key and host, routes `/api/*`. `server/`:
  `sessions.cjs` (session list, transcripts, live status), `usage.cjs` + `prices.cjs` (Usage page, API value),
  `touched.cjs` (file scan for the Files changed guess), `setup.cjs` (Claude setup files),
  `paths.cjs`, `claude-version.cjs` (app version and the Claude Code version it was made for).
  `start.cjs` (with `startServer.sh` / `.cmd`) stops this folder's old server, starts the new one, opens the page.
- `public/js/*.js`: classic scripts that share **one global scope**, loaded in the order of `public/index.html`.
  One file per feature (usage, changes, highlight, transcript, details, …). `public/css/`: one file per area.
- `test/app.test.cjs`: file access, the key, reading transcripts, Usage numbers. `docs/screenshots/`: README pictures.

## Rules
- **Read-only.** The server never writes, deletes or runs anything (only its own `.token`, `.pid-<port>`, `server.log`).
  It reads `~/.claude` (or `CLAUDE_CONFIG_DIR`), project `CLAUDE.md`/`.claude/` files of folders Claude Code was used in
  (`readable()` in `setup.cjs`), and lists names and change times (never contents) in a session's folder (`touched.cjs`).
  If that changes, update the promises in README.md and the comment at the top of server.cjs.
- **Everything from transcripts or files goes through `esc()`** before it reaches `innerHTML` (also in `data-tip`).
- **No duplicate top-level names** across the scripts (a second `const` breaks the page). Check:
  concatenate the scripts in load order and run `node --check` on the result. CSS class names clash too
  (`.tl` is the timeline, `.sw` a folder swatch).
- No dependencies, no inline scripts (CSP is `script-src 'self'`).
- An API change: raise `UI_VERSION` in both `server.cjs` and `public/js/core.js` (the page then asks for a restart).
- `APP_VERSION` in `server/claude-version.cjs` is the app's version (fix 1.0.1, feature 1.1.0, change in use 2.0.0).
  When it changes, also change the **Versions** section of README.md.
- Text in the UI and in comments: plain, simple English that says why. Estimates are labelled as estimates; never
  show more precision than the data has.

## Testing
- `node --test` runs in a made-up home folder. Make a test fail once without the fix before trusting it.
- Browser checks: Playwright against a **copy** of the app on another port (`CLAUDE_SESSIONS_PORT=4599`).
  **Never stop or restart the user's own server on 4567.** Look at screenshots, not only the DOM.
- Screenshots for the README: demo data only (a fake home in a `bwrap` sandbox), never real session titles.

## After a Claude Code update
1. Prices: `server/prices.cjs`, copied from Claude Code's built-in model catalog (search its program file for
   `schema_version:1,pricing_tiers:`). They should match the `cost-state` totals in transcripts to the cent.
2. Settings list: `S_DOCS` in `public/js/setup.js`.
3. Turn words: `SPIN_WORDS` / `DONE_WORDS` in `public/js/transcript.js` (the finish word is
   `DONE_WORDS[hash(turn_duration uuid) % 8]`, with Java's string hash).
4. Transcript fields the app relies on: `toolUseResult.bashEditDiff` / `structuredPatch`, `permission-mode` and
   `turn_duration` lines, `~/.claude/sessions/<pid>.json` (live status), `~/.claude/stats-cache.json` (history).
5. Raise `BUILT_FOR` in `server/claude-version.cjs` and `CLAUDE_CODE` in `public/js/core.js` (a test checks they match),
   and the **Versions** section of README.md, then run `node --test`.

## Things that weren't obvious
- `stats-cache.json` (`/stats`) counts a reply once for every line it's stored in (about 2.4× too many tokens), and
  its per-day tokens are incomplete; `usage.cjs` corrects for both and labels the result as estimated.
- Resuming can leave the old session file behind as a copy (`copyOf`); its subagents stay in the old id's folder.
- Claude Code records what a Bash command changed (`bashEditDiff`) only in git projects, and outside auto and bypass
  mode only with `bashEditDiffEnabled`. Without a record, Files changed falls back to a clearly marked guess.
- Session files only grow, so `summarize()` reads on from where it stopped; a file that got shorter is read again.
- Ad and tracker blockers block addresses like `/api/stat`; that once broke live updates.

## Working with the user
- The user commits and pushes; suggest a commit message, don't commit unless asked.
- Check before claiming something works, and say plainly what was tested and what wasn't (macOS and Windows
  haven't been tried on real machines yet).

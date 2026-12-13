# Claude Sessions

A local web page for looking through your [Claude Code](https://claude.com/claude-code) sessions: what Claude did, what it read and changed, how full its context was, and how Claude Code is set up on your machine.

It only **reads** files. It never sends messages, edits or deletes anything, and it never contacts the internet (fonts are served locally). To work with Claude, use the terminal; to continue a session there, use **Copy resume command**.

## Start

```bash
./startServer.sh
```

This stops a server that is still running from before, starts the current one in the background (it keeps running after you close the terminal; its output goes to `server.log`) and opens <http://localhost:4567> in a new browser window.

Needs Linux and Node.js 18 or newer. Nothing to install: no dependencies, no build step.

**Optional: app menu entry.** To get "Claude Sessions" in your app menu, run once:

```bash
./install-launcher.sh            # add the menu entry
./install-launcher.sh --remove   # take it out again
```

Clicking it does the same as `./startServer.sh`. The entry points to wherever this folder is; if you move the folder, run the script again.

A new window works with Firefox and Chromium-based browsers (Chrome, Chromium, Brave, Vivaldi, Edge, Opera). With any other default browser the page opens in a tab instead.

## What it shows

- **Sidebar:** every session, grouped in folders (like VS Code). A badge shows when Claude is waiting for you.
- **Conversation:** three views: *Answers only*, *Normal*, and *Full context* (also the system prompt, CLAUDE.md, reminders and Claude's thinking). Screenshots Claude looked at are shown as pictures. The address bar remembers which message you're on (`#<session>/m12`).
- **Session details:** a timeline, context size, files changed (each edit, or before → now), files read, commands, web, subagents with their own transcripts, images, and where everything is saved.
- **Usage:** your messages and Claude's tokens per day, hour, model and project.
- **Claude setup:** your settings explained in plain words, CLAUDE.md files, memory, skills, subagent definitions, custom commands, plans, and what's inside `~/.claude`.
- **Settings** (for this page only): theme, text size, reopening sessions where you left off, notifications, and whether to show automatic sessions (started by a program, such as a plugin's background review).

## Where the data comes from

Everything is read from Claude Code's own files:

| What | Where |
|---|---|
| Sessions | `~/.claude/projects/<folder>/<session id>.jsonl` |
| Subagent transcripts | `~/.claude/projects/<folder>/<session id>/subagents/` |
| Memory | `~/.claude/projects/<folder>/memory/` |
| Originals of edited files (before → now) | `~/.claude/file-history/<session id>/` |
| Settings | `~/.claude/settings.json`, `<project>/.claude/settings.json`, `<project>/.claude/settings.local.json` |
| Instructions | `~/.claude/CLAUDE.md`, `<project>/CLAUDE.md` |
| Skills, subagent definitions, commands, plans | `~/.claude/skills`, `agents`, `commands`, `plans` (and the project's `.claude/`) |

## Files

```
server.cjs              starts the server, checks every request, routes it
server/
  paths.cjs             where Claude Code keeps its files; small path helpers
  sessions.cjs          the session list, transcripts, subagents, usage numbers
  setup.cjs             Claude's own files for the Setup panel; before / after of edited files
public/                 everything the browser loads
  index.html            page structure only
  css/                  one file per area, loaded in this order:
                        base, layout (sidebar), overview, conversation, details, dialogs, usage, responsive
  js/                   one file per feature, see below
  fonts/                Instrument Sans (interface), Source Serif 4 (Claude's replies), JetBrains Mono (code)
startServer.sh          (re)starts the server and opens the page in a new window
install-launcher.sh     optional: adds or removes the app menu entry
launcher/               the menu entry's icon
```

The scripts in `public/js/` are plain scripts that share one scope, loaded in this order (see the end of `index.html`):

| File | What it does |
|---|---|
| `theme.js` | picks light or dark before the page is drawn (loaded in `<head>`) |
| `core.js` | API calls, small helpers (escaping, times, formatting), text size |
| `sidebar.js` | the folder tree, "needs you" detection, notifications |
| `overview.js` | the overview page and switching between views |
| `usage.js` | the Usage page and its charts |
| `markdown.js` | turns Claude's Markdown into HTML (escapes everything first) |
| `transcript.js` | draws a conversation: messages, tool calls, images, context |
| `session.js` | opening a session, the address bar, live updates while a session is active |
| `details.js` | the Session details panel and the timeline |
| `dialogs.js` | file changes and before → now, subagent transcripts, shortcuts |
| `settings.js` | the Settings dialog |
| `modes.js` | Answers only / Normal / Full context |
| `strip.js` | the "Your messages" strip and scrolling |
| `setup.js` | the Claude setup panel and the settings explanations |
| `main.js` | the one click / key listener for the whole page, and startup |

## Security

The server listens on `127.0.0.1` only. Only this page can use its API: every request needs a per-run token and the right host, and other websites are blocked. The page may only run its own script files (Content Security Policy), and everything from a transcript is HTML-escaped before it's shown. The Setup panel and before → now can only open Claude Code's own files and files a session itself recorded as edited.

## Changing it

- **No build step.** Edit a file, reload the page. If you changed anything in `server.cjs` or `server/`, run `./startServer.sh` again.
- **Script order matters.** Code that runs while the page loads may only use what earlier files define; anything inside functions or event handlers can use everything.
- **When you change the API,** raise `UI_VERSION` in `server.cjs` and `public/js/core.js` together. The page then warns when an old server is still running.
- **Keep it read-only.** The server only accepts `GET` requests.

## Troubleshooting

- **"This page was updated, but the server behind it is still the old version":** run `./startServer.sh` again.
- **"Port 4567 is already in use":** another copy is running. `./startServer.sh` stops it, or run `fuser -k 4567/tcp`.
- **"Claude Sessions didn't start":** the reason is in `server.log` in this folder.
- **Before → now says the original is gone:** Claude Code cleans up old file backups, so very old sessions may not have them anymore.

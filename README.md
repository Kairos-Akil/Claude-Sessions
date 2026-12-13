# Claude Sessions

A local web page for looking through your [Claude Code](https://claude.com/claude-code) sessions: what Claude did, what it read and changed, how full its context was, and how Claude Code is set up on your machine.

It only **reads** files. It never sends messages, edits or deletes anything, and it never contacts the internet (fonts are served locally). To work with Claude, use the terminal; to continue a session there, use **Copy resume command**.

## Start

```bash
./startServer.sh
```

This stops a server that is still running from before, starts the current one in the background (it keeps running after you close the terminal; its output goes to `server.log`) and opens <http://localhost:4567> in a new browser window.

Always open it this way (or with the app menu entry below): it hands the page the key that keeps other users of the computer out of your sessions. After that, reloading or a bookmark works too.

Needs Linux and Node.js 18 or newer. Nothing to install: no dependencies, no build step.

| Setting (environment variable) | What it does |
|---|---|
| `CLAUDE_SESSIONS_PORT` | Use another port than 4567, e.g. `CLAUDE_SESSIONS_PORT=4568 ./startServer.sh` |
| `CLAUDE_CONFIG_DIR` | Claude Code's own setting for keeping its files somewhere else than `~/.claude`; this page follows it |

**Optional: app menu entry.** To get "Claude Sessions" in your app menu, run once:

```bash
./install-launcher.sh            # add the menu entry
./install-launcher.sh --remove   # take it out again
```

Clicking it does the same as `./startServer.sh`. The entry points to wherever this folder is; if you move the folder, run the script again.

A new window works with Firefox and Chromium-based browsers (Chrome, Chromium, Brave, Vivaldi, Edge, Opera). With any other default browser the page opens in a tab instead.

## What it shows

- **Sidebar:** every session, grouped in folders (like VS Code). A badge shows when Claude is waiting for you.
- **Conversation:** three views. *Answers only* shows your messages and Claude's answers; *Normal* also shows its tool calls, thinking, subagents (with their reports) and Claude Code's own notes to Claude; *Full context* adds what Claude received that you never see (system prompt, CLAUDE.md files, skills list, hook output). Screenshots Claude looked at are shown as pictures. The address bar remembers which message you're on (`#<session>/m12`).
- **Session details:** a timeline, context size, files changed (each edit, or before → now), files read, commands, web, subagents with their own transcripts, images, and where everything is saved.
- **Usage:** your messages and Claude's tokens per day, hour, model and project.
- **Claude setup:** your settings explained in plain words, CLAUDE.md files, memory, skills, subagent definitions, custom commands, plans, and what's inside `~/.claude`.
- **About this app:** this README, behind the **i** next to the title (or press I).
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
                        and their license, OFL.txt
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
| `about.js` | About this app: this README, behind the i next to the title |
| `main.js` | the one click / key listener for the whole page, and startup |

## Security

The server listens on `127.0.0.1` only, and only you can read your sessions through it:

- **Other users of the computer:** every API request needs a key that is stored in `.token` in this folder, readable by you only. `startServer.sh` hands it to the page once in the address (`#key=…`, a part browsers never send anywhere); the page keeps it in its own storage, which is tied to this exact address and port, and removes it from the address.
- **Other websites:** they can't get the key, the custom header it travels in makes the browser refuse their requests, and the server only answers to `localhost` (no DNS rebinding).
- **`startServer.sh`** only ever stops its own server: if another program uses the port, it says so and leaves it alone.

 The page may only run its own script files (Content Security Policy), and everything from a transcript is HTML-escaped before it's shown; images must be real base64 images. The Setup panel and before → now can only open Claude Code's own files and files a session itself recorded as edited.

## Changing it

- **No build step.** Edit a file, reload the page. If you changed anything in `server.cjs` or `server/`, run `./startServer.sh` again.
- **Script order matters.** Code that runs while the page loads may only use what earlier files define; anything inside functions or event handlers can use everything.
- **When you change the API,** raise `UI_VERSION` in `server.cjs` and `public/js/core.js` together. The page then warns when an old server is still running.
- **Keep it read-only.** The server only accepts `GET` requests.

## Troubleshooting

- **"This page was updated, but the server behind it is still the old version":** run `./startServer.sh` again.
- **"Open Claude Sessions with ./startServer.sh or the app menu":** the page doesn't have its key (new browser, cleared site data, or `.token` was deleted). Open it once with `./startServer.sh`.
- **"Port 4567 is used by another program":** start on another port: `CLAUDE_SESSIONS_PORT=4568 ./startServer.sh`.
- **A session shows "(can't read this session …)":** its file can't be read, often because it was created with `sudo claude` and belongs to root.
- **"Claude Sessions didn't start":** the reason is in `server.log` in this folder.
- **Very large sessions** (hundreds of MB) are read in full each time they change, which takes a moment.
- **Before → now says the original is gone:** Claude Code cleans up old file backups, so very old sessions may not have them anymore.

## License

The fonts in `public/fonts/` are under the SIL Open Font License 1.1 (see `public/fonts/OFL.txt`).

Claude Sessions is not made by or affiliated with Anthropic. Claude and Claude Code are trademarks of Anthropic.

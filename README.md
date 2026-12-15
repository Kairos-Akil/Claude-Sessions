<div align="center">

<img src="./launcher/claude-sessions.svg" alt="Claude Sessions logo" width="110" />

# Claude Sessions

**See everything Claude Code does, without leaving the terminal.**

Keep working with [Claude Code](https://claude.com/claude-code) in your terminal, and open this next to it
whenever you want to know what's going on: your sessions, what Claude read, changed and looked at,
and where all of it is saved.

<img src="./docs/screenshots/session.png" alt="A session in Claude Sessions: your message with a screenshot, Claude's thinking, its tool calls, and the session details" width="860" />

</div>

## Why I made this

I love Claude Code and I want to keep using it in the terminal. But a lot of things are hard to find. Finding an old session means typing `/resume`, scrolling, pressing Ctrl+A to see all of them, and scrolling some more. And memory: where is that saved again, and for which project?

Honestly, not knowing exactly what the AI does and sees makes me nervous. So I built a simple page that shows me everything, while Claude Code stays right where it is.

## What makes it convenient

### All your sessions, at a glance

Every session from every project, sorted into folders, newest first. Click one and you're in. No `/resume`, no scrolling through a list in the terminal. You'll still need the terminal to actually talk to Claude, though. A green dot shows where Claude is working right now, and a badge tells you when it's waiting for you. An open session follows along live: you see what Claude is doing, and when it waits for your permission.

<div align="center">
<img src="./docs/screenshots/overview.png" alt="The overview: recent sessions and the folder sidebar" width="760" />
</div>

### See the images, not just "[image]"

The screenshots you send Claude and the ones it takes itself, for example to check a page it just changed, show up as real pictures right in the conversation. Click one to see it big.

<div align="center">
<img src="./docs/screenshots/image.png" alt="A screenshot Claude took, opened large" width="760" />
</div>

### Read a session three ways

- **Answers only:** just your messages and Claude's answers, for when you want the result.
- **Normal:** also every tool call (folded, so it stays tidy), Claude's thinking, and the notes Claude Code adds in between.
- **Full context:** also what Claude received that you never see: the system prompt, your CLAUDE.md files, the skills list, the environment.

Switch with one click, or with Ctrl+O.

<div align="center">
<img src="./docs/screenshots/views.png" alt="The same session in Answers only, Normal and Full context" width="860" />
</div>

### Know where everything is

Every session shows where its folder, transcript and memory are saved, with a button to copy each path. So you always know what's stored on your computer, and can delete a session yourself if you want to. **Copy resume command** gives you the exact command to continue it in the terminal.

<div align="center">
<img src="./docs/screenshots/saved.png" alt="Session details: images, and where everything is saved" width="300" />
</div>

### Memory, sorted by project

Everything Claude remembered, grouped by the project it belongs to, with a one-line summary of each note. Next to it, your settings explained in plain words, your CLAUDE.md files, skills, subagents, commands and plans.

<div align="center">
<img src="./docs/screenshots/memory.png" alt="Claude setup: memory notes grouped by project" width="760" />
</div>

### And a lot of small things

- **Files changed:** each edit as a diff, or the whole file before and after. Changes Claude made with commands too, as Claude Code recorded them, and an honest guess (marked as one) where it recorded nothing.
- **Subagents:** what Claude handed off, the report it got back, and everything the subagent did.
- **Usage:** tokens per day and model, what Claude wrote and read, when you work, every model and project, and what it all would have cost at API prices, against your plan. Older history comes from Claude Code's `/stats`.
- **Live:** while Claude works, the end of the session says what it's doing and for how long ("Clauding… · 12s", "Waiting for your permission to use Bash"); the timer stops while it waits for you, like in the terminal.
- **Timeline and context:** how long Claude worked on each message, and how full its memory of the conversation was.
- **Comfort:** light, dark and OLED themes, three text sizes, keyboard shortcuts, notifications when Claude needs you, and links straight to a single message.

<div align="center">
<img src="./docs/screenshots/usage.png" alt="The Usage page in dark mode" width="760" />

*All screenshots show demo data.*
</div>

**It only reads.** It never sends messages, changes or deletes anything, and never connects to the internet. Your sessions stay on your computer.

## Feedback

Found a bug, have an idea, or just want to share your thoughts? I'd love to hear from you. No account needed, and you don't have to give any personal information.

<div align="center">
<a href="https://tally.so/r/jeBzxa"><img src="https://img.shields.io/badge/Send%20feedback-B5532F?style=for-the-badge" alt="Send feedback" /></a>
</div>

Or use the [feedback form](https://tally.so/r/jeBzxa) directly, or [open an issue](https://github.com/Kairos-Akil/Claude-Sessions/issues).

## Get started

Works on Linux, macOS and Windows. You need [Node.js](https://nodejs.org/) 18 or newer; nothing else to install.

```bash
git clone https://github.com/Kairos-Akil/Claude-Sessions.git
cd Claude-Sessions
```

Then start it:

- **Linux and macOS:** `./startServer.sh`
- **Windows:** double-click `startServer.cmd` (or run it in a terminal)

That's it: the page opens in your browser.

---

## Details

### Starting and stopping

The start script (`startServer.sh`, `startServer.cmd`, or `node start.cjs` on any system) stops a server that is still running from before, starts the current one in the background (it keeps running after you close the terminal; its output goes to `server.log`) and opens http://localhost:4567. To stop it for good, end the `node server.cjs` process, or restart your computer.

Always open it this way (or with the Linux app menu entry below): it hands the page the key that keeps other users of the computer out of your sessions. After that, reloading or a bookmark works too.

| Setting (environment variable) | What it does |
|---|---|
| `CLAUDE_SESSIONS_PORT` | Use another port than 4567, e.g. `CLAUDE_SESSIONS_PORT=4568 ./startServer.sh` (Windows: `set CLAUDE_SESSIONS_PORT=4568` first) |
| `CLAUDE_CONFIG_DIR` | Claude Code's own setting for keeping its files somewhere else than `~/.claude`; this app follows it |
| `CLAUDE_SESSIONS_DEBUG` | `CLAUDE_SESSIONS_DEBUG=1` writes every request the page makes to `server.log`, with whether and how fast it was answered |

### App menu entry (optional, Linux)

```bash
./install-launcher.sh            # add "Claude Sessions" to your app menu
./install-launcher.sh --remove   # take it out again
```

Clicking it does the same as `./startServer.sh`. The entry points to wherever this folder is; if you move the folder, run the script again.

On Linux the page opens in a new window with Firefox and Chromium-based browsers. On macOS and Windows, and with other browsers, it opens in a tab.

### Troubleshooting

- **"This page was updated, but the server behind it is still the old version":** run the start script again.
- **"Open Claude Sessions with the start script":** the page doesn't have its key (new browser, cleared site data, or `.token` was deleted). Open it once with the start script.
- **"Port 4567 is used by another program":** start on another port (see `CLAUDE_SESSIONS_PORT` above).
- **A session shows "(can't read this session …)":** its file can't be read, often because it was created with `sudo claude` and belongs to root.
- **"Claude Sessions didn't start":** the reason is in `server.log`.
- **Very large sessions** (hundreds of MB) take a moment to open. After that, only what's new is loaded.
- **Before → now says the original is gone:** Claude Code cleans up old file backups, so very old sessions may not have them anymore.
- **Sessions from Claude Code in Docker or a dev container don't show up:** they're saved in the container's own `~/.claude`. Mount it to a folder on your computer (e.g. `-v ~/claude-docker:/home/node/.claude`), run the container as your user (`--user $(id -u)`), and start Claude Sessions with `CLAUDE_CONFIG_DIR=~/claude-docker` (on another port if your normal one is running).
- **A dot on the ⓘ next to the title:** your Claude Code is newer than this version of the app was made for. Most of it works as before; About says what may be out of date.

### Security

The server listens on `127.0.0.1` only, and only you can read your sessions through it:

- **Other users of the computer:** every API request needs a key stored in `.token` in this folder, readable by you only (on Windows in `%LOCALAPPDATA%\Claude Sessions`, which Windows keeps private to your user). The start script hands it to the page once in the address (`#key=…`, a part browsers never send anywhere); the page keeps it in its own storage and removes it from the address.
- **Other websites:** they can't get the key, the custom header it travels in makes the browser refuse their requests, and the server only answers to `localhost` (no DNS rebinding).
- **The start script** only ever stops its own server (it checks that the server knows this folder's key): if another program uses the port, it says so and leaves it alone.

The page may only run its own script files (Content Security Policy), and everything from a transcript is HTML-escaped before it's shown. The Setup panel and before → now can only open Claude Code's own files (a project's `CLAUDE.md` and `.claude/` files only from folders you used Claude Code in, also after following links) and files a session itself recorded as edited. For **Files changed**, the server lists the names and change times of the files in a session's folder, never their contents, and only for folders in your home folder.

### Where the data comes from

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
| What a running Claude Code is doing (working, waiting for permission) | `~/.claude/sessions/<pid>.json` |
| Usage history from before the oldest saved session | `~/.claude/stats-cache.json` (what `/stats` keeps) |
| Files a command changed that Claude Code didn't record | names and change times in the session's folder |

### Versions

This is **Claude Sessions 1.0.0**, made for **Claude Code 2.1.322**. About shows both, next to the Claude Code version you use. Some things are tied to a Claude Code version (API prices, the settings list, a few transcript details), so a much newer Claude Code can make them go out of date.

### Tech stack

- Plain [Node.js](https://nodejs.org/) server using only built-in modules, no dependencies
- Plain JavaScript and CSS in the browser, no framework and no build step
- Fonts served locally: Instrument Sans, Source Serif 4 and JetBrains Mono

### Project structure

```
server.cjs              starts the server, checks every request, routes it
server/
  paths.cjs             where Claude Code keeps its files; small path helpers
  claude-version.cjs    this app's version, and the Claude Code version it was made for
  sessions.cjs          the session list, transcripts, subagents, what Claude Code is doing right now
  usage.cjs             the Usage page's numbers, from the transcripts and Claude Code's /stats cache
  prices.cjs            API prices per model (Claude Code's own price list), for the API value
  touched.cjs           files that changed in a session's folder (for changes Claude Code didn't record)
  setup.cjs             Claude's own files for the Setup panel; before / after of edited files
public/                 everything the browser loads
  index.html            page structure only
  css/                  one file per area: base, layout, overview, conversation, details, dialogs, usage, responsive
  js/                   one file per feature (theme, core, highlight, sidebar, overview, usage, markdown, transcript,
                        session, details, changes, dialogs, settings, modes, strip, setup, about, main), loaded in that order
  fonts/                the three fonts and their licence, OFL.txt
docs/screenshots/       the pictures in this README
test/app.test.cjs       the tests: file access, the key, reading transcripts, Usage numbers (node --test)
CLAUDE.md               notes for Claude Code when working on this project: rules, tests, what to check after a Claude Code update
start.cjs               (re)starts the server and opens the page; works on every system
startServer.sh          runs start.cjs (Linux, macOS)
startServer.cmd         runs start.cjs (Windows, double-click)
install-launcher.sh     optional, Linux: adds or removes the app menu entry
launcher/               the menu entry's icon
```

### Changing it

- **No build step.** Edit a file, reload the page. If you changed anything in `server.cjs` or `server/`, run the start script again.
- **Script order matters.** The scripts in `public/js/` share one scope; code that runs while the page loads may only use what earlier files define.
- **When you change the API,** raise `UI_VERSION` in `server.cjs` and `public/js/core.js` together. The page then warns when an old server is still running.
- **Keep it read-only.** The server only accepts `GET` requests.
- **Run the tests** before a change goes in: `node --test` in this folder (Node's own test runner, nothing to install). They use a made-up home folder, never your real `~/.claude`.

---

## Support

Claude Sessions is a solo passion project. A star on the repository is the best way to support it. Thanks!

## Licence

This project is licensed under the MIT License. See the [`LICENSE`](./LICENSE) file for details.
The fonts in `public/fonts/` keep their SIL Open Font License 1.1 (see `public/fonts/OFL.txt`).

Claude Sessions is not made by or affiliated with Anthropic. Claude and Claude Code are trademarks of Anthropic.

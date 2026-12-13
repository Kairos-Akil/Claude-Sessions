#!/usr/bin/env bash
# Starts (or restarts) Claude Sessions and opens it in your browser. Linux and macOS; on Windows use startServer.cmd.
#   CLAUDE_SESSIONS_PORT=4568 ./startServer.sh    use another port (default 4567)
# The work happens in start.cjs, which runs the same on every system.

here="$(readlink -f "$0" 2>/dev/null || echo "$0")"   # this folder, also when started through a link
cd "$(dirname "$here")" || exit 1
NODE="${CLAUDE_SESSIONS_NODE:-node}"                   # the app menu entry passes the node it was set up with (nvm etc.)

if ! command -v "$NODE" >/dev/null; then
  msg="Node.js was not found. Install it (https://nodejs.org), or run ./install-launcher.sh again from a terminal where 'node' works."
  echo "Claude Sessions didn't start: $msg"
  command -v notify-send >/dev/null && notify-send "Claude Sessions didn't start" "$msg"
  exit 1
fi
exec "$NODE" start.cjs

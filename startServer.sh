#!/usr/bin/env bash
# Starts (or restarts) Claude Sessions and opens it in a new browser window. Linux.
#   CLAUDE_SESSIONS_PORT=4568 ./startServer.sh    use another port (default 4567)

cd "$(dirname "$(readlink -f "$0")")" || exit 1   # this folder, also when started through a link
umask 077                                           # server.log and .token: readable by you only
PORT="${CLAUDE_SESSIONS_PORT:-4567}"
NODE="${CLAUDE_SESSIONS_NODE:-node}"                # the app menu entry passes the node it was set up with (nvm etc.)

fail() {
  echo "Claude Sessions didn't start: $1"
  command -v notify-send >/dev/null && notify-send "Claude Sessions didn't start" "$1"
  exit 1
}
command -v "$NODE" >/dev/null || fail "Node.js was not found. Install it, or run ./install-launcher.sh again from a terminal where 'node' works."

# Stop the server that is still running from before, but only if the program on the port really is this folder's
# server.cjs. Anything else on the port is left alone.
pid=$(ss -Hltnp "sport = :$PORT" 2>/dev/null | grep -o 'pid=[0-9]*' | head -n 1 | cut -d= -f2)
if [ -n "$pid" ]; then
  if tr '\0' ' ' < "/proc/$pid/cmdline" 2>/dev/null | grep -q 'server\.cjs' && [ "$(readlink "/proc/$pid/cwd")" = "$PWD" ]; then
    kill "$pid"
    for _ in $(seq 30); do kill -0 "$pid" 2>/dev/null || break; sleep 0.1; done
  else
    fail "port $PORT is used by another program. Start on another port, e.g.: CLAUDE_SESSIONS_PORT=4568 ./startServer.sh"
  fi
elif [ -n "$(ss -Hltn "sport = :$PORT" 2>/dev/null)" ]; then
  fail "port $PORT is used by another program (of another user). Start on another port, e.g.: CLAUDE_SESSIONS_PORT=4568 ./startServer.sh"
fi

# Start it fully detached, so it keeps running after this terminal (or the app menu launcher) closes
if command -v setsid >/dev/null; then setsid -f "$NODE" server.cjs > server.log 2>&1
else nohup "$NODE" server.cjs > server.log 2>&1 & fi

# Wait until it answers (up to 5 seconds), and make sure the answer comes from this server: only it knows the key
ping() {
  "$NODE" -e 'const[p,k]=process.argv.slice(1);fetch(`http://localhost:${p}/api/ping`,{headers:{"X-Key":k},signal:AbortSignal.timeout(400)}).then(r=>process.exit(r.ok?0:2),()=>process.exit(1))' "$PORT" "$KEY"
}
KEY=""
for _ in $(seq 25); do
  [ -z "$KEY" ] && [ -r .token ] && KEY=$(tr -d '[:space:]' < .token)
  [ -n "$KEY" ] && ping && break
  sleep 0.2
done
if [ -z "$KEY" ] || ! ping; then fail "$(tail -n 3 server.log 2>/dev/null) (see server.log in $PWD)"; fi
URL="http://localhost:$PORT/#key=$KEY"             # the page keeps the key and removes it from the address
echo "Claude Sessions on http://localhost:$PORT"

# Open it in a new window of your default browser. Firefox and Chromium-based browsers understand --new-window;
# for any other browser, fall back to xdg-open (which usually opens a tab).
browser=$(xdg-settings get default-web-browser 2>/dev/null)
cmd=""
if [[ "$browser" =~ firefox|librewolf|waterfox|floorp|zen|chrom|brave|vivaldi|edge|opera ]]; then
  IFS=: read -ra dirs <<< "${XDG_DATA_HOME:-$HOME/.local/share}:${XDG_DATA_DIRS:-/usr/local/share:/usr/share}"
  for dir in "${dirs[@]}" "$HOME/.local/share/flatpak/exports/share" /var/lib/flatpak/exports/share /var/lib/snapd/desktop; do
    # The browser's own command, from its menu entry, without the placeholders (%u, @@u, @@)
    f="$dir/applications/$browser"
    [ -f "$f" ] && cmd=$(grep -m1 '^Exec=' "$f" | sed -e 's/^Exec=//' -e 's/ *%[a-zA-Z]//g' -e 's/ *@@[a-z]*//g') && break
  done
fi
if [ -n "$cmd" ]; then
  read -ra parts <<< "$cmd"
  setsid -f "${parts[@]}" --new-window "$URL" >/dev/null 2>&1 || xdg-open "$URL" >/dev/null 2>&1
else
  xdg-open "$URL" >/dev/null 2>&1
fi

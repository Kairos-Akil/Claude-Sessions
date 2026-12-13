#!/bin/bash
# Starts (or restarts) Claude Sessions and opens it in a new browser window.

cd "$(dirname "$0")"
URL="http://localhost:4567"

# Stop a server that is still running from before, so you always get the current version of the code
command -v fuser >/dev/null && fuser -k 4567/tcp >/dev/null 2>&1 && sleep 0.5

# Start it fully detached, so it keeps running after this terminal (or the app menu launcher) closes
setsid -f node server.cjs > server.log 2>&1

# Wait until it answers (up to 5 seconds); if it doesn't, say why instead of opening a page that can't load
for _ in $(seq 15); do curl -s -m 0.25 -o /dev/null "$URL" && break; sleep 0.1; done
if ! curl -s -m 1 -o /dev/null "$URL"; then
  echo "Claude Sessions didn't start. From server.log:"; tail -n 5 server.log
  command -v notify-send >/dev/null && notify-send "Claude Sessions didn't start" "See server.log in $(pwd)"
  exit 1
fi
echo "Claude Sessions on $URL"

# Open it in a new window of your default browser. Firefox and Chromium-based browsers understand --new-window;
# for any other browser, fall back to xdg-open (which usually opens a tab).
browser=$(xdg-settings get default-web-browser 2>/dev/null)
cmd=""
if [[ "$browser" =~ firefox|librewolf|waterfox|floorp|zen|chrom|brave|vivaldi|edge|opera ]]; then
  for dir in "${XDG_DATA_HOME:-$HOME/.local/share}/applications" /usr/local/share/applications /usr/share/applications \
             "$HOME/.local/share/flatpak/exports/share/applications" /var/lib/flatpak/exports/share/applications; do
    # The browser's own command, from its menu entry, without the placeholders (%u, @@u, @@)
    [ -f "$dir/$browser" ] && cmd=$(grep -m1 '^Exec=' "$dir/$browser" | sed -e 's/^Exec=//' -e 's/ *%[a-zA-Z]//g' -e 's/ *@@[a-z]*//g') && break
  done
fi
if [ -n "$cmd" ]; then
  read -ra parts <<< "$cmd"
  setsid -f "${parts[@]}" --new-window "$URL" >/dev/null 2>&1
else
  xdg-open "$URL" >/dev/null 2>&1
fi

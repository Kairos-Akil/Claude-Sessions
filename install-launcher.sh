#!/usr/bin/env bash
# Optional: adds "Claude Sessions" to your app menu (Linux). Clicking it starts the server and opens a new window.
#   ./install-launcher.sh            add the menu entry
#   ./install-launcher.sh --remove   take it out again

set -e
DIR="$(cd "$(dirname "$(readlink -f "$0")")" && pwd)"
APPS="${XDG_DATA_HOME:-$HOME/.local/share}/applications"
FILE="$APPS/claude-sessions.desktop"

if [ "$1" = "--remove" ]; then
  rm -f "$FILE"
  command -v update-desktop-database >/dev/null && update-desktop-database "$APPS" 2>/dev/null || true
  echo "Removed the menu entry ($FILE)."
  exit 0
fi

# Menu entries can't safely contain some characters in a path; spaces are fine
case "$DIR" in *[\"\`\$\\%]*|*$'\n'*) echo "This folder's path contains \" \` \$ \\ or %, which a menu entry can't handle. Move the folder and run this again."; exit 1;; esac

# The menu doesn't load your shell setup, so a node installed with nvm, fnm, volta or asdf wouldn't be found there.
# Remember the node that works right now.
NODE_BIN="$(command -v node || true)"
[ -z "$NODE_BIN" ] && { echo "Node.js was not found. Install it (or load nvm) and run this again."; exit 1; }
case "$NODE_BIN" in *[\"\`\$\\%]*) NODE_BIN=node;; esac

# The entry points to wherever this folder is, so it works no matter where the project was cloned to
mkdir -p "$APPS"
cat > "$FILE" <<EOF
[Desktop Entry]
Type=Application
Name=Claude Sessions
Comment=Browse your Claude Code sessions
Exec=env "CLAUDE_SESSIONS_NODE=$NODE_BIN" "$DIR/startServer.sh"
Icon=$DIR/launcher/claude-sessions.svg
Terminal=false
Categories=Development;
EOF
command -v update-desktop-database >/dev/null && update-desktop-database "$APPS" 2>/dev/null || true
echo "Added \"Claude Sessions\" to your app menu ($FILE)."
echo "If you move this folder, run this again. To take it out: ./install-launcher.sh --remove"

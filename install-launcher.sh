#!/bin/bash
# Optional: adds "Claude Sessions" to your app menu (Linux). Clicking it starts the server and opens a new window.
#   ./install-launcher.sh            add the menu entry
#   ./install-launcher.sh --remove   take it out again

set -e
DIR="$(cd "$(dirname "$0")" && pwd)"
APPS="${XDG_DATA_HOME:-$HOME/.local/share}/applications"
FILE="$APPS/claude-sessions.desktop"

if [ "$1" = "--remove" ]; then
  rm -f "$FILE"
  command -v update-desktop-database >/dev/null && update-desktop-database "$APPS" 2>/dev/null || true
  echo "Removed the menu entry ($FILE)."
  exit 0
fi

# The entry points to wherever this folder is, so it works no matter where the project was cloned to
mkdir -p "$APPS"
cat > "$FILE" <<EOF
[Desktop Entry]
Type=Application
Name=Claude Sessions
Comment=Browse your Claude Code sessions
Exec="$DIR/startServer.sh"
Icon=$DIR/launcher/claude-sessions.svg
Terminal=false
Categories=Development;
EOF
command -v update-desktop-database >/dev/null && update-desktop-database "$APPS" 2>/dev/null || true
echo "Added \"Claude Sessions\" to your app menu ($FILE)."
echo "To take it out again: ./install-launcher.sh --remove"

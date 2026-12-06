#!/bin/bash
# ============================================================
#  Lap Rush - double-click this file to host the game (Mac),
#  or run ./HOST-THIS-GAME.command on Linux.
#  It sets everything up the first time, then gives you a link
#  to send your friends. Keep the window open while you play.
#
#  Mac: if double-clicking does nothing, run this once in Terminal:
#     chmod +x HOST-THIS-GAME.command
# ============================================================
cd "$(dirname "$0")" || exit 1

echo
echo "  LAP RUSH - starting a game on this computer"
echo "  =========================================="
echo

if ! command -v node >/dev/null 2>&1; then
  echo "  Node.js is not installed, and the game needs it to run."
  echo
  echo "  1. Go to    https://nodejs.org"
  echo "  2. Download the big green \"LTS\" button and install it"
  echo "  3. Close this window and open this file again"
  echo
  read -r -p "  Press Enter to close..."
  exit 1
fi

echo "  Node.js $(node -v) found."

if [ ! -d node_modules ]; then
  echo
  echo "  First time setup - downloading what the game needs."
  echo "  This takes a minute or two. It only happens once."
  echo
  if ! npm install; then
    echo
    echo "  Setup failed. Check you are online and try again."
    read -r -p "  Press Enter to close..."
    exit 1
  fi
fi

echo
echo "  Starting the game and opening a public link..."
echo "  (the first run also downloads the tunnel, about 30MB)"
echo
npm run host

echo
echo "  The game has stopped."
read -r -p "  Press Enter to close..."

#!/usr/bin/env bash
# ============================================================
#  Drive2 Mutuals - local static server (macOS / Linux)
#  Serves THIS folder on http://localhost:8765/ via python3,
#  opens the default browser. No deploy needed.
#
#  First run:  chmod +x start_drive.sh
#  Then:       ./start_drive.sh
#  Stop: press Ctrl+C.
# ============================================================

cd "$(dirname "$0")" || exit 1

PORT=8765

if ! command -v python3 >/dev/null 2>&1; then
  echo "python3 not found - install Python 3 (https://www.python.org) and run again."
  exit 1
fi

echo "Server started at http://localhost:$PORT (Press Ctrl+C to stop)"

# ---- Open the default browser 1 second after the server starts ----
(
  sleep 1
  if command -v open >/dev/null 2>&1; then
    open "http://localhost:$PORT/"
  elif command -v xdg-open >/dev/null 2>&1; then
    xdg-open "http://localhost:$PORT/"
  else
    echo "Could not open the browser automatically. Open http://localhost:$PORT/ manually."
  fi
) &

python3 -m http.server "$PORT" --bind 127.0.0.1

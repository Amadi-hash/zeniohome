#!/usr/bin/env bash
# Zenio Home — local-first dev server (zeniohome.com)
cd "$(dirname "$0")"
PORT="${PORT:-5173}"
echo "Zenio Home running at http://127.0.0.1:${PORT}/  (Ctrl+C to stop)"
exec python3 -m http.server "$PORT" --bind 127.0.0.1

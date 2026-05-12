#!/usr/bin/env bash
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_DIR="$(dirname "$SCRIPT_DIR")"
PID_FILE="$PROJECT_DIR/.autoflow.pid"

if [ -f "$PID_FILE" ]; then
  PID=$(cat "$PID_FILE")
  if kill -0 "$PID" 2>/dev/null; then
    kill "$PID"
    rm -f "$PID_FILE"
    echo "AutoFlow gestoppt (PID $PID)"
  else
    rm -f "$PID_FILE"
    echo "AutoFlow lief nicht (PID-Datei entfernt)"
  fi
else
  pkill -f "autoflow/server.js" 2>/dev/null && echo "AutoFlow gestoppt" || echo "AutoFlow läuft nicht"
fi

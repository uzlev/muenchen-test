#!/usr/bin/env bash
# Startet den AutoFlow-Server (kein n8n, kein npm install nötig)
set -e

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_DIR="$(dirname "$SCRIPT_DIR")"
PID_FILE="$PROJECT_DIR/.autoflow.pid"
LOG_FILE="$PROJECT_DIR/logs/autoflow.log"

if [ -f "$PID_FILE" ]; then
  PID=$(cat "$PID_FILE")
  if kill -0 "$PID" 2>/dev/null; then
    echo "AutoFlow bereits gestartet (PID $PID)"
    exit 0
  fi
  rm -f "$PID_FILE"
fi

mkdir -p "$PROJECT_DIR/logs" "$PROJECT_DIR/workflows" "$PROJECT_DIR/local-data"

export AUTOFLOW_PORT=5678
export AUTOFLOW_URL=http://localhost:5678

nohup /opt/node22/bin/node "$PROJECT_DIR/autoflow/server.js" > "$LOG_FILE" 2>&1 &
echo $! > "$PID_FILE"
echo "AutoFlow gestartet (PID $(cat "$PID_FILE"))"
echo "UI: http://localhost:5678"
echo "Log: $LOG_FILE"

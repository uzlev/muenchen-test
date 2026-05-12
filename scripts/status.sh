#!/usr/bin/env bash
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_DIR="$(dirname "$SCRIPT_DIR")"
PID_FILE="$PROJECT_DIR/.autoflow.pid"

echo "=== AutoFlow Status ==="

if [ -f "$PID_FILE" ]; then
  PID=$(cat "$PID_FILE")
  if kill -0 "$PID" 2>/dev/null; then
    echo "[OK]  AutoFlow läuft (PID $PID)"
  else
    echo "[ERR] PID-Datei vorhanden, Prozess $PID aber nicht aktiv"
  fi
else
  echo "[ERR] AutoFlow nicht gestartet (keine PID-Datei)"
fi

HTTP=$(curl -s -o /dev/null -w "%{http_code}" http://localhost:5678/ 2>/dev/null)
if [[ "$HTTP" =~ ^2 ]]; then
  echo "[OK]  http://localhost:5678 erreichbar (HTTP $HTTP)"
else
  echo "[ERR] http://localhost:5678 nicht erreichbar (HTTP $HTTP)"
fi

WF_COUNT=$(ls "$PROJECT_DIR/workflows/"*.json 2>/dev/null | wc -l)
echo "[INFO] Workflows: $WF_COUNT"

echo "[INFO] MCP-Server: $PROJECT_DIR/autoflow/mcp.js"
echo "[INFO] Node.js: $(/opt/node22/bin/node --version)"

if command -v systemctl &>/dev/null; then
  if systemctl --user is-active --quiet autoflow.service 2>/dev/null; then
    echo "[OK]  systemd autoflow.service aktiv"
  else
    echo "[INFO] systemd autoflow.service nicht aktiv (optional)"
  fi
fi

#!/usr/bin/env bash

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_DIR="$(dirname "$SCRIPT_DIR")"

set -a
source "$PROJECT_DIR/.env"
set +a

if [ -z "$1" ]; then
  echo "Usage: $0 <workflow.json>"
  exit 1
fi

JSON_FILE="$1"
if [ ! -f "$JSON_FILE" ]; then
  echo "File not found: $JSON_FILE"
  exit 1
fi

# Extract only importable fields
BODY=$(jq '{name: .name, nodes: .nodes, connections: .connections, settings: .settings}' "$JSON_FILE")

RESPONSE=$(curl -s -X POST \
  -H "X-N8N-API-KEY: $N8N_API_KEY" \
  -H "Content-Type: application/json" \
  -d "$BODY" \
  "$N8N_BASE_URL/workflows")

echo "$RESPONSE" | jq .
echo "Import done."

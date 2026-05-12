#!/usr/bin/env bash

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_DIR="$(dirname "$SCRIPT_DIR")"

set -a
source "$PROJECT_DIR/.env"
set +a

TIMESTAMP=$(date +"%Y%m%d_%H%M%S")
BACKUP_DIR="$PROJECT_DIR/backups/$TIMESTAMP"
mkdir -p "$BACKUP_DIR"

echo "Fetching workflows from API..."
WORKFLOWS=$(curl -s -H "X-N8N-API-KEY: $N8N_API_KEY" "$N8N_BASE_URL/workflows")

if [ -z "$WORKFLOWS" ] || echo "$WORKFLOWS" | grep -q '"code"'; then
  echo "Error fetching workflows: $WORKFLOWS"
  exit 1
fi

echo "$WORKFLOWS" | jq -c '.data[]' | while IFS= read -r workflow; do
  ID=$(echo "$workflow" | jq -r '.id')
  NAME=$(echo "$workflow" | jq -r '.name' | tr '/ ' '__')
  FILE="$BACKUP_DIR/${ID}_${NAME}.json"
  echo "$workflow" | jq . > "$FILE"
  echo "Backed up: $FILE"
done

echo "Backup complete: $BACKUP_DIR"

# AutoFlow — Nächste Schritte & MCP-Einbindung

AutoFlow läuft auf **http://localhost:5678** — kein n8n, kein npm install, reines Node.js.

---

## 1. MCP-Server in Claude Code einbinden

Der MCP-Server (`autoflow/mcp.js`) braucht **keine Installation** — nur Node.js 22.

### Variante A: Lokales Projektverzeichnis (`.mcp.json`)

Erstelle im Projektordner eine Datei `.mcp.json`:

```bash
cat > .mcp.json << 'EOF'
{
  "mcpServers": {
    "autoflow": {
      "command": "/opt/node22/bin/node",
      "args": ["/home/user/muenchen-test/autoflow/mcp.js"],
      "env": {
        "AUTOFLOW_URL": "http://localhost:5678"
      }
    }
  }
}
EOF
```

### Variante B: Global für alle Claude-Sessions (`~/.claude/.mcp.json`)

```bash
mkdir -p ~/.claude
cat > ~/.claude/.mcp.json << 'EOF'
{
  "mcpServers": {
    "autoflow": {
      "command": "/opt/node22/bin/node",
      "args": ["/home/user/muenchen-test/autoflow/mcp.js"],
      "env": {
        "AUTOFLOW_URL": "http://localhost:5678"
      }
    }
  }
}
EOF
```

Nach dem Neustart von Claude Code fragt es, ob der Server aktiviert werden soll → **Ja** klicken.

---

## 2. MCP-Server für OpenAI Codex

In der Codex-Config (meist `~/.codex/config.yaml` oder `codex.json`):

```json
{
  "mcp_servers": [
    {
      "name": "autoflow",
      "transport": "stdio",
      "command": "/opt/node22/bin/node",
      "args": ["/home/user/muenchen-test/autoflow/mcp.js"],
      "env": {
        "AUTOFLOW_URL": "http://localhost:5678"
      }
    }
  ]
}
```

---

## 3. Verfügbare MCP-Tools

Nach der Einbindung stehen diese Tools zur Verfügung:

| Tool | Beschreibung |
|------|-------------|
| `list_workflows` | Alle Workflows auflisten |
| `get_workflow` | Einzelnen Workflow abrufen |
| `create_workflow` | Neuen Workflow erstellen |
| `update_workflow` | Workflow aktualisieren |
| `delete_workflow` | Workflow löschen |
| `activate_workflow` | Workflow aktivieren |
| `deactivate_workflow` | Workflow deaktivieren |
| `run_workflow` | Workflow sofort ausführen |
| `list_executions` | Ausführungsverlauf anzeigen |
| `create_keyword_monitor` | Keyword-Monitor-Workflow erstellen |

---

## 4. Autostart aktivieren (Linux systemd)

```bash
systemctl --user enable autoflow.service
systemctl --user start autoflow.service
systemctl --user status autoflow.service
```

---

## 5. Workflow-Aliases in `~/.claude/CLAUDE.md`

```markdown
## AutoFlow Workflow-Aliases

- "Was gibt es Neues?" / "Keyword-Monitor starten":
  1. run_workflow mit der ID des Keyword-Monitor-Workflows
  2. Ergebnisse semantisch analysieren
  3. Zusammenfassung ausgeben

- "Alle Workflows zeigen": list_workflows aufrufen

- "Workflow erstellen für [Beschreibung]":
  1. Zuerst list_workflows prüfen ob ähnlicher Workflow existiert
  2. Falls ja: update_workflow zum Erweitern
  3. Falls nein: create_workflow mit passendem JSON
```

---

## 6. Workflow Node-Typen (Referenz)

```json
Trigger-Nodes:
  { "type": "schedule", "parameters": { "cron": "@hourly" } }
  { "type": "schedule", "parameters": { "cron": "0 9 * * 1-5" } }
  { "type": "webhook",  "parameters": { "path": "mein-hook" } }

Aktions-Nodes:
  { "type": "httpRequest", "parameters": { "url": "...", "method": "GET" } }
  { "type": "code",        "parameters": { "code": "return items;" } }
  { "type": "if",          "parameters": { "left": "{{ $json.value }}", "right": "ok", "operator": "equals" } }
  { "type": "set",         "parameters": { "fields": [{"name": "key", "value": "val"}] } }
  { "type": "executeCommand", "parameters": { "command": "echo hello" } }
  { "type": "emailSend",   "parameters": { "to": "...", "subject": "...", "body": "..." } }
```

Cron-Shortcuts: `@hourly`, `@daily`, `@weekly`, `@monthly`

Webhook-Aufruf: `POST http://localhost:5678/webhook/<path>`

# AutoFlow — Lokales Automation-System

**Kein n8n, kein npm install, kein Docker** — reines Node.js 22.

## Schnellstart

```bash
# Starten
bash scripts/start-n8n.sh

# Browser öffnen
bash scripts/open-ui.sh      # → http://localhost:5678

# Status prüfen
bash scripts/status.sh

# Stoppen
bash scripts/stop-n8n.sh
```

## Übersicht

| Komponente | Pfad | Beschreibung |
|-----------|------|-------------|
| Server | `autoflow/server.js` | HTTP-Server + REST-API |
| Engine | `autoflow/engine.js` | Workflow-Ausführung |
| Scheduler | `autoflow/scheduler.js` | Cron-Trigger |
| MCP-Server | `autoflow/mcp.js` | Claude/Codex Integration |
| Web-UI | http://localhost:5678 | Browser-Interface |

## REST-API

```bash
# Workflows
GET    /api/workflows
GET    /api/workflows/:id
POST   /api/workflows
PUT    /api/workflows/:id
DELETE /api/workflows/:id
POST   /api/workflows/:id/run

# Ausführungen
GET    /api/executions?workflowId=&limit=

# Webhook-Trigger
POST   /webhook/:path
```

## Node-Typen

| Typ | Beschreibung |
|-----|-------------|
| `schedule` | Cron-Trigger (`@hourly`, `0 9 * * 1-5`, etc.) |
| `webhook` | HTTP-Webhook-Trigger |
| `httpRequest` | URL abrufen (GET/POST/etc.) |
| `code` | JavaScript ausführen (Zugriff auf `items`, `$json`, `fetch`) |
| `if` | Verzweigung (equals, notEquals, contains, greaterThan, lessThan) |
| `set` | Felder setzen/transformieren |
| `executeCommand` | Shell-Befehl ausführen |
| `emailSend` | E-Mail (Placeholder, loggt nach logs/email-placeholder.jsonl) |

## Beispiel-Workflow (JSON)

```json
{
  "name": "Mein Workflow",
  "active": true,
  "nodes": [
    { "id": "t", "type": "schedule", "name": "Täglich 9 Uhr", "parameters": { "cron": "0 9 * * 1-5" } },
    { "id": "f", "type": "httpRequest", "name": "API abrufen", "parameters": { "url": "https://api.example.com/data" } },
    { "id": "p", "type": "code", "name": "Verarbeiten", "parameters": { "code": "return items.map(i => ({ json: { title: i.json.title } }));" } }
  ],
  "connections": { "t": ["f"], "f": ["p"] }
}
```

## MCP in Claude Code einbinden

Siehe **NEXT-STEPS.md** für die vollständige Anleitung.

`.mcp.json` ist bereits angelegt. Nach Claude-Code-Neustart aktivieren.

## Autostart (Linux)

```bash
systemctl --user enable autoflow.service
systemctl --user start autoflow.service
```

## Logs

```bash
tail -f logs/autoflow.log            # Server-Log
cat logs/email-placeholder.jsonl     # E-Mail-Placeholder
cat local-data/executions.jsonl      # Alle Ausführungen
```

## Projektstruktur

```
./
├── autoflow/
│   ├── server.js       # HTTP-Server (no deps)
│   ├── engine.js       # Workflow-Engine
│   ├── scheduler.js    # Cron-Scheduler
│   ├── mcp.js          # MCP-Server (no deps)
│   └── ui.js           # Web-UI (inline HTML)
├── workflows/          # Workflow-JSONs
├── scripts/            # start/stop/status/backup
├── logs/
├── local-data/
│   ├── keywords.txt
│   └── executions.jsonl
├── .mcp.json           # MCP-Config (lokal)
├── NEXT-STEPS.md       # MCP-Einbindung Anleitung
└── README.md
```

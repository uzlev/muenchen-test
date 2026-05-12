'use strict';
// AutoFlow MCP-Server — reines JSON-RPC über stdio, KEIN npm install nötig

const fs = require('fs');
const path = require('path');
const http = require('http');

const BASE_URL = process.env.AUTOFLOW_URL || 'http://localhost:5678';
const WORKFLOWS_DIR = path.join(__dirname, '..', 'workflows');

// ── Minimal HTTP Client (kein axios/fetch-polyfill nötig — Node 22 hat fetch) ──

async function api(method, endpoint, body) {
  const url = BASE_URL + endpoint;
  const options = {
    method,
    headers: { 'Content-Type': 'application/json' },
    ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
  };
  const res = await fetch(url, options);
  const text = await res.text();
  try { return JSON.parse(text); }
  catch { return { raw: text }; }
}

// ── MCP Tool Definitions ────────────────────────────────────────────────────

const TOOLS = [
  {
    name: 'list_workflows',
    description: 'Listet alle lokalen Automation-Workflows auf.',
    inputSchema: { type: 'object', properties: {}, required: [] },
    handler: async () => api('GET', '/api/workflows'),
  },
  {
    name: 'get_workflow',
    description: 'Gibt einen Workflow anhand seiner ID zurück.',
    inputSchema: {
      type: 'object',
      properties: { workflowId: { type: 'string', description: 'Workflow-ID' } },
      required: ['workflowId'],
    },
    handler: async ({ workflowId }) => api('GET', `/api/workflows/${workflowId}`),
  },
  {
    name: 'create_workflow',
    description: 'Erstellt einen neuen Workflow.',
    inputSchema: {
      type: 'object',
      properties: {
        name: { type: 'string' },
        nodes: { type: 'array', description: 'Array von Node-Objekten (type, id, name, parameters)' },
        connections: { type: 'object', description: 'Verbindungen: { nodeId: [nextNodeId, ...] }' },
        active: { type: 'boolean', description: 'Ob der Workflow aktiv sein soll (default: false)' },
      },
      required: ['name', 'nodes', 'connections'],
    },
    handler: async (args) => api('POST', '/api/workflows', args),
  },
  {
    name: 'update_workflow',
    description: 'Aktualisiert einen bestehenden Workflow (PUT). Nur geänderte Felder angeben.',
    inputSchema: {
      type: 'object',
      properties: {
        workflowId: { type: 'string' },
        name: { type: 'string' },
        nodes: { type: 'array' },
        connections: { type: 'object' },
        active: { type: 'boolean' },
      },
      required: ['workflowId'],
    },
    handler: async ({ workflowId, ...rest }) => api('PUT', `/api/workflows/${workflowId}`, rest),
  },
  {
    name: 'delete_workflow',
    description: 'Löscht einen Workflow.',
    inputSchema: {
      type: 'object',
      properties: { workflowId: { type: 'string' } },
      required: ['workflowId'],
    },
    handler: async ({ workflowId }) => api('DELETE', `/api/workflows/${workflowId}`),
  },
  {
    name: 'activate_workflow',
    description: 'Aktiviert einen Workflow (setzt active: true).',
    inputSchema: {
      type: 'object',
      properties: { workflowId: { type: 'string' } },
      required: ['workflowId'],
    },
    handler: async ({ workflowId }) => api('PUT', `/api/workflows/${workflowId}`, { active: true }),
  },
  {
    name: 'deactivate_workflow',
    description: 'Deaktiviert einen Workflow.',
    inputSchema: {
      type: 'object',
      properties: { workflowId: { type: 'string' } },
      required: ['workflowId'],
    },
    handler: async ({ workflowId }) => api('PUT', `/api/workflows/${workflowId}`, { active: false }),
  },
  {
    name: 'run_workflow',
    description: 'Führt einen Workflow sofort aus (manueller Trigger). Gibt Ausführungs-Ergebnis zurück.',
    inputSchema: {
      type: 'object',
      properties: {
        workflowId: { type: 'string' },
        inputData: { type: 'object', description: 'Optionale Eingabedaten' },
      },
      required: ['workflowId'],
    },
    handler: async ({ workflowId, inputData = {} }) =>
      api('POST', `/api/workflows/${workflowId}/run`, inputData),
  },
  {
    name: 'list_executions',
    description: 'Listet vergangene Ausführungen auf.',
    inputSchema: {
      type: 'object',
      properties: {
        workflowId: { type: 'string', description: 'Optional: Filter nach Workflow-ID' },
        limit: { type: 'number', description: 'Maximale Anzahl (default: 20)' },
      },
      required: [],
    },
    handler: async ({ workflowId, limit = 20 } = {}) => {
      const qs = new URLSearchParams();
      if (workflowId) qs.set('workflowId', workflowId);
      qs.set('limit', String(limit));
      return api('GET', `/api/executions?${qs}`);
    },
  },
  {
    name: 'create_keyword_monitor',
    description: 'Erstellt einen stündlichen Keyword-Monitor-Workflow, der eine URL abruft und nach Keywords sucht.',
    inputSchema: {
      type: 'object',
      properties: {
        url: { type: 'string', description: 'URL die abgerufen werden soll' },
        keywordsFile: { type: 'string', description: 'Pfad zur Keywords-Datei (optional, default: local-data/keywords.txt)' },
        recipientEmail: { type: 'string', description: 'E-Mail-Adresse für Benachrichtigungen' },
        name: { type: 'string', description: 'Name des Workflows' },
      },
      required: ['url'],
    },
    handler: async ({ url, keywordsFile, recipientEmail, name }) => {
      const kwFile = keywordsFile || path.join(__dirname, '..', 'local-data', 'keywords.txt');
      let keywords = [];
      try { keywords = fs.readFileSync(kwFile, 'utf8').split('\n').map(k => k.trim()).filter(Boolean); }
      catch { keywords = ['Automation', 'KI', 'Workflow']; }

      const wf = {
        name: name || `Keyword-Monitor: ${new URL(url).hostname}`,
        active: false,
        nodes: [
          { id: 'trigger', type: 'schedule', name: 'Stündlich', parameters: { cron: '@hourly' } },
          { id: 'webhook', type: 'webhook', name: 'Manueller Webhook', parameters: { path: 'keyword-monitor' } },
          { id: 'fetch', type: 'httpRequest', name: 'URL abrufen', parameters: { url, method: 'GET' } },
          {
            id: 'search', type: 'code', name: 'Keywords suchen',
            parameters: {
              code: `
const keywords = ${JSON.stringify(keywords)};
return items.map(item => {
  const content = JSON.stringify(item.json).toLowerCase();
  const found = keywords.filter(kw => content.includes(kw.toLowerCase()));
  return { json: { ...item.json, keywordsFound: found, hasMatches: found.length > 0 } };
});`,
            },
          },
          {
            id: 'ifMatch', type: 'if', name: 'Treffer?',
            parameters: { left: '{{ $json.hasMatches }}', right: 'true', operator: 'equals' },
          },
          {
            id: 'notify', type: 'emailSend', name: 'E-Mail senden',
            parameters: {
              to: recipientEmail || 'admin@local.host',
              subject: `Keyword-Treffer auf ${url}`,
              body: 'Gefundene Keywords: {{ $json.keywordsFound }}',
            },
          },
          {
            id: 'note', type: 'stickyNote', name: 'Setup-Hinweise',
            parameters: {
              content: `Keyword-Monitor Workflow\n\nKeywords aus: ${kwFile}\nE-Mail: ${recipientEmail || '(konfigurieren)'}\n\nFür echte E-Mails: emailSend-Node mit SMTP-Credentials konfigurieren.`,
            },
          },
        ],
        connections: {
          trigger: ['fetch'],
          webhook: ['fetch'],
          fetch: ['search'],
          search: ['ifMatch'],
          ifMatch: { true: ['notify'], false: [] },
        },
      };
      return api('POST', '/api/workflows', wf);
    },
  },
];

const TOOL_MAP = new Map(TOOLS.map(t => [t.name, t]));

// ── JSON-RPC over stdio ─────────────────────────────────────────────────────

function respond(id, result) {
  const msg = JSON.stringify({ jsonrpc: '2.0', id, result });
  process.stdout.write(msg + '\n');
}

function respondError(id, code, message) {
  const msg = JSON.stringify({ jsonrpc: '2.0', id, error: { code, message } });
  process.stdout.write(msg + '\n');
}

let buffer = '';

process.stdin.setEncoding('utf8');
process.stdin.on('data', chunk => {
  buffer += chunk;
  const lines = buffer.split('\n');
  buffer = lines.pop(); // incomplete line stays in buffer
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    let msg;
    try { msg = JSON.parse(trimmed); }
    catch { continue; }
    handleMessage(msg).catch(err => {
      process.stderr.write('[mcp] error: ' + err.message + '\n');
    });
  }
});

async function handleMessage(msg) {
  const { id, method, params } = msg;

  if (method === 'initialize') {
    return respond(id, {
      protocolVersion: '2024-11-05',
      capabilities: { tools: {} },
      serverInfo: { name: 'autoflow-mcp', version: '1.0.0' },
    });
  }

  if (method === 'notifications/initialized' || method === 'ping') {
    if (id !== undefined) respond(id, {});
    return;
  }

  if (method === 'tools/list') {
    return respond(id, {
      tools: TOOLS.map(t => ({
        name: t.name,
        description: t.description,
        inputSchema: t.inputSchema,
      })),
    });
  }

  if (method === 'tools/call') {
    const toolName = params?.name;
    const toolArgs = params?.arguments || {};
    const tool = TOOL_MAP.get(toolName);
    if (!tool) return respondError(id, -32601, `Unknown tool: ${toolName}`);
    try {
      const result = await tool.handler(toolArgs);
      return respond(id, {
        content: [{ type: 'text', text: JSON.stringify(result, null, 2) }],
      });
    } catch (err) {
      return respond(id, {
        content: [{ type: 'text', text: `Error: ${err.message}` }],
        isError: true,
      });
    }
  }

  // Unknown method
  if (id !== undefined) respondError(id, -32601, `Method not found: ${method}`);
}

process.stderr.write('[autoflow-mcp] Started. Connecting to ' + BASE_URL + '\n');

'use strict';
// AutoFlow — Lokaler Automation-Server
// Keine Dependencies — reines Node.js

const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const { executeWorkflow, loadExecutions } = require('./engine');
const { Scheduler } = require('./scheduler');
const { renderUI } = require('./ui');

const PORT = parseInt(process.env.AUTOFLOW_PORT || '5678', 10);
const WORKFLOWS_DIR = path.join(__dirname, '..', 'workflows');
const WEBHOOKS = new Map(); // path -> workflowId

// ── Workflow Storage ────────────────────────────────────────────────────────

function listWorkflows() {
  if (!fs.existsSync(WORKFLOWS_DIR)) return [];
  return fs.readdirSync(WORKFLOWS_DIR)
    .filter(f => f.endsWith('.json'))
    .map(f => {
      try { return JSON.parse(fs.readFileSync(path.join(WORKFLOWS_DIR, f), 'utf8')); }
      catch { return null; }
    })
    .filter(Boolean);
}

function getWorkflow(id) {
  const file = path.join(WORKFLOWS_DIR, `${id}.json`);
  if (!fs.existsSync(file)) return null;
  return JSON.parse(fs.readFileSync(file, 'utf8'));
}

function saveWorkflow(wf) {
  fs.mkdirSync(WORKFLOWS_DIR, { recursive: true });
  fs.writeFileSync(path.join(WORKFLOWS_DIR, `${wf.id}.json`), JSON.stringify(wf, null, 2));
}

function deleteWorkflowFile(id) {
  const file = path.join(WORKFLOWS_DIR, `${id}.json`);
  if (fs.existsSync(file)) fs.unlinkSync(file);
}

function rebuildWebhooks() {
  WEBHOOKS.clear();
  for (const wf of listWorkflows()) {
    if (!wf.active) continue;
    const wh = (wf.nodes || []).find(n => n.type === 'webhook');
    if (wh) {
      const whPath = wh.parameters?.path || wf.id;
      WEBHOOKS.set(whPath, wf.id);
    }
  }
}

// ── HTTP Helpers ────────────────────────────────────────────────────────────

function readBody(req) {
  return new Promise((resolve, reject) => {
    let data = '';
    req.on('data', chunk => (data += chunk));
    req.on('end', () => {
      try { resolve(data ? JSON.parse(data) : {}); }
      catch (e) { reject(e); }
    });
    req.on('error', reject);
  });
}

function send(res, status, body) {
  const json = JSON.stringify(body);
  res.writeHead(status, { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' });
  res.end(json);
}

function sendHTML(res, html) {
  res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
  res.end(html);
}

// ── Router ──────────────────────────────────────────────────────────────────

async function handleRequest(req, res) {
  const url = new URL(req.url, `http://localhost:${PORT}`);
  const pathname = url.pathname;
  const method = req.method.toUpperCase();

  // CORS pre-flight
  if (method === 'OPTIONS') {
    res.writeHead(204, { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Methods': 'GET,POST,PUT,DELETE', 'Access-Control-Allow-Headers': 'Content-Type' });
    return res.end();
  }

  // Web UI
  if (pathname === '/' || pathname === '/index.html') {
    return sendHTML(res, renderUI());
  }

  // Webhook triggers — POST /webhook/:path
  if (pathname.startsWith('/webhook/')) {
    const whPath = pathname.slice('/webhook/'.length);
    const wfId = WEBHOOKS.get(whPath);
    if (!wfId) return send(res, 404, { error: 'Webhook not found or workflow inactive' });
    const wf = getWorkflow(wfId);
    if (!wf) return send(res, 404, { error: 'Workflow not found' });
    let body = {};
    try { body = await readBody(req); } catch {}
    const result = await executeWorkflow(wf, { webhook: true, body, path: whPath });
    return send(res, 200, result);
  }

  // API routes
  if (!pathname.startsWith('/api/')) return send(res, 404, { error: 'Not found' });

  // GET /api/workflows
  if (pathname === '/api/workflows' && method === 'GET') {
    return send(res, 200, { workflows: listWorkflows() });
  }

  // POST /api/workflows
  if (pathname === '/api/workflows' && method === 'POST') {
    let body;
    try { body = await readBody(req); } catch { return send(res, 400, { error: 'Invalid JSON' }); }
    const id = body.id || crypto.randomUUID().slice(0, 8);
    const wf = {
      id,
      name: body.name || 'Unbenannt',
      active: body.active !== undefined ? body.active : false,
      nodes: body.nodes || [],
      connections: body.connections || {},
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    saveWorkflow(wf);
    rebuildWebhooks();
    return send(res, 201, wf);
  }

  // /api/workflows/:id
  const wfMatch = pathname.match(/^\/api\/workflows\/([^/]+)$/);
  if (wfMatch) {
    const id = wfMatch[1];

    if (method === 'GET') {
      const wf = getWorkflow(id);
      if (!wf) return send(res, 404, { error: 'Not found' });
      return send(res, 200, wf);
    }

    if (method === 'PUT') {
      const existing = getWorkflow(id);
      if (!existing) return send(res, 404, { error: 'Not found' });
      let body;
      try { body = await readBody(req); } catch { return send(res, 400, { error: 'Invalid JSON' }); }
      const wf = { ...existing, ...body, id, updatedAt: new Date().toISOString() };
      saveWorkflow(wf);
      rebuildWebhooks();
      return send(res, 200, wf);
    }

    if (method === 'DELETE') {
      deleteWorkflowFile(id);
      rebuildWebhooks();
      return send(res, 200, { deleted: id });
    }
  }

  // POST /api/workflows/:id/run
  const runMatch = pathname.match(/^\/api\/workflows\/([^/]+)\/run$/);
  if (runMatch && method === 'POST') {
    const wf = getWorkflow(runMatch[1]);
    if (!wf) return send(res, 404, { error: 'Not found' });
    let body = {};
    try { body = await readBody(req); } catch {}
    const result = await executeWorkflow(wf, { manual: true, ...body });
    return send(res, 200, result);
  }

  // GET /api/executions
  if (pathname === '/api/executions' && method === 'GET') {
    const params = Object.fromEntries(url.searchParams);
    const executions = loadExecutions({
      workflowId: params.workflowId,
      status: params.status,
      limit: params.limit ? parseInt(params.limit, 10) : 30,
    });
    return send(res, 200, { executions });
  }

  return send(res, 404, { error: 'Not found' });
}

// ── Start ───────────────────────────────────────────────────────────────────

const scheduler = new Scheduler(listWorkflows);
rebuildWebhooks();
scheduler.start();

const server = http.createServer(async (req, res) => {
  try {
    await handleRequest(req, res);
  } catch (err) {
    console.error('[server] Error:', err.message);
    try { send(res, 500, { error: err.message }); } catch {}
  }
});

server.listen(PORT, 'localhost', () => {
  console.log(`AutoFlow läuft auf http://localhost:${PORT}`);
  console.log(`Workflows: ${WORKFLOWS_DIR}`);
  console.log(`Webhooks registriert: ${WEBHOOKS.size}`);
});

process.on('SIGTERM', () => { scheduler.stop(); server.close(); });
process.on('SIGINT', () => { scheduler.stop(); server.close(); process.exit(0); });

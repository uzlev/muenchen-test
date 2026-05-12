'use strict';
// Inline Web-UI HTML — served by the HTTP server, no static files needed

function renderUI() {
  return `<!DOCTYPE html>
<html lang="de">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>AutoFlow — Lokale Automation</title>
<style>
  :root { --bg:#0f172a;--surface:#1e293b;--border:#334155;--accent:#6366f1;--green:#22c55e;--red:#ef4444;--text:#e2e8f0;--muted:#94a3b8; }
  * { box-sizing:border-box; margin:0; padding:0; }
  body { background:var(--bg); color:var(--text); font-family:'Inter',system-ui,sans-serif; font-size:14px; }
  header { background:var(--surface); border-bottom:1px solid var(--border); padding:14px 24px; display:flex; align-items:center; gap:12px; }
  header h1 { font-size:18px; font-weight:700; }
  header span { font-size:11px; background:var(--accent); border-radius:4px; padding:2px 8px; }
  .container { max-width:1100px; margin:0 auto; padding:24px; }
  .toolbar { display:flex; gap:10px; margin-bottom:20px; align-items:center; }
  button { cursor:pointer; border:none; border-radius:6px; padding:8px 16px; font-size:13px; font-weight:600; transition:.15s; }
  .btn-primary { background:var(--accent); color:#fff; }
  .btn-primary:hover { opacity:.85; }
  .btn-sm { padding:4px 10px; font-size:12px; background:var(--surface); color:var(--text); border:1px solid var(--border); }
  .btn-sm:hover { background:var(--border); }
  .btn-danger { background:var(--red); color:#fff; }
  .btn-run { background:var(--green); color:#fff; }
  .grid { display:grid; grid-template-columns:repeat(auto-fill,minmax(320px,1fr)); gap:16px; }
  .card { background:var(--surface); border:1px solid var(--border); border-radius:10px; padding:18px; }
  .card-header { display:flex; justify-content:space-between; align-items:flex-start; margin-bottom:10px; }
  .card-title { font-weight:600; font-size:15px; }
  .badge { font-size:11px; border-radius:12px; padding:2px 10px; font-weight:600; }
  .badge-active { background:#166534; color:#86efac; }
  .badge-inactive { background:#374151; color:var(--muted); }
  .card-meta { color:var(--muted); font-size:12px; margin-bottom:12px; }
  .card-actions { display:flex; gap:6px; flex-wrap:wrap; }
  .modal-overlay { position:fixed; inset:0; background:rgba(0,0,0,.6); display:none; align-items:center; justify-content:center; z-index:100; }
  .modal-overlay.open { display:flex; }
  .modal { background:var(--surface); border:1px solid var(--border); border-radius:12px; width:720px; max-height:85vh; display:flex; flex-direction:column; }
  .modal-header { padding:18px 20px; border-bottom:1px solid var(--border); font-weight:700; font-size:16px; display:flex; justify-content:space-between; }
  .modal-body { padding:20px; overflow-y:auto; flex:1; }
  .modal-footer { padding:14px 20px; border-top:1px solid var(--border); display:flex; gap:8px; justify-content:flex-end; }
  textarea { width:100%; background:#0f172a; color:var(--text); border:1px solid var(--border); border-radius:6px; padding:12px; font-family:'Fira Code',monospace; font-size:12px; resize:vertical; outline:none; }
  textarea:focus { border-color:var(--accent); }
  pre { background:#0f172a; border:1px solid var(--border); border-radius:6px; padding:12px; font-size:12px; overflow-x:auto; white-space:pre-wrap; color:#86efac; }
  .execlist { display:flex; flex-direction:column; gap:8px; }
  .exec-item { background:var(--bg); border:1px solid var(--border); border-radius:6px; padding:10px 14px; display:flex; gap:10px; align-items:center; font-size:12px; }
  .exec-status-success { color:var(--green); font-weight:700; }
  .exec-status-error { color:var(--red); font-weight:700; }
  .tab-bar { display:flex; gap:2px; margin-bottom:16px; }
  .tab { padding:6px 14px; border-radius:6px; cursor:pointer; color:var(--muted); font-size:13px; }
  .tab.active { background:var(--accent); color:#fff; font-weight:600; }
  #toast { position:fixed; bottom:24px; right:24px; background:#1e293b; border:1px solid var(--border); border-radius:8px; padding:12px 20px; font-size:13px; opacity:0; transition:.3s; pointer-events:none; z-index:999; }
  #toast.show { opacity:1; }
  .empty { color:var(--muted); text-align:center; padding:40px 0; }
</style>
</head>
<body>
<header>
  <h1>⚡ AutoFlow</h1>
  <span>Lokale Automation</span>
  <div style="margin-left:auto;color:var(--muted);font-size:12px" id="server-status">●  Verbunden</div>
</header>

<div class="container">
  <div class="tab-bar">
    <div class="tab active" onclick="showTab('workflows')">Workflows</div>
    <div class="tab" onclick="showTab('executions')">Ausführungen</div>
  </div>

  <div id="tab-workflows">
    <div class="toolbar">
      <button class="btn-primary" onclick="openCreate()">＋ Neuer Workflow</button>
      <button class="btn-sm" onclick="loadWorkflows()">↻ Aktualisieren</button>
    </div>
    <div class="grid" id="workflow-grid">
      <div class="empty">Lade Workflows…</div>
    </div>
  </div>

  <div id="tab-executions" style="display:none">
    <div class="toolbar">
      <button class="btn-sm" onclick="loadExecutions()">↻ Aktualisieren</button>
    </div>
    <div class="execlist" id="exec-list">
      <div class="empty">Lade Ausführungen…</div>
    </div>
  </div>
</div>

<!-- Create/Edit Modal -->
<div class="modal-overlay" id="modal-edit">
  <div class="modal">
    <div class="modal-header">
      <span id="modal-edit-title">Neuer Workflow</span>
      <button class="btn-sm" onclick="closeModal('modal-edit')">✕</button>
    </div>
    <div class="modal-body">
      <p style="color:var(--muted);font-size:12px;margin-bottom:10px">JSON-Workflow-Definition:</p>
      <textarea id="workflow-json" rows="24"></textarea>
    </div>
    <div class="modal-footer">
      <button class="btn-sm" onclick="closeModal('modal-edit')">Abbrechen</button>
      <button class="btn-primary" onclick="saveWorkflow()">Speichern</button>
    </div>
  </div>
</div>

<!-- Result Modal -->
<div class="modal-overlay" id="modal-result">
  <div class="modal">
    <div class="modal-header">
      <span>Ausführungs-Ergebnis</span>
      <button class="btn-sm" onclick="closeModal('modal-result')">✕</button>
    </div>
    <div class="modal-body">
      <pre id="result-json"></pre>
    </div>
    <div class="modal-footer">
      <button class="btn-sm" onclick="closeModal('modal-result')">Schließen</button>
    </div>
  </div>
</div>

<div id="toast"></div>

<script>
const API = '/api';
let editingId = null;

const EXAMPLE_WORKFLOW = {
  "name": "Mein erster Workflow",
  "active": false,
  "nodes": [
    {
      "id": "trigger",
      "type": "schedule",
      "name": "Stündlich",
      "parameters": { "cron": "@hourly" }
    },
    {
      "id": "fetch",
      "type": "httpRequest",
      "name": "URL abrufen",
      "parameters": {
        "url": "https://jsonplaceholder.typicode.com/todos/1",
        "method": "GET"
      }
    },
    {
      "id": "process",
      "type": "code",
      "name": "Daten verarbeiten",
      "parameters": {
        "code": "return items.map(item => ({ json: { title: item.json.title, processed: true } }));"
      }
    }
  ],
  "connections": {
    "trigger": ["fetch"],
    "fetch": ["process"]
  }
};

function toast(msg, ok=true) {
  const el = document.getElementById('toast');
  el.textContent = (ok ? '✓ ' : '✗ ') + msg;
  el.style.borderColor = ok ? '#22c55e' : '#ef4444';
  el.classList.add('show');
  setTimeout(() => el.classList.remove('show'), 3000);
}

function showTab(name) {
  document.getElementById('tab-workflows').style.display = name==='workflows'?'':'none';
  document.getElementById('tab-executions').style.display = name==='executions'?'':'none';
  document.querySelectorAll('.tab').forEach((t,i) => t.classList.toggle('active', ['workflows','executions'][i]===name));
  if (name === 'executions') loadExecutions();
}

function closeModal(id) { document.getElementById(id).classList.remove('open'); }

async function loadWorkflows() {
  const res = await fetch(API + '/workflows');
  const { workflows } = await res.json();
  const grid = document.getElementById('workflow-grid');
  if (!workflows.length) { grid.innerHTML = '<div class="empty">Noch keine Workflows — erstelle deinen ersten!</div>'; return; }
  grid.innerHTML = workflows.map(wf => \`
    <div class="card">
      <div class="card-header">
        <div class="card-title">\${esc(wf.name)}</div>
        <span class="badge \${wf.active ? 'badge-active' : 'badge-inactive'}">\${wf.active ? '● Aktiv' : '○ Inaktiv'}</span>
      </div>
      <div class="card-meta">
        ID: \${wf.id}<br>
        Nodes: \${(wf.nodes||[]).length} &nbsp;|&nbsp;
        Trigger: \${getTriggerInfo(wf)}
      </div>
      <div class="card-actions">
        <button class="btn-sm btn-run" onclick="runWorkflow('\${wf.id}')">▶ Ausführen</button>
        <button class="btn-sm" onclick="editWorkflow('\${wf.id}')">✎ Bearbeiten</button>
        <button class="btn-sm" onclick="toggleWorkflow('\${wf.id}', \${!wf.active})">\${wf.active ? '⏸ Deaktivieren' : '▶ Aktivieren'}</button>
        <button class="btn-sm btn-danger" onclick="deleteWorkflow('\${wf.id}')">✕</button>
      </div>
    </div>
  \`).join('');
}

function getTriggerInfo(wf) {
  const t = (wf.nodes||[]).find(n => ['schedule','webhook','manualTrigger'].includes(n.type));
  if (!t) return '—';
  if (t.type === 'schedule') return '⏰ ' + (t.parameters?.cron || '?');
  if (t.type === 'webhook') return '🔗 /webhook/' + (t.parameters?.path || wf.id);
  return 'Manuell';
}

function esc(s) { return String(s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])); }

function openCreate() {
  editingId = null;
  document.getElementById('modal-edit-title').textContent = 'Neuer Workflow';
  document.getElementById('workflow-json').value = JSON.stringify(EXAMPLE_WORKFLOW, null, 2);
  document.getElementById('modal-edit').classList.add('open');
}

async function editWorkflow(id) {
  const res = await fetch(API + '/workflows/' + id);
  const wf = await res.json();
  editingId = id;
  document.getElementById('modal-edit-title').textContent = 'Workflow bearbeiten';
  document.getElementById('workflow-json').value = JSON.stringify(wf, null, 2);
  document.getElementById('modal-edit').classList.add('open');
}

async function saveWorkflow() {
  let data;
  try { data = JSON.parse(document.getElementById('workflow-json').value); }
  catch(e) { toast('Ungültiges JSON: ' + e.message, false); return; }
  const method = editingId ? 'PUT' : 'POST';
  const url = editingId ? API + '/workflows/' + editingId : API + '/workflows';
  const res = await fetch(url, { method, headers: {'Content-Type':'application/json'}, body: JSON.stringify(data) });
  if (res.ok) { toast('Workflow gespeichert'); closeModal('modal-edit'); loadWorkflows(); }
  else { const e = await res.json(); toast(e.error || 'Fehler', false); }
}

async function runWorkflow(id) {
  const res = await fetch(API + '/workflows/' + id + '/run', { method: 'POST', headers: {'Content-Type':'application/json'}, body: '{}' });
  const result = await res.json();
  document.getElementById('result-json').textContent = JSON.stringify(result, null, 2);
  document.getElementById('modal-result').classList.add('open');
  if (res.ok) toast('Ausgeführt: ' + (result.execId || ''));
  else toast('Fehler bei Ausführung', false);
}

async function toggleWorkflow(id, active) {
  const res = await fetch(API + '/workflows/' + id, {
    method: 'PUT',
    headers: {'Content-Type':'application/json'},
    body: JSON.stringify({ active })
  });
  if (res.ok) { toast(active ? 'Aktiviert' : 'Deaktiviert'); loadWorkflows(); }
  else toast('Fehler', false);
}

async function deleteWorkflow(id) {
  if (!confirm('Workflow wirklich löschen?')) return;
  const res = await fetch(API + '/workflows/' + id, { method: 'DELETE' });
  if (res.ok) { toast('Gelöscht'); loadWorkflows(); }
  else toast('Fehler beim Löschen', false);
}

async function loadExecutions() {
  const res = await fetch(API + '/executions?limit=30');
  const { executions } = await res.json();
  const list = document.getElementById('exec-list');
  if (!executions.length) { list.innerHTML = '<div class="empty">Noch keine Ausführungen</div>'; return; }
  list.innerHTML = executions.map(e => \`
    <div class="exec-item">
      <span class="exec-status-\${e.status}">\${e.status === 'success' ? '✓' : '✗'}</span>
      <span style="flex:1">\${esc(e.workflowName || e.workflowId)}</span>
      <span style="color:var(--muted)">\${e.startedAt?.slice(0,19).replace('T',' ') || ''}</span>
      <span style="color:var(--muted);font-size:11px">\${e.execId}</span>
    </div>
  \`).join('');
}

loadWorkflows();
</script>
</body>
</html>`;
}

module.exports = { renderUI };

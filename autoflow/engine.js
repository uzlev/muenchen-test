'use strict';
// Workflow execution engine — zero dependencies, pure Node.js built-ins

const { execSync } = require('child_process');
const fs = require('fs');
const path = require('path');

const EXECUTIONS_FILE = path.join(__dirname, '..', 'local-data', 'executions.jsonl');

function saveExecution(entry) {
  fs.appendFileSync(EXECUTIONS_FILE, JSON.stringify(entry) + '\n');
}

function loadExecutions({ workflowId, status, limit = 20 } = {}) {
  if (!fs.existsSync(EXECUTIONS_FILE)) return [];
  const lines = fs.readFileSync(EXECUTIONS_FILE, 'utf8').trim().split('\n').filter(Boolean);
  let rows = lines.map(l => { try { return JSON.parse(l); } catch { return null; } }).filter(Boolean);
  if (workflowId) rows = rows.filter(r => r.workflowId === workflowId);
  if (status) rows = rows.filter(r => r.status === status);
  return rows.slice(-limit).reverse();
}

async function runNode(node, inputItems) {
  const p = node.parameters || {};
  switch (node.type) {

    case 'httpRequest': {
      const url = interpolate(p.url || '', inputItems[0] || {});
      const method = (p.method || 'GET').toUpperCase();
      const headers = Object.fromEntries(
        (p.headers || []).map(h => [h.name, interpolate(h.value, inputItems[0] || {})])
      );
      const body = p.body ? interpolate(p.body, inputItems[0] || {}) : undefined;
      const resp = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json', ...headers },
        ...(body ? { body } : {}),
      });
      const text = await resp.text();
      let json;
      try { json = JSON.parse(text); } catch { json = { raw: text }; }
      return [{ json, statusCode: resp.status }];
    }

    case 'code': {
      const code = p.code || 'return items;';
      // Sandbox: Function context with items
      // eslint-disable-next-line no-new-func
      const fn = new Function('items', '$json', 'fetch', code);
      const result = await fn(inputItems, inputItems[0]?.json || {}, fetch);
      if (Array.isArray(result)) return result;
      return [{ json: result }];
    }

    case 'set': {
      const fields = p.fields || [];
      return inputItems.map(item => {
        const out = { ...(item.json || {}) };
        fields.forEach(f => { out[f.name] = interpolate(f.value, item); });
        return { json: out };
      });
    }

    case 'if': {
      const left = interpolate(p.left || '', inputItems[0] || {});
      const right = interpolate(p.right || '', inputItems[0] || {});
      const op = p.operator || 'equals';
      let pass = false;
      if (op === 'equals') pass = left === right;
      else if (op === 'notEquals') pass = left !== right;
      else if (op === 'contains') pass = String(left).includes(String(right));
      else if (op === 'greaterThan') pass = Number(left) > Number(right);
      else if (op === 'lessThan') pass = Number(left) < Number(right);
      // Tag items with branch
      return inputItems.map(item => ({ ...item, _branch: pass ? 'true' : 'false' }));
    }

    case 'executeCommand': {
      const cmd = interpolate(p.command || '', inputItems[0] || {});
      try {
        const stdout = execSync(cmd, { encoding: 'utf8', timeout: 30000 });
        return [{ json: { stdout: stdout.trim(), exitCode: 0 } }];
      } catch (err) {
        return [{ json: { stdout: err.stdout || '', stderr: err.stderr || '', exitCode: err.status || 1 } }];
      }
    }

    case 'emailSend': {
      // Placeholder — logs to file, configure SMTP separately
      const msg = {
        to: interpolate(p.to || '', inputItems[0] || {}),
        subject: interpolate(p.subject || '', inputItems[0] || {}),
        body: interpolate(p.body || '', inputItems[0] || {}),
        sentAt: new Date().toISOString(),
      };
      const logFile = path.join(__dirname, '..', 'logs', 'email-placeholder.jsonl');
      fs.appendFileSync(logFile, JSON.stringify(msg) + '\n');
      console.log('[emailSend] (placeholder) To:', msg.to, 'Subject:', msg.subject);
      return [{ json: msg }];
    }

    case 'stickyNote':
      return inputItems; // Pass-through

    default:
      console.warn(`[engine] Unknown node type: ${node.type}`);
      return inputItems;
  }
}

// Simple {{ $json.field }} interpolation
function interpolate(template, item) {
  if (typeof template !== 'string') return template;
  return template.replace(/\{\{\s*\$json\.([^\s}]+)\s*\}\}/g, (_, key) => {
    const val = key.split('.').reduce((o, k) => (o && o[k] !== undefined ? o[k] : ''), item.json || item);
    return val !== undefined ? val : '';
  }).replace(/\{\{\s*([^\s}]+)\s*\}\}/g, (_, key) => {
    const val = key.split('.').reduce((o, k) => (o && o[k] !== undefined ? o[k] : ''), item);
    return val !== undefined ? val : '';
  });
}

async function executeWorkflow(workflow, triggerData = {}) {
  const execId = `exec_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  const startedAt = new Date().toISOString();
  const nodeResults = {};

  const nodes = workflow.nodes || [];
  const connections = workflow.connections || {};

  // Find trigger node (first node or node with type schedule/webhook)
  const triggerNode = nodes.find(n => ['schedule', 'webhook', 'manualTrigger'].includes(n.type)) || nodes[0];
  if (!nodes.length) {
    return { execId, status: 'error', error: 'No nodes defined' };
  }

  // Build adjacency: connections is { nodeId: [nodeId, ...] }
  let current = triggerNode ? [triggerNode.id] : [];
  let items = [{ json: triggerData }];

  // BFS execution
  const visited = new Set();
  const queue = [{ nodeId: current[0], items }];

  while (queue.length) {
    const { nodeId, items: inItems } = queue.shift();
    if (visited.has(nodeId)) continue;
    visited.add(nodeId);

    const node = nodes.find(n => n.id === nodeId);
    if (!node) continue;

    let outItems;
    try {
      if (['schedule', 'webhook', 'manualTrigger'].includes(node.type)) {
        outItems = inItems; // triggers pass data through
      } else {
        outItems = await runNode(node, inItems);
      }
    } catch (err) {
      nodeResults[nodeId] = { error: err.message };
      outItems = inItems;
    }
    nodeResults[nodeId] = outItems;

    const connVal = connections[nodeId];
    const isBranchedConn = connVal && !Array.isArray(connVal) && typeof connVal === 'object';
    const isBranched = outItems.some(i => i._branch !== undefined);

    if (isBranchedConn) {
      // { true: [id,...], false: [id,...] }
      const trueBranch = connVal.true || [];
      const falseBranch = connVal.false || [];
      for (const nextId of trueBranch) {
        queue.push({ nodeId: nextId, items: outItems.filter(i => i._branch !== 'false') });
      }
      for (const nextId of falseBranch) {
        queue.push({ nodeId: nextId, items: outItems.filter(i => i._branch === 'false') });
      }
    } else {
      const nextIds = Array.isArray(connVal) ? connVal : [];
      for (const nextId of nextIds) {
        queue.push({ nodeId: nextId, items: outItems });
      }
    }
  }

  const finishedAt = new Date().toISOString();
  const entry = {
    execId,
    workflowId: workflow.id,
    workflowName: workflow.name,
    status: 'success',
    startedAt,
    finishedAt,
    nodeResults,
  };
  saveExecution(entry);
  return entry;
}

module.exports = { executeWorkflow, loadExecutions };

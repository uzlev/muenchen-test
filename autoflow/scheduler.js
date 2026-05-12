'use strict';
// Minimal cron scheduler — no dependencies

const { executeWorkflow } = require('./engine');

// Parse cron: "minute hour dom month dow"
// Returns true if Date d matches the expression
function cronMatches(expr, d) {
  if (!expr || expr === '@manual') return false;
  const parts = expr.trim().split(/\s+/);
  if (parts.length !== 5) return false;
  const [min, hour, dom, mon, dow] = parts;
  const check = (field, val) => {
    if (field === '*') return true;
    if (field.includes('/')) {
      const [, step] = field.split('/');
      return val % parseInt(step, 10) === 0;
    }
    if (field.includes(',')) return field.split(',').map(Number).includes(val);
    if (field.includes('-')) {
      const [lo, hi] = field.split('-').map(Number);
      return val >= lo && val <= hi;
    }
    return parseInt(field, 10) === val;
  };
  return (
    check(min, d.getMinutes()) &&
    check(hour, d.getHours()) &&
    check(dom, d.getDate()) &&
    check(mon, d.getMonth() + 1) &&
    check(dow, d.getDay())
  );
}

// Friendly shortcuts
function normalizeCron(expr) {
  if (!expr) return null;
  const map = {
    '@hourly': '0 * * * *',
    '@daily': '0 0 * * *',
    '@midnight': '0 0 * * *',
    '@weekly': '0 0 * * 0',
    '@monthly': '0 0 1 * *',
  };
  return map[expr] || expr;
}

class Scheduler {
  constructor(getWorkflows) {
    this.getWorkflows = getWorkflows; // function that returns array of workflow objects
    this.timer = null;
    this._lastMinute = -1;
  }

  start() {
    // Check every 15s, fire once per matching minute
    this.timer = setInterval(() => this._tick(), 15_000);
    console.log('[scheduler] Started');
  }

  stop() {
    if (this.timer) clearInterval(this.timer);
    console.log('[scheduler] Stopped');
  }

  _tick() {
    const now = new Date();
    const minute = now.getMinutes() + now.getHours() * 60;
    if (minute === this._lastMinute) return; // already fired this minute
    this._lastMinute = minute;

    const workflows = this.getWorkflows();
    for (const wf of workflows) {
      if (!wf.active) continue;
      const trigger = (wf.nodes || []).find(n => n.type === 'schedule');
      if (!trigger) continue;
      const cronExpr = normalizeCron(trigger.parameters?.cron);
      if (!cronExpr) continue;
      if (cronMatches(cronExpr, now)) {
        console.log(`[scheduler] Firing workflow "${wf.name}" (${wf.id})`);
        executeWorkflow(wf, { firedAt: now.toISOString() })
          .then(r => console.log(`[scheduler] Done: ${wf.id} exec=${r.execId}`))
          .catch(err => console.error(`[scheduler] Error in ${wf.id}:`, err.message));
      }
    }
  }
}

module.exports = { Scheduler, cronMatches, normalizeCron };

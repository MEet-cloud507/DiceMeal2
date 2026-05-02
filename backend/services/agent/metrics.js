const fs = require('fs');
const path = require('path');
const { ensureDir, ensureJsonFile } = require('./fileStore');

const DATA_DIR = path.join(__dirname, '..', '..', 'data');
const METRICS_FILE = path.join(DATA_DIR, 'agent-metrics.json');

const defaultState = () => ({
  executeTotal: 0,
  executeSuccess: 0,
  executeFailed: 0,
  totalDurationMs: 0,
  updatedAt: new Date().toISOString()
});

function ensureStore() {
  ensureDir(DATA_DIR);
  ensureJsonFile(METRICS_FILE, defaultState());
}

function readState() {
  ensureStore();
  try {
    const parsed = JSON.parse(fs.readFileSync(METRICS_FILE, 'utf-8'));
    if (!parsed || typeof parsed !== 'object') return defaultState();
    return {
      executeTotal: Number(parsed.executeTotal) || 0,
      executeSuccess: Number(parsed.executeSuccess) || 0,
      executeFailed: Number(parsed.executeFailed) || 0,
      totalDurationMs: Number(parsed.totalDurationMs) || 0,
      updatedAt: parsed.updatedAt || new Date().toISOString()
    };
  } catch (_error) {
    return defaultState();
  }
}

function writeState(next) {
  ensureStore();
  fs.writeFileSync(METRICS_FILE, JSON.stringify(next, null, 2), 'utf-8');
}

const state = readState();

function markExecuteStart() {
  state.executeTotal += 1;
  state.updatedAt = new Date().toISOString();
  writeState(state);
}

function markExecuteSuccess(durationMs) {
  state.executeSuccess += 1;
  state.totalDurationMs += Math.max(0, Number(durationMs) || 0);
  state.updatedAt = new Date().toISOString();
  writeState(state);
}

function markExecuteFailed(durationMs) {
  state.executeFailed += 1;
  state.totalDurationMs += Math.max(0, Number(durationMs) || 0);
  state.updatedAt = new Date().toISOString();
  writeState(state);
}

function getMetrics() {
  const completed = state.executeSuccess + state.executeFailed;
  const averageDurationMs = completed ? Math.round(state.totalDurationMs / completed) : 0;
  return {
    ...state,
    averageDurationMs
  };
}

module.exports = {
  markExecuteStart,
  markExecuteSuccess,
  markExecuteFailed,
  getMetrics
};

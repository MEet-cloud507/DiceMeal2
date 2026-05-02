const fs = require('fs');
const path = require('path');
const { ensureDir, ensureJsonFile } = require('./fileStore');

const DATA_DIR = path.join(__dirname, '..', '..', 'data');
const MEMORY_FILE = path.join(DATA_DIR, 'agent-memory.json');
const BACKUP_DIR = path.join(DATA_DIR, 'agent-memory-backups');
const BACKUP_EVERY_WRITES = 10;
const MAX_BACKUPS = 10;

function ensureStore() {
  ensureDir(DATA_DIR);
  ensureDir(BACKUP_DIR);
  ensureJsonFile(MEMORY_FILE, { users: {}, meta: { writeCount: 0 } });
}

function readStore() {
  ensureStore();
  try {
    const raw = fs.readFileSync(MEMORY_FILE, 'utf-8');
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || !parsed.users) {
      return { users: {}, meta: { writeCount: 0 } };
    }
    if (!parsed.meta || typeof parsed.meta !== 'object') {
      parsed.meta = { writeCount: 0 };
    }
    return parsed;
  } catch (_e) {
    return { users: {}, meta: { writeCount: 0 } };
  }
}

function rotateBackups() {
  const files = fs.readdirSync(BACKUP_DIR)
    .filter((name) => name.startsWith('agent-memory-') && name.endsWith('.json'))
    .sort();
  if (files.length <= MAX_BACKUPS) return;
  const remove = files.slice(0, files.length - MAX_BACKUPS);
  remove.forEach((name) => {
    const fullPath = path.join(BACKUP_DIR, name);
    fs.unlink(fullPath, () => {});
  });
}

function createBackupIfNeeded(store) {
  const writeCount = Number(store?.meta?.writeCount) || 0;
  if (writeCount === 0 || writeCount % BACKUP_EVERY_WRITES !== 0) return;
  if (!fs.existsSync(MEMORY_FILE)) return;
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const target = path.join(BACKUP_DIR, `agent-memory-${stamp}.json`);
  fs.copyFileSync(MEMORY_FILE, target);
  rotateBackups();
}

function writeStore(store) {
  ensureStore();
  createBackupIfNeeded(store);
  fs.writeFileSync(MEMORY_FILE, JSON.stringify(store, null, 2), 'utf-8');
}

function getUserMemory(userId) {
  const store = readStore();
  const key = String(userId);
  return store.users[key] || { goals: [], lastPlan: null, runHistory: [] };
}

function updateUserMemory(userId, updater) {
  const store = readStore();
  const key = String(userId);
  const current = store.users[key] || { goals: [], lastPlan: null, runHistory: [] };
  const nextValue = updater(current);
  store.users[key] = nextValue;
  store.meta = store.meta || { writeCount: 0 };
  store.meta.writeCount = (Number(store.meta.writeCount) || 0) + 1;
  writeStore(store);
  return nextValue;
}

module.exports = {
  getUserMemory,
  updateUserMemory
};

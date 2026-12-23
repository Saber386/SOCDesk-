// File integrity monitoring: hashes a configurable list of paths on an
// interval and ships an event whenever the hash, existence, or permissions
// of a watched path changes.

import fs from 'node:fs';
import crypto from 'node:crypto';
import os from 'node:os';
import { ship } from './ship.js';

const INTERVAL_MS = Number(process.env.DEVICE_FIM_INTERVAL_MS) || 15000;

const DEFAULT_PATHS = [
  '/etc/passwd', '/etc/shadow', '/etc/sudoers', '/etc/crontab',
  `${os.homedir()}/.ssh/authorized_keys`,
  `${os.homedir()}/.bashrc`,
];

const WATCH_PATHS = (process.env.DEVICE_FIM_PATHS
  ? process.env.DEVICE_FIM_PATHS.split(',').map((p) => p.trim()).filter(Boolean)
  : DEFAULT_PATHS);

const state = new Map(); // path -> { hash, mode, exists }

function snapshot(filePath) {
  try {
    const data = fs.readFileSync(filePath);
    const stat = fs.statSync(filePath);
    return { exists: true, hash: crypto.createHash('sha256').update(data).digest('hex'), mode: stat.mode };
  } catch (err) {
    if (err.code === 'ENOENT') return { exists: false, hash: null, mode: null };
    return { exists: null, hash: null, mode: null }; // e.g. EACCES — can't tell, skip comparisons
  }
}

function pollOnce({ initial }) {
  for (const filePath of WATCH_PATHS) {
    const next = snapshot(filePath);
    const prev = state.get(filePath);
    state.set(filePath, next);
    if (initial || !prev || next.exists === null) continue;

    if (prev.exists !== next.exists) {
      ship({ source: 'device-fim', path: filePath, raw: { changeType: next.exists ? 'created' : 'deleted' } });
    } else if (next.exists && prev.hash !== next.hash) {
      ship({ source: 'device-fim', path: filePath, raw: { changeType: 'content-modified' } });
    } else if (next.exists && prev.mode !== next.mode) {
      ship({ source: 'device-fim', path: filePath, raw: { changeType: 'permissions-changed', mode: next.mode?.toString(8) } });
    }
  }
}

export function startFimWatch() {
  pollOnce({ initial: true });
  console.log(`[device-agent] fim-watch started on ${WATCH_PATHS.length} paths`);
  setInterval(() => pollOnce({ initial: false }), INTERVAL_MS);
}

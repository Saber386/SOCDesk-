// Watches /proc for newly-started processes and ships one event per new PID.
// Linux-only (reads /proc directly — no external deps, no sudo needed for
// your own processes; other users' cmdlines may be hidden depending on
// hidepid mount options, which is fine, we just skip those).

import fs from 'node:fs';
import { ship } from './ship.js';

const INTERVAL_MS = Number(process.env.DEVICE_PROCESS_INTERVAL_MS) || 5000;

const seen = new Set();

function readProc(pid, name) {
  try {
    return fs.readFileSync(`/proc/${pid}/${name}`, 'utf8');
  } catch {
    return null;
  }
}

function ownerUid(pid) {
  const status = readProc(pid, 'status');
  if (!status) return null;
  const m = status.match(/^Uid:\s+(\d+)/m);
  return m ? m[1] : null;
}

function currentPids() {
  return fs.readdirSync('/proc').filter((e) => /^\d+$/.test(e));
}

function pollOnce({ initial }) {
  const pids = currentPids();
  const pidSet = new Set(pids);

  for (const pid of pids) {
    if (seen.has(pid)) continue;
    seen.add(pid);
    if (initial) continue; // don't flood on startup with everything already running

    const cmdlineRaw = readProc(pid, 'cmdline');
    if (cmdlineRaw === null) continue; // process exited between readdir and read
    const cmd = cmdlineRaw.split('\0').filter(Boolean).join(' ') || readProc(pid, 'comm')?.trim() || '(unknown)';
    const uid = ownerUid(pid);

    ship({
      source: 'device-process',
      method: 'EXEC',
      path: cmd,
      raw: { pid: Number(pid), uid },
    });
  }

  // forget PIDs that have exited so the seen-set doesn't grow forever
  for (const pid of seen) {
    if (!pidSet.has(pid)) seen.delete(pid);
  }
}

export function startProcessWatch() {
  pollOnce({ initial: true });
  console.log('[device-agent] process-watch started');
  setInterval(() => pollOnce({ initial: false }), INTERVAL_MS);
}

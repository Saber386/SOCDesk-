// Polls `ss` for active TCP/UDP connections and ships one event per NEW
// connection tuple seen since the last poll. Run as root (or with the
// CAP_NET_ADMIN-ish privileges `ss -p` wants) to also get the owning
// process name/pid — without it, you still get addresses and ports.

import { execFile } from 'node:child_process';
import { ship } from './ship.js';

const INTERVAL_MS = Number(process.env.DEVICE_NETWORK_INTERVAL_MS) || 10000;

const seen = new Set();

function runSs() {
  return new Promise((resolve) => {
    execFile('ss', ['-tunap'], { maxBuffer: 4 * 1024 * 1024 }, (err, stdout) => {
      if (err) {
        console.error('[device-agent] `ss` failed (is it installed / in PATH?):', err.message);
        return resolve('');
      }
      resolve(stdout || '');
    });
  });
}

function parseLine(line) {
  const cols = line.trim().split(/\s+/);
  if (cols.length < 6) return null;
  const [netid, state, , , localAddrPort, remoteAddrPort, ...rest] = cols;
  if (!localAddrPort || !remoteAddrPort || !localAddrPort.includes(':')) return null;

  const splitAddr = (s) => {
    const idx = s.lastIndexOf(':');
    return { addr: s.slice(0, idx).replace(/^\[|\]$/g, ''), port: Number(s.slice(idx + 1)) || 0 };
  };
  const local = splitAddr(localAddrPort);
  const remote = splitAddr(remoteAddrPort);

  const procMatch = rest.join(' ').match(/\(\("([^"]+)",pid=(\d+)/);

  return {
    proto: netid,
    state,
    localAddr: local.addr, localPort: local.port,
    remoteAddr: remote.addr, remotePort: remote.port,
    process: procMatch ? procMatch[1] : null,
    pid: procMatch ? Number(procMatch[2]) : null,
  };
}

async function pollOnce({ initial }) {
  const stdout = await runSs();
  const lines = stdout.split('\n').slice(1); // drop header
  const currentKeys = new Set();

  for (const line of lines) {
    const conn = parseLine(line);
    if (!conn) continue;
    const key = `${conn.proto}|${conn.localAddr}:${conn.localPort}|${conn.remoteAddr}:${conn.remotePort}`;
    currentKeys.add(key);
    if (seen.has(key)) continue;
    seen.add(key);
    if (initial) continue; // don't flood with everything already connected at startup

    ship({
      source: 'device-network',
      method: 'CONN',
      path: `${conn.localAddr}:${conn.localPort} -> ${conn.remoteAddr}:${conn.remotePort}`,
      raw: conn,
    });
  }

  for (const key of seen) {
    if (!currentKeys.has(key)) seen.delete(key);
  }
}

export function startNetworkWatch() {
  pollOnce({ initial: true });
  console.log('[device-agent] network-watch started (run as root for process attribution)');
  setInterval(() => pollOnce({ initial: false }), INTERVAL_MS);
}

// Tails auth/login activity and ships events as they happen.
//
// Modern Debian/Kali installs usually have no rsyslog and therefore no
// /var/log/auth.log — everything goes to the systemd journal instead. We
// read that with `journalctl -f`, which works for any user (no root/`adm`
// group needed) and survives log rotation automatically. If a classic
// auth.log is present (DEVICE_AUTH_LOG_PATH set, or the file exists), we
// tail that instead.

import fs from 'node:fs';
import { spawn } from 'node:child_process';
import readline from 'node:readline';
import { ship } from './ship.js';

const LOG_PATH = process.env.DEVICE_AUTH_LOG_PATH || '/var/log/auth.log';

const SSH_ACCEPTED = /Accepted (\S+) for (\S+) from (\S+) port (\d+)/;
const SSH_FAILED = /Failed (\S+) for (?:invalid user )?(\S+) from (\S+) port (\d+)/;
const SUDO_COMMAND = /:\s*(\S+)\s*:.*COMMAND=(.+)$/;

function handleLine(message, comm) {
  let m;
  if ((m = message.match(SSH_ACCEPTED))) {
    ship({
      source: 'device-auth', method: 'AUTH', status: 200, ip: m[3],
      raw: { service: 'sshd', result: 'accepted', authMethod: m[1], user: m[2], port: Number(m[4]) },
    });
  } else if ((m = message.match(SSH_FAILED))) {
    ship({
      source: 'device-auth', method: 'AUTH', status: 401, ip: m[3],
      raw: { service: 'sshd', result: 'failed', authMethod: m[1], user: m[2], port: Number(m[4]) },
    });
  } else if (comm === 'sudo' && (m = message.match(SUDO_COMMAND))) {
    ship({
      source: 'device-auth', method: 'AUTH', status: 200, ip: null,
      raw: { service: 'sudo', result: 'ran', user: m[1], command: m[2] },
    });
  }
}

function startJournalWatch() {
  const proc = spawn('journalctl', ['-f', '-n', '0', '-o', 'json', '_COMM=sshd', '_COMM=sudo'], {
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  const rl = readline.createInterface({ input: proc.stdout });
  rl.on('line', (line) => {
    try {
      const entry = JSON.parse(line);
      handleLine(entry.MESSAGE || '', entry._COMM);
    } catch {
      // ignore malformed journal lines
    }
  });
  proc.stderr.on('data', (d) => console.error('[device-agent] journalctl:', d.toString().trim()));
  proc.on('exit', (code) => {
    console.error(`[device-agent] journalctl exited (${code}) — restarting auth-watch in 5s`);
    setTimeout(startJournalWatch, 5000);
  });
  console.log('[device-agent] auth-watch started via journalctl (sshd + sudo)');
}

let offset = 0;

function readNewLines() {
  let stat;
  try {
    stat = fs.statSync(LOG_PATH);
  } catch (err) {
    console.error(`[device-agent] can't read ${LOG_PATH} (${err.code}) — run as root or grant read access`);
    return;
  }
  if (stat.size < offset) offset = 0;
  if (stat.size === offset) return;

  const fd = fs.openSync(LOG_PATH, 'r');
  const length = stat.size - offset;
  const buf = Buffer.alloc(length);
  fs.readSync(fd, buf, 0, length, offset);
  fs.closeSync(fd);
  offset = stat.size;

  buf.toString('utf8').split('\n').filter(Boolean).forEach((line) => handleLine(line, line.includes('sudo:') ? 'sudo' : null));
}

function startFileWatch() {
  try {
    offset = fs.statSync(LOG_PATH).size;
  } catch {
    offset = 0;
  }
  console.log(`[device-agent] auth-watch started on ${LOG_PATH}`);
  fs.watchFile(LOG_PATH, { interval: 2000 }, readNewLines);
}

export function startAuthWatch() {
  if (fs.existsSync(LOG_PATH)) {
    startFileWatch();
  } else {
    startJournalWatch();
  }
}

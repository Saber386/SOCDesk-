// Rule-based detection engine. Each rule looks at one incoming event (and, for
// burst-style rules, recent history for the same IP) and returns an alert
// object if it fires, or null otherwise. Deliberately simple and readable —
// easy to extend with more rules later.

import { recentEventsFromIp } from './db.js';

const SENSITIVE_PATHS = [
  '/.env', '/.git/', '/.git/config', '/.aws/credentials', '/wp-config.php',
  '/phpinfo.php', '/config.json', '/backup.zip', '/server-status',
  '/.well-known/security.txt', '/admin/.env',
];

const SCANNER_UA_PATTERNS = [
  /nikto/i, /nuclei/i, /sqlmap/i, /nmap/i, /masscan/i, /gobuster/i,
  /dirbuster/i, /acunetix/i, /zgrab/i, /whatweb/i, /havij/i,
];

const INJECTION_PATTERNS = [
  /('|%27)\s*(or|OR)\s*('|%27)?1('|%27)?\s*=\s*1/i,
  /union(\s|%20)+select/i,
  /<script\b/i,
  /\.\.\/\.\.\//,
  /etc\/passwd/i,
];

const DISALLOWED_METHODS = new Set(['TRACE', 'CONNECT', 'PUT', 'DELETE']);

const BURST_WINDOW_MS = 60_000;
const BURST_ERROR_THRESHOLD = 6; // 4xx/5xx responses from one IP within the window
const AUTH_FAIL_BURST_THRESHOLD = 5; // failed logins from one source within the window

// --- device-agent rule inputs (host monitoring: process/network/auth/file-integrity) ---

const SUSPICIOUS_EXEC_PATHS = [/^\/tmp\//, /^\/dev\/shm\//, /^\/var\/tmp\//];

const REVERSE_SHELL_PATTERNS = [
  /\/dev\/tcp\//i, /nc\s+.*-e\s+/i, /ncat\s+.*(--exec|-e)\s+/i,
  /bash\s+-i\s*>&/i, /socat\s+.*exec/i, /python[0-9.]*\s+-c.*socket/i,
  /perl\s+-e.*socket/i, /mkfifo/i,
];

const SUSPICIOUS_LISTEN_PORTS = new Set([4444, 1337, 31337, 6666, 1234]);

const FIM_SENSITIVE_PATHS = [
  '/etc/passwd', '/etc/shadow', '/etc/sudoers', '/etc/crontab',
  '/.ssh/authorized_keys', '/.bashrc', '/.bash_profile',
];

function isoMinusMs(ms) {
  return new Date(Date.now() - ms).toISOString();
}

function evaluateDeviceEvent(event) {
  const alerts = [];
  const raw = event.raw ? (typeof event.raw === 'string' ? JSON.parse(event.raw) : event.raw) : {};

  if (event.source === 'device-process') {
    const cmd = event.path || '';
    if (SUSPICIOUS_EXEC_PATHS.some((re) => re.test(cmd))) {
      alerts.push({
        rule: 'process-from-suspicious-path',
        severity: 'medium',
        description: `Process executed from a world-writable/temp path: ${cmd}`,
      });
    }
    if (REVERSE_SHELL_PATTERNS.some((re) => re.test(cmd))) {
      alerts.push({
        rule: 'possible-reverse-shell',
        severity: 'high',
        description: `Command looks like a reverse-shell/listener pattern: ${cmd}`,
      });
    }
  }

  if (event.source === 'device-network') {
    const port = Number(raw.remotePort || raw.localPort) || 0;
    if (SUSPICIOUS_LISTEN_PORTS.has(port)) {
      alerts.push({
        rule: 'suspicious-port-activity',
        severity: 'medium',
        description: `Connection involving commonly-abused port ${port} (${raw.localAddr || ''} -> ${raw.remoteAddr || ''})`,
      });
    }
  }

  if (event.source === 'device-auth') {
    const status = Number(event.status) || 0;
    if (status === 401) {
      const sourceId = event.ip || raw.user || 'unknown';
      const recent = recentEventsFromIp(sourceId, isoMinusMs(BURST_WINDOW_MS));
      const failCount = recent.filter((e) => e.source === 'device-auth' && e.status === 401).length;
      if (failCount >= AUTH_FAIL_BURST_THRESHOLD) {
        alerts.push({
          rule: 'auth-failure-burst',
          severity: 'high',
          description: `${failCount} failed login attempts from ${sourceId} in the last 60s — possible brute force`,
        });
      }
    }
    if (raw.service === 'sudo' && status === 200) {
      alerts.push({
        rule: 'sudo-usage',
        severity: 'low',
        description: `sudo command run${raw.user ? ' by ' + raw.user : ''}: ${raw.command || ''}`,
      });
    }
  }

  if (event.source === 'device-fim') {
    const file = event.path || '';
    const isSensitive = FIM_SENSITIVE_PATHS.some((p) => file.endsWith(p));
    alerts.push({
      rule: isSensitive ? 'sensitive-file-modified' : 'watched-file-modified',
      severity: isSensitive ? 'high' : 'low',
      description: `File ${raw.changeType || 'changed'}: ${file}`,
    });
  }

  return alerts;
}

export function evaluateEvent(event) {
  if (String(event.source || '').startsWith('device-')) {
    return evaluateDeviceEvent(event);
  }

  const alerts = [];
  const path = event.path || '';
  const ua = event.user_agent || '';
  const method = (event.method || '').toUpperCase();
  const status = Number(event.status) || 0;

  if (SENSITIVE_PATHS.some((p) => path.toLowerCase().startsWith(p))) {
    alerts.push({
      rule: 'sensitive-path-probe',
      severity: 'medium',
      description: `Request for a sensitive/well-known path: ${path}`,
    });
  }

  if (SCANNER_UA_PATTERNS.some((re) => re.test(ua))) {
    alerts.push({
      rule: 'scanner-user-agent',
      severity: 'medium',
      description: `Known scanning-tool user agent seen: "${ua}"`,
    });
  }

  if (INJECTION_PATTERNS.some((re) => re.test(path))) {
    alerts.push({
      rule: 'possible-injection-attempt',
      severity: 'high',
      description: `Path/query contains a SQLi/XSS/path-traversal-like pattern: ${path}`,
    });
  }

  if (DISALLOWED_METHODS.has(method)) {
    alerts.push({
      rule: 'unusual-http-method',
      severity: 'low',
      description: `Unusual HTTP method used: ${method} ${path}`,
    });
  }

  if (event.ip && status >= 400) {
    const recent = recentEventsFromIp(event.ip, isoMinusMs(BURST_WINDOW_MS));
    const errorCount = recent.filter((e) => e.status >= 400).length;
    if (errorCount >= BURST_ERROR_THRESHOLD) {
      alerts.push({
        rule: 'error-burst-single-ip',
        severity: 'medium',
        description: `${errorCount} error responses (4xx/5xx) from ${event.ip} in the last 60s — possible scanning or brute force`,
      });
    }
  }

  return alerts;
}

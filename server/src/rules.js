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

function isoMinusMs(ms) {
  return new Date(Date.now() - ms).toISOString();
}

export function evaluateEvent(event) {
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

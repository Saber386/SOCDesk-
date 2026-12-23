// Real-time-ish monitor for a site you do NOT control the server of (our
// situation with the site this is currently pointed at): it actually requests real pages
// on the real site on a timer, times the real response, and ships that as a
// real event to the SOCDesk manager. This is honest "synthetic monitoring" —
// think uptime/availability + lightweight security monitoring — not a claim
// that it sees every real visitor's traffic. For that, see
// collectors/cloudflare-worker/ or collectors/http-proxy-agent.js, which need
// access you'd have to be granted on the real infrastructure.
//
// Usage:
//   TARGET_URL=https://example.com MANAGER_URL=http://localhost:4000 node collectors/synthetic-monitor.js

import 'dotenv/config';

const TARGET_URL = process.env.TARGET_URL || 'http://localhost:3000';
const MANAGER_URL = process.env.MANAGER_URL || 'http://localhost:4000';
const INGEST_TOKEN = process.env.INGEST_TOKEN || null;
const INTERVAL_MS = Number(process.env.MONITOR_INTERVAL_MS) || 15_000;

// A realistic set of paths to rotate through; edit per target site.
const PATHS = (process.env.MONITOR_PATHS || '/,/about,/contact,/login,/robots.txt,/sitemap.xml')
  .split(',')
  .map((p) => p.trim())
  .filter(Boolean);

async function ship(event) {
  try {
    await fetch(`${MANAGER_URL}/api/events/ingest`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        ...(INGEST_TOKEN ? { 'x-ingest-token': INGEST_TOKEN } : {}),
      },
      body: JSON.stringify(event),
    });
  } catch (err) {
    console.error('[monitor] failed to ship event to manager:', err.message);
  }
}

async function checkOne(pathname) {
  const url = new URL(pathname, TARGET_URL).toString();
  const start = Date.now();
  let status = null;
  try {
    const res = await fetch(url, { redirect: 'follow' });
    status = res.status;
  } catch (err) {
    status = 0; // unreachable / timed out / DNS failure
  }
  const latencyMs = Date.now() - start;

  await ship({
    source: 'synthetic-monitor',
    ts: new Date().toISOString(),
    ip: 'self', // this traffic originates from our monitor, not a real visitor
    method: 'GET',
    path: pathname,
    status,
    userAgent: 'SOCDesk-Monitor/0.1',
    latencyMs,
  });

  const flag = status === 0 ? 'UNREACHABLE' : status >= 400 ? `ERROR ${status}` : `OK ${status}`;
  console.log(`[monitor] ${pathname.padEnd(24)} ${flag.padEnd(10)} ${latencyMs}ms`);
}

async function tick() {
  for (const p of PATHS) {
    await checkOne(p);
  }
}

console.log(`[monitor] watching ${TARGET_URL} every ${INTERVAL_MS}ms, paths: ${PATHS.join(', ')}`);
tick();
setInterval(tick, INTERVAL_MS);

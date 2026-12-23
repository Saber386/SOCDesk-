// Real-time reverse-proxy collector — for when you DO control (or are given
// access to) the hosting side. Put this in front of the real app (or add the
// logic as middleware inside it) and it forwards every single real request's
// metadata to the SOCDesk manager as it happens, then passes the request
// through to the real origin untouched.
//
// This is the Wazuh-agent equivalent for a website: an agent that sits where
// the traffic actually is and ships events to the central manager.
//
// Usage:
//   ORIGIN_URL=http://localhost:3000 MANAGER_URL=http://localhost:4000 PORT=8080 node collectors/http-proxy-agent.js
//
// Then point real traffic at PORT instead of ORIGIN_URL directly (e.g. make
// this the target behind your load balancer / Cloudflare origin rule).

import 'dotenv/config';
import http from 'node:http';
import httpProxy from 'http-proxy';

const ORIGIN_URL = process.env.ORIGIN_URL || 'http://localhost:3000';
const MANAGER_URL = process.env.MANAGER_URL || 'http://localhost:4000';
const INGEST_TOKEN = process.env.INGEST_TOKEN || null;
const PORT = process.env.PORT || 8080;

const proxy = httpProxy.createProxyServer({ target: ORIGIN_URL, changeOrigin: true });

function clientIp(req) {
  const fwd = req.headers['x-forwarded-for'];
  if (fwd) return fwd.split(',')[0].trim();
  return req.socket.remoteAddress;
}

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
    console.error('[proxy-agent] failed to ship event:', err.message);
  }
}

const server = http.createServer((req, res) => {
  const start = Date.now();
  const ip = clientIp(req);

  res.on('finish', () => {
    ship({
      source: 'proxy-agent',
      ts: new Date().toISOString(),
      ip,
      method: req.method,
      path: req.url,
      status: res.statusCode,
      userAgent: req.headers['user-agent'] || '',
      latencyMs: Date.now() - start,
      referer: req.headers['referer'] || null,
    });
  });

  proxy.web(req, res, {}, (err) => {
    console.error('[proxy-agent] upstream error:', err.message);
    if (!res.headersSent) res.writeHead(502);
    res.end('bad gateway');
  });
});

server.listen(PORT, () => {
  console.log(`[proxy-agent] forwarding ${PORT} -> ${ORIGIN_URL}, reporting to ${MANAGER_URL}`);
});

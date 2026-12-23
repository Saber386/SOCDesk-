import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import { WebSocketServer } from 'ws';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { db, insertEvent, insertAlert } from './db.js';
import { evaluateEvent } from './rules.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = process.env.PORT || 4000;
const INGEST_TOKEN = process.env.INGEST_TOKEN || null; // optional shared secret for collectors

const app = express();
app.use(cors());
app.use(express.json({ limit: '256kb' }));
app.use(express.static(path.join(__dirname, '..', 'public')));

// --- WebSocket: push every new event/alert to connected dashboards live ---
const server = app.listen(PORT, () => {
  console.log(`SOCDesk manager listening on http://localhost:${PORT}`);
});
const wss = new WebSocketServer({ server, path: '/ws' });

function broadcast(type, payload) {
  const msg = JSON.stringify({ type, payload });
  for (const client of wss.clients) {
    if (client.readyState === 1) client.send(msg);
  }
}

// --- Ingestion endpoint: collectors POST events here ---
app.post('/api/events/ingest', (req, res) => {
  if (INGEST_TOKEN && req.get('x-ingest-token') !== INGEST_TOKEN) {
    return res.status(401).json({ error: 'invalid or missing ingest token' });
  }

  const body = req.body || {};
  const event = {
    ts: body.ts || new Date().toISOString(),
    source: body.source || 'unknown',
    ip: body.ip || req.ip || null,
    method: body.method || null,
    path: body.path || null,
    status: Number.isFinite(body.status) ? body.status : null,
    user_agent: body.userAgent || null,
    latency_ms: Number.isFinite(body.latencyMs) ? body.latencyMs : null,
    referer: body.referer || null,
    raw: body.raw ? JSON.stringify(body.raw) : null,
  };

  const info = insertEvent.run(event);
  event.id = info.lastInsertRowid;
  broadcast('event', event);

  const firedAlerts = evaluateEvent(event);
  for (const a of firedAlerts) {
    const alert = {
      ts: new Date().toISOString(),
      rule: a.rule,
      severity: a.severity,
      ip: event.ip,
      description: a.description,
      event_id: event.id,
    };
    const alertInfo = insertAlert.run(alert);
    alert.id = alertInfo.lastInsertRowid;
    alert.status = 'open';
    broadcast('alert', alert);
  }

  res.status(202).json({ ok: true, id: event.id, alertsFired: firedAlerts.length });
});

// --- Read API for the dashboard ---
app.get('/api/events', (req, res) => {
  const limit = Math.min(Number(req.query.limit) || 100, 1000);
  const rows = db.prepare('SELECT * FROM events ORDER BY id DESC LIMIT ?').all(limit);
  res.json(rows);
});

app.get('/api/alerts', (req, res) => {
  const status = req.query.status;
  const limit = Math.min(Number(req.query.limit) || 200, 1000);
  const rows = status
    ? db.prepare('SELECT * FROM alerts WHERE status = ? ORDER BY id DESC LIMIT ?').all(status, limit)
    : db.prepare('SELECT * FROM alerts ORDER BY id DESC LIMIT ?').all(limit);
  res.json(rows);
});

app.patch('/api/alerts/:id', (req, res) => {
  const { status } = req.body || {};
  if (!['open', 'acknowledged', 'resolved'].includes(status)) {
    return res.status(400).json({ error: 'status must be open, acknowledged, or resolved' });
  }
  db.prepare('UPDATE alerts SET status = ? WHERE id = ?').run(status, req.params.id);
  broadcast('alert-updated', { id: Number(req.params.id), status });
  res.json({ ok: true });
});

app.get('/api/stats', (req, res) => {
  const since = new Date(Date.now() - 15 * 60_000).toISOString();
  const totalEvents = db.prepare('SELECT COUNT(*) c FROM events').get().c;
  const eventsLast15m = db.prepare('SELECT COUNT(*) c FROM events WHERE ts >= ?').get(since).c;
  const openAlerts = db.prepare("SELECT COUNT(*) c FROM alerts WHERE status = 'open'").get().c;
  const statusBreakdown = db.prepare(`
    SELECT CAST(status/100 AS INTEGER) AS bucket, COUNT(*) c
    FROM events WHERE status IS NOT NULL GROUP BY bucket
  `).all();
  const topIps = db.prepare(`
    SELECT ip, COUNT(*) c FROM events WHERE ip IS NOT NULL
    GROUP BY ip ORDER BY c DESC LIMIT 10
  `).all();
  const topPaths = db.prepare(`
    SELECT path, COUNT(*) c FROM events WHERE path IS NOT NULL
    GROUP BY path ORDER BY c DESC LIMIT 10
  `).all();
  res.json({ totalEvents, eventsLast15m, openAlerts, statusBreakdown, topIps, topPaths });
});

app.get('/api/health', (req, res) => res.json({ ok: true }));

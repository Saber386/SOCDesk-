import Database from 'better-sqlite3';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const dataDir = path.join(__dirname, '..', 'data');
fs.mkdirSync(dataDir, { recursive: true });

const dbPath = process.env.DB_PATH || path.join(dataDir, 'socdesk.db');
export const db = new Database(dbPath);
db.pragma('journal_mode = WAL');

db.exec(`
CREATE TABLE IF NOT EXISTS events (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  ts          TEXT NOT NULL,
  source      TEXT NOT NULL,          -- which collector sent it: synthetic-monitor, proxy-agent, cf-worker
  ip          TEXT,
  method      TEXT,
  path        TEXT,
  status      INTEGER,
  user_agent  TEXT,
  latency_ms  INTEGER,
  referer     TEXT,
  raw         TEXT                    -- json blob of anything extra the collector sent
);

CREATE INDEX IF NOT EXISTS idx_events_ts ON events(ts);
CREATE INDEX IF NOT EXISTS idx_events_ip ON events(ip);

CREATE TABLE IF NOT EXISTS alerts (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  ts          TEXT NOT NULL,
  rule        TEXT NOT NULL,
  severity    TEXT NOT NULL,          -- low | medium | high
  ip          TEXT,
  description TEXT,
  event_id    INTEGER,
  status      TEXT NOT NULL DEFAULT 'open',  -- open | acknowledged | resolved
  FOREIGN KEY(event_id) REFERENCES events(id)
);

CREATE INDEX IF NOT EXISTS idx_alerts_ts ON alerts(ts);
CREATE INDEX IF NOT EXISTS idx_alerts_status ON alerts(status);
`);

export const insertEvent = db.prepare(`
  INSERT INTO events (ts, source, ip, method, path, status, user_agent, latency_ms, referer, raw)
  VALUES (@ts, @source, @ip, @method, @path, @status, @user_agent, @latency_ms, @referer, @raw)
`);

export const insertAlert = db.prepare(`
  INSERT INTO alerts (ts, rule, severity, ip, description, event_id, status)
  VALUES (@ts, @rule, @severity, @ip, @description, @event_id, 'open')
`);

export function recentEventsFromIp(ip, sinceIso) {
  return db.prepare(
    `SELECT * FROM events WHERE ip = ? AND ts >= ? ORDER BY ts DESC`
  ).all(ip, sinceIso);
}

// Shared "send one event to the SOCDesk manager" helper used by every
// device-agent watcher (process/network/auth/file-integrity).

const MANAGER_URL = process.env.MANAGER_URL || 'http://localhost:4000';
const INGEST_TOKEN = process.env.INGEST_TOKEN || '';

export async function ship(event) {
  try {
    const res = await fetch(`${MANAGER_URL}/api/events/ingest`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        ...(INGEST_TOKEN ? { 'x-ingest-token': INGEST_TOKEN } : {}),
      },
      body: JSON.stringify(event),
    });
    if (!res.ok) {
      console.error(`[device-agent] manager rejected event (${res.status}):`, await res.text());
    }
  } catch (err) {
    console.error('[device-agent] failed to reach manager:', err.message);
  }
}

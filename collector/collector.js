import { execFile } from "node:child_process";
import { readFile, writeFile } from "node:fs/promises";
import { hostname } from "node:os";
import { promisify } from "node:util";

import { findAlerts } from "./rules.js";

const run = promisify(execFile);
const here = (name) => new URL(name, import.meta.url);

process.loadEnvFile(here(".env"));
const {
  SOCDESK_URL = "http://localhost:5000/api",
  SOCDESK_EMAIL,
  SOCDESK_PASSWORD,
  POLL_SECONDS = "60",
} = process.env;

let token = "";

async function api(path, { method = "GET", body, retry = true } = {}) {
  const response = await fetch(SOCDESK_URL + path, {
    method,
    headers: {
      "Content-Type": "application/json",
      ...(token && { Authorization: `Bearer ${token}` }),
    },
    body: body && JSON.stringify(body),
  });

  // Sign in on first use, and again when the token expires.
  if (response.status === 401 && retry && path !== "/auth/login") {
    token = "";
    const session = await api("/auth/login", {
      method: "POST",
      body: { email: SOCDESK_EMAIL, password: SOCDESK_PASSWORD },
    });
    token = session.token;
    return api(path, { method, body, retry: false });
  }

  const payload = await response.json().catch(() => null);
  if (!response.ok) throw new Error(`${method} ${path}: ${response.status} ${payload?.message ?? ""}`);
  return payload.data;
}

// _COMM is set by journald itself, so `logger -t sshd` cannot fake these entries.
async function readJournal() {
  const { stdout } = await run(
    "journalctl",
    ["-o", "json", "--no-pager", "--since", "-10min",
      "_COMM=sshd", "_COMM=sshd-session", "_COMM=sudo"],
    { maxBuffer: 64 * 1024 * 1024 }
  );

  return stdout.split("\n").filter(Boolean)
    .map((line) => JSON.parse(line))
    .filter((e) => typeof e.MESSAGE === "string")
    .map((e) => ({
      time: Number(e.__REALTIME_TIMESTAMP) / 1000,
      process: e._COMM,
      message: e.MESSAGE,
    }));
}

async function report({ title, type, severity, sourceIp, technique, count, lines }) {
  const evidence = `${count} failed attempts in the last 10 minutes.\n\n${lines.slice(-20).join("\n")}`
    .slice(0, 4900);

  const { incidents } = await api(`/incidents?limit=100&search=${encodeURIComponent(title)}`);
  const open = incidents.find((i) => i.title === title && i.status !== "RESOLVED");

  if (open) {
    await api(`/incidents/${open.id}/comments`, {
      method: "POST",
      body: { content: evidence, kind: "NOTE" },
    });
    return console.log(`Added to open incident: ${title}`);
  }

  const { incident } = await api("/incidents", {
    method: "POST",
    body: {
      title,
      type,
      severity,
      description: evidence,
      source: "laptop-collector",
      affectedAsset: hostname(),
      detectionSource: "systemd journal",
      ...(sourceIp && { sourceIp }),
    },
  });
  console.log(`Created incident: ${title}`);

  await api(`/incidents/${incident.id}/techniques`, {
    method: "POST",
    body: { techniqueId: technique },
  }).catch((error) => console.error(error.message));
}

async function poll() {
  const seen = await readFile(here("state.json"), "utf8").then(JSON.parse).catch(() => ({}));

  for (const alert of findAlerts(await readJournal(), seen)) {
    await report(alert);
    seen[alert.title] = alert.last;
    await writeFile(here("state.json"), JSON.stringify(seen));
  }
}

console.log(`Collector watching sshd and sudo every ${POLL_SECONDS}s.`);
for (;;) {
  // A stopped API is not fatal: unreported events are retried on the next poll.
  await poll().catch((error) => console.error(error.message));
  await new Promise((resolve) => setTimeout(resolve, Number(POLL_SECONDS) * 1000));
}

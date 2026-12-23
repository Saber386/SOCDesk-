import { execFile } from "node:child_process";
import { promisify } from "node:util";

const run = promisify(execFile);

// Logs of the machine the API runs on, newest first.
export async function readLogs({ limit, priority, search }) {
  const args = ["-o", "json", "--no-pager", "--reverse", "-n", String(limit)];
  if (priority) args.push("-p", priority);
  if (search) {
    // Matched as plain text, not as a pattern.
    const literal = search.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    args.push(`--grep=${literal}`, "--case-sensitive=false");
  }

  let stdout;
  try {
    ({ stdout } = await run("journalctl", args, { maxBuffer: 32 * 1024 * 1024, timeout: 15000 }));
  } catch (error) {
    // journalctl exits with 1 when a search matches nothing.
    if (search && error.code === 1 && !error.stderr) return [];
    // Containers, Windows and macOS have no systemd journal.
    if (error.code === "ENOENT") {
      const unavailable = new Error("System logs are not available in this installation.");
      unavailable.statusCode = 501;
      throw unavailable;
    }
    throw error;
  }

  return stdout.split("\n").filter(Boolean).map((line) => {
    const e = JSON.parse(line);
    return {
      id: e.__CURSOR,
      time: new Date(Number(e.__REALTIME_TIMESTAMP) / 1000).toISOString(),
      priority: Number(e.PRIORITY ?? 6),
      source: e.SYSLOG_IDENTIFIER ?? e._COMM ?? "unknown",
      // journald gives non-text messages as an array of bytes.
      message: Array.isArray(e.MESSAGE) ? Buffer.from(e.MESSAGE).toString() : (e.MESSAGE ?? ""),
    };
  });
}

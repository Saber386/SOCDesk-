// Turns journal entries into alerts. No I/O here, so it can be tested directly.
export const WINDOW_MS = 10 * 60 * 1000;

const RULES = [
  {
    // Anchored at the end: the username is chosen by the attacker and could contain "from <ip>".
    process: /^sshd(-session)?$/,
    pattern: /^Failed (?:password|publickey) for .* from ([0-9A-Fa-f.:]+) port \d+ ssh2(?:: .*)?$/,
    threshold: 5,
    count: () => 1,
    alert: (ip) => ({
      title: `SSH brute force from ${ip}`,
      type: "BRUTE_FORCE",
      severity: "HIGH",
      sourceIp: ip,
      technique: "T1110",
    }),
  },
  {
    // sudo's summary lines, e.g. "name : 3 incorrect password attempts ; TTY=..."
    process: /^sudo$/,
    pattern: /^\s*(\S+) : (?:(\d+) incorrect password attempts?|user NOT in sudoers) ;/,
    threshold: 3,
    count: (match) => Number(match[2] ?? 3), // "not in sudoers" alerts at once
    alert: (user) => ({
      title: `Failed sudo attempts by ${user}`,
      type: "SUSPICIOUS_ACTIVITY",
      severity: "MEDIUM",
      technique: "T1548.003",
    }),
  },
];

// `seen` maps an alert title to the time of the newest event already reported.
export function findAlerts(entries, seen = {}, now = Date.now()) {
  const groups = new Map();

  for (const { time, process, message } of entries) {
    if (now - time > WINDOW_MS) continue;

    for (const rule of RULES) {
      const match = rule.process.test(process) && rule.pattern.exec(message);
      if (!match) continue;

      const alert = rule.alert(match[1]);
      if (time <= (seen[alert.title] ?? 0)) continue;

      const group = groups.get(alert.title) ?? {
        ...alert, threshold: rule.threshold, count: 0, last: 0, lines: [],
      };
      group.count += rule.count(match);
      group.last = Math.max(group.last, time);
      group.lines.push(`${new Date(time).toISOString()} ${message.trim()}`);
      groups.set(alert.title, group);
    }
  }

  return [...groups.values()].filter((group) => group.count >= group.threshold);
}

import assert from "node:assert/strict";
import { test } from "node:test";

import { findAlerts } from "./rules.js";

const now = Date.now();
const ssh = (message, age = 1000) => ({ time: now - age, process: "sshd-session", message });
const failed = "Failed password for invalid user bob from 203.0.113.5 port 5000 ssh2";

test("alerts after five failed SSH logins, not four", () => {
  assert.equal(findAlerts(Array(4).fill(ssh(failed)), {}, now).length, 0);
  const [alert] = findAlerts(Array(5).fill(ssh(failed)), {}, now);
  assert.equal(alert.sourceIp, "203.0.113.5");
});

test("is not fooled by an IP inside the username", () => {
  const spoof = "Failed password for invalid user x from 10.0.0.1 port 1 ssh2 from 203.0.113.5 port 5000 ssh2";
  assert.equal(findAlerts(Array(5).fill(ssh(spoof)), {}, now)[0].sourceIp, "203.0.113.5");
});

test("ignores old and already reported events", () => {
  assert.equal(findAlerts(Array(5).fill(ssh(failed, 11 * 60 * 1000)), {}, now).length, 0);
  const seen = { "SSH brute force from 203.0.113.5": now };
  assert.equal(findAlerts(Array(5).fill(ssh(failed)), seen, now).length, 0);
});

test("reads sudo summaries", () => {
  const sudo = (message) => ({ time: now, process: "sudo", message });
  const tail = "TTY=pts/0 ; PWD=/home/a ; USER=root ; COMMAND=/bin/ls";
  assert.equal(findAlerts([sudo(`   alice : 3 incorrect password attempts ; ${tail}`)], {}, now).length, 1);
  assert.equal(findAlerts([sudo(`   alice : 1 incorrect password attempt ; ${tail}`)], {}, now).length, 0);
  assert.equal(findAlerts([sudo(`   eve : user NOT in sudoers ; ${tail}`)], {}, now).length, 1);
});

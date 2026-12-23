import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import app from "../src/app.js";
import { prisma } from "../src/lib/prisma.js";

const password = "correct-horse-battery";
const tokens = {};
const ids = {};
let incidentId;

async function wipe() {
  await prisma.activityLog.deleteMany();
  await prisma.incident.deleteMany();
  await prisma.user.deleteMany();
  await prisma.mitreTechnique.deleteMany();
}

const call = (who, method, path, body) => {
  const req = request(app)[method](`/api${path}`);
  if (who) req.set("Authorization", `Bearer ${tokens[who]}`);
  return body ? req.send(body) : req;
};

beforeAll(async () => {
  await wipe();
  for (const who of ["admin", "analyst", "viewer"]) {
    const res = await call(null, "post", "/auth/register", {
      name: `Test ${who}`,
      email: `${who}@test.local`,
      password,
    });
    tokens[who] = res.body.data.token;
    ids[who] = res.body.data.user.id;
  }
  await prisma.user.update({ where: { id: ids.admin }, data: { role: "ADMIN" } });
  await prisma.user.update({ where: { id: ids.analyst }, data: { role: "ANALYST" } });
  await prisma.mitreTechnique.create({
    data: { id: "T1566", name: "Phishing", description: "d", tactics: [], platforms: [] },
  });
});

afterAll(async () => {
  await wipe();
  await prisma.$disconnect();
});

describe("access control", () => {
  it("requires a token", async () => {
    expect((await call(null, "get", "/incidents")).status).toBe(401);
  });

  it("returns 404 for unknown routes", async () => {
    expect((await call(null, "get", "/nope")).status).toBe(404);
  });

  it("stops viewers creating incidents and reading the audit log", async () => {
    expect((await call("viewer", "post", "/incidents", {})).status).toBe(403);
    expect((await call("viewer", "get", "/audit")).status).toBe(403);
    expect((await call("analyst", "get", "/audit")).status).toBe(403);
  });
});

describe("system logs", () => {
  it("is for admins only", async () => {
    expect((await call(null, "get", "/admin/logs")).status).toBe(401);
    expect((await call("viewer", "get", "/admin/logs")).status).toBe(403);
    expect((await call("analyst", "get", "/admin/logs")).status).toBe(403);
  });

  it("returns journal entries and copes with a search that matches nothing", async () => {
    const res = await call("admin", "get", "/admin/logs?limit=5");
    expect(res.status).toBe(200);
    expect(res.body.data.entries.length).toBeLessThanOrEqual(5);
    const none = await call("admin", "get", "/admin/logs?search=zz-no-such-(entry-9f3a");
    expect(none.body.data.entries).toEqual([]);
    expect((await call("admin", "get", "/admin/logs?limit=5000")).status).toBe(400);
  });
});

describe("changing login details", () => {
  const change = (body) => call("viewer", "patch", "/auth/credentials", body);
  const login = (email, pw) => call(null, "post", "/auth/login", { email, password: pw });

  it("needs the current password and something to change", async () => {
    const wrong = await change({ currentPassword: "nope", newPassword: "another-long-password" });
    expect(wrong.status).toBe(400);
    expect((await change({ currentPassword: password })).status).toBe(400);
  });

  it("refuses an email that is taken", async () => {
    const res = await change({ currentPassword: password, email: "admin@test.local" });
    expect(res.status).toBe(409);
  });

  it("changes email and password", async () => {
    const res = await change({
      currentPassword: password,
      email: "New@test.local",
      newPassword: "another-long-password",
    });
    expect(res.status).toBe(200);
    expect(res.body.data.user.passwordHash).toBeUndefined();
    expect((await login("new@test.local", "another-long-password")).status).toBe(200);
    expect((await login("viewer@test.local", password)).status).toBe(401);
  });
});

describe("incidents", () => {
  const body = {
    title: "Suspicious login burst",
    description: "Many failed logins.",
    severity: "HIGH",
    type: "BRUTE_FORCE",
    sourceIp: "203.0.113.7",
  };

  it("validates input", async () => {
    const res = await call("analyst", "post", "/incidents", { ...body, sourceIp: "999.1.1.1" });
    expect(res.status).toBe(400);
  });

  it("refuses a viewer as assignee", async () => {
    const res = await call("analyst", "post", "/incidents", { ...body, assigneeId: ids.viewer });
    expect(res.status).toBe(400);
  });

  it("creates and finds an incident", async () => {
    const res = await call("analyst", "post", "/incidents", body);
    expect(res.status).toBe(201);
    incidentId = res.body.data.incident.id;

    const reference = `INC-${res.body.data.incident.referenceNumber}`;
    const found = await call("viewer", "get", `/incidents?search=${reference}`);
    expect(found.body.data.incidents.map((i) => i.id)).toEqual([incidentId]);
  });

  it("sets and clears resolvedAt with the status", async () => {
    let res = await call("analyst", "patch", `/incidents/${incidentId}`, { status: "RESOLVED" });
    expect(res.body.data.incident.resolvedAt).not.toBeNull();
    res = await call("analyst", "patch", `/incidents/${incidentId}`, { status: "OPEN" });
    expect(res.body.data.incident.resolvedAt).toBeNull();
  });

  it("hides internal notes and activity from viewers", async () => {
    await call("analyst", "post", `/incidents/${incidentId}/comments`, { content: "public" });
    await call("analyst", "post", `/incidents/${incidentId}/comments`, {
      content: "secret",
      kind: "NOTE",
    });
    const asViewer = (await call("viewer", "get", `/incidents/${incidentId}`)).body.data.incident;
    expect(asViewer.comments.map((c) => c.content)).toEqual(["public"]);
    expect(asViewer.activityLogs).toBeUndefined();

    const asAnalyst = (await call("analyst", "get", `/incidents/${incidentId}`)).body.data.incident;
    expect(asAnalyst.comments).toHaveLength(2);
  });

  it("links and unlinks MITRE techniques", async () => {
    const path = `/incidents/${incidentId}/techniques`;
    expect((await call("analyst", "post", path, { techniqueId: "T9999" })).status).toBe(404);
    expect((await call("analyst", "post", path, { techniqueId: "T1566" })).status).toBe(201);
    const found = await call("viewer", "get", "/techniques?search=phish");
    expect(found.body.data.techniques).toHaveLength(1);
    expect((await call("analyst", "delete", `${path}/T1566`)).status).toBe(200);
  });

  it("keeps bookmarks per user", async () => {
    await call("viewer", "put", `/incidents/${incidentId}/bookmark`);
    await call("viewer", "put", `/incidents/${incidentId}/bookmark`);
    const mine = await call("viewer", "get", "/incidents?bookmarked=true");
    const theirs = await call("admin", "get", "/incidents?bookmarked=true");
    expect(mine.body.data.pagination.total).toBe(1);
    expect(theirs.body.data.pagination.total).toBe(0);
  });

  it("lets only admins delete, and hides deleted incidents", async () => {
    expect((await call("analyst", "delete", `/incidents/${incidentId}`)).status).toBe(403);
    expect((await call("admin", "delete", `/incidents/${incidentId}`)).status).toBe(200);
    expect((await call("admin", "get", `/incidents/${incidentId}`)).status).toBe(404);
    const stats = await call("admin", "get", "/dashboard/stats");
    expect(stats.body.data.byStatus).toEqual({});
  });

  it("records an audit trail", async () => {
    const res = await call("admin", "get", "/audit?limit=100");
    const actions = res.body.data.entries.map((e) => e.action);
    expect(actions).toContain("INCIDENT_DELETED");
    expect(actions).toContain("INCIDENT_STATUS_CHANGED");
  });
});

import { prisma } from "../lib/prisma.js";

const person = { select: { id: true, name: true, role: true } };

function createError(message, statusCode) {
  const error = new Error(message);
  error.statusCode = statusCode;
  return error;
}

// Soft-deleted incidents behave as if they do not exist.
async function findIncident(db, id) {
  const incident = await db.incident.findFirst({ where: { id, deletedAt: null } });
  if (!incident) throw createError("Incident not found.", 404);
  return incident;
}

async function checkAssignee(db, assigneeId) {
  if (!assigneeId) return;
  const user = await db.user.findUnique({ where: { id: assigneeId } });
  if (!user || !user.isActive || user.role === "VIEWER") {
    throw createError("Incidents can only be assigned to an active Admin or Analyst.", 400);
  }
}

const log = (db, action, userId, incidentId, details) =>
  db.activityLog.create({ data: { action, userId, incidentId, details } });

export async function listIncidents(userId, filters) {
  const { search, status, severity, type, assignee, bookmarked, page, limit } = filters;
  const reference = /^(?:INC-)?(\d{1,9})$/i.exec(search ?? "");

  const where = {
    deletedAt: null,
    ...(status && { status }),
    ...(severity && { severity }),
    ...(type && { type }),
    ...(assignee && { assigneeId: assignee === "me" ? userId : null }),
    ...(bookmarked && { bookmarks: { some: { userId } } }),
    ...(search && {
      OR: [
        { title: { contains: search, mode: "insensitive" } },
        { affectedAsset: { contains: search, mode: "insensitive" } },
        { sourceIp: { contains: search } },
        { destinationIp: { contains: search } },
        ...(reference ? [{ referenceNumber: Number(reference[1]) }] : []),
      ],
    }),
  };

  const [incidents, total] = await prisma.$transaction([
    prisma.incident.findMany({
      where,
      include: { assignee: person },
      omit: { description: true, remediationNotes: true },
      orderBy: { createdAt: "desc" },
      skip: (page - 1) * limit,
      take: limit,
    }),
    prisma.incident.count({ where }),
  ]);

  return {
    incidents,
    pagination: { page, limit, total, totalPages: Math.ceil(total / limit) },
  };
}

// Viewers do not see internal notes or the activity trail.
export async function getIncident(user, id) {
  const isStaff = user.role !== "VIEWER";

  const incident = await prisma.incident.findFirst({
    where: { id, deletedAt: null },
    include: {
      reporter: person,
      assignee: person,
      comments: {
        where: isStaff ? {} : { kind: "COMMENT" },
        include: { author: person },
        orderBy: { createdAt: "asc" },
      },
      techniques: {
        include: { technique: { select: { id: true, name: true, url: true, tactics: true } } },
        orderBy: { techniqueId: "asc" },
      },
      activityLogs: isStaff
        ? { include: { user: person }, orderBy: { createdAt: "desc" }, take: 50 }
        : false,
      bookmarks: { where: { userId: user.id }, select: { id: true } },
    },
  });

  if (!incident) throw createError("Incident not found.", 404);

  const { bookmarks, techniques, ...rest } = incident;
  return {
    ...rest,
    bookmarked: bookmarks.length > 0,
    techniques: techniques.map((link) => link.technique),
  };
}

export async function createIncident(userId, data) {
  return prisma.$transaction(async (tx) => {
    await checkAssignee(tx, data.assigneeId);
    const incident = await tx.incident.create({ data: { ...data, reporterId: userId } });
    await log(tx, "INCIDENT_CREATED", userId, incident.id, { title: incident.title });
    return incident;
  });
}

export async function updateIncident(userId, id, data) {
  return prisma.$transaction(async (tx) => {
    const current = await findIncident(tx, id);
    const changed = Object.keys(data).filter((key) => data[key] !== current[key]);
    if (changed.length === 0) return current;

    if (changed.includes("assigneeId")) await checkAssignee(tx, data.assigneeId);

    const statusChanged = changed.includes("status");
    const incident = await tx.incident.update({
      where: { id },
      data: {
        ...data,
        ...(statusChanged && {
          resolvedAt: data.status === "RESOLVED" ? new Date() : null,
        }),
      },
    });

    if (statusChanged) {
      await log(tx, "INCIDENT_STATUS_CHANGED", userId, id, {
        from: current.status,
        to: data.status,
      });
    }
    if (changed.includes("assigneeId")) {
      await log(tx, "INCIDENT_ASSIGNED", userId, id, { assigneeId: data.assigneeId });
    }
    const others = changed.filter((key) => key !== "status" && key !== "assigneeId");
    if (others.length) {
      await log(tx, "INCIDENT_UPDATED", userId, id, { fields: others });
    }

    return incident;
  });
}

export async function deleteIncident(userId, id) {
  await prisma.$transaction(async (tx) => {
    const incident = await findIncident(tx, id);
    await tx.incident.update({ where: { id }, data: { deletedAt: new Date() } });
    await log(tx, "INCIDENT_DELETED", userId, id, { title: incident.title });
  });
}

export async function addComment(userId, incidentId, data) {
  return prisma.$transaction(async (tx) => {
    await findIncident(tx, incidentId);
    const comment = await tx.incidentComment.create({
      data: { ...data, incidentId, authorId: userId },
      include: { author: person },
    });
    const action = data.kind === "NOTE" ? "NOTE_ADDED" : "COMMENT_ADDED";
    await log(tx, action, userId, incidentId);
    return comment;
  });
}

export async function setBookmark(userId, incidentId, bookmarked) {
  await prisma.$transaction(async (tx) => {
    await findIncident(tx, incidentId);
    const { count } = bookmarked
      ? await tx.bookmark.createMany({ data: { userId, incidentId }, skipDuplicates: true })
      : await tx.bookmark.deleteMany({ where: { userId, incidentId } });
    if (count) {
      await log(tx, bookmarked ? "BOOKMARK_ADDED" : "BOOKMARK_REMOVED", userId, incidentId);
    }
  });
}

export async function linkTechnique(userId, incidentId, techniqueId) {
  await prisma.$transaction(async (tx) => {
    await findIncident(tx, incidentId);
    const technique = await tx.mitreTechnique.findUnique({ where: { id: techniqueId } });
    if (!technique) throw createError("MITRE technique not found.", 404);

    const { count } = await tx.incidentTechnique.createMany({
      data: { incidentId, techniqueId },
      skipDuplicates: true,
    });
    if (count) {
      await log(tx, "MITRE_TECHNIQUE_LINKED", userId, incidentId, { techniqueId });
    }
  });
}

export async function unlinkTechnique(userId, incidentId, techniqueId) {
  await prisma.$transaction(async (tx) => {
    await findIncident(tx, incidentId);
    const { count } = await tx.incidentTechnique.deleteMany({
      where: { incidentId, techniqueId },
    });
    if (!count) throw createError("Technique is not linked to this incident.", 404);
    await log(tx, "MITRE_TECHNIQUE_UNLINKED", userId, incidentId, { techniqueId });
  });
}

export function searchTechniques({ search }) {
  return prisma.mitreTechnique.findMany({
    where: {
      OR: [
        { id: { startsWith: search.toUpperCase() } },
        { name: { contains: search, mode: "insensitive" } },
      ],
    },
    select: { id: true, name: true },
    orderBy: { id: "asc" },
    take: 20,
  });
}

export function listAssignees() {
  return prisma.user.findMany({
    where: { isActive: true, role: { in: ["ADMIN", "ANALYST"] } },
    select: { id: true, name: true, role: true },
    orderBy: { name: "asc" },
  });
}

export async function getStats(userId) {
  const live = { deletedAt: null };
  const unresolved = { ...live, status: { not: "RESOLVED" } };
  const group = (field, where) =>
    prisma.incident.groupBy({ by: [field], where, _count: { _all: true } });
  const toObject = (rows, field) =>
    Object.fromEntries(rows.map((row) => [row[field], row._count._all]));

  const [byStatus, openBySeverity, byType, assignedToMe, unassigned] = await Promise.all([
    group("status", live),
    group("severity", unresolved),
    group("type", live),
    prisma.incident.count({ where: { ...unresolved, assigneeId: userId } }),
    prisma.incident.count({ where: { ...unresolved, assigneeId: null } }),
  ]);

  return {
    byStatus: toObject(byStatus, "status"),
    openBySeverity: toObject(openBySeverity, "severity"),
    byType: toObject(byType, "type"),
    assignedToMe,
    unassigned,
  };
}

export async function listActivity({ page, limit }) {
  const [entries, total] = await prisma.$transaction([
    prisma.activityLog.findMany({
      include: {
        user: person,
        incident: { select: { id: true, referenceNumber: true, deletedAt: true } },
      },
      orderBy: { createdAt: "desc" },
      skip: (page - 1) * limit,
      take: limit,
    }),
    prisma.activityLog.count(),
  ]);

  return {
    entries,
    pagination: { page, limit, total, totalPages: Math.ceil(total / limit) },
  };
}

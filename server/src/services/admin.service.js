import { prisma } from "../lib/prisma.js";

const userSelect = {
  id: true,
  name: true,
  email: true,
  role: true,
  isActive: true,
  jobTitle: true,
  department: true,
  createdAt: true,
  updatedAt: true,
};

function createError(message, statusCode) {
  const error = new Error(message);
  error.statusCode = statusCode;
  return error;
}

// List, search, filter and paginate users
export async function listUsers(filters) {
  const { search, role, isActive, page, limit } = filters;

  const where = {
    ...(role && { role }),
    ...(isActive !== undefined && {
      isActive: isActive === "true",
    }),
    ...(search && {
      OR: [
        { name: { contains: search, mode: "insensitive" } },
        { email: { contains: search, mode: "insensitive" } },
      ],
    }),
  };

  const [users, total] = await prisma.$transaction([
    prisma.user.findMany({
      where,
      select: userSelect,
      orderBy: { createdAt: "desc" },
      skip: (page - 1) * limit,
      take: limit,
    }),
    prisma.user.count({ where }),
  ]);

  return {
    users,
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit),
    },
  };
}

// Change a user's role
export async function updateUserRole(adminId, targetId, newRole) {
  if (adminId === targetId) {
    throw createError("You cannot change your own role.", 400);
  }

  return prisma.$transaction(
    async (tx) => {
      const target = await tx.user.findUnique({
        where: { id: targetId },
      });

      if (!target) {
        throw createError("User not found.", 404);
      }

      if (target.role === newRole) {
        throw createError("User already has this role.", 400);
      }

      if (
        target.role === "ADMIN" &&
        newRole !== "ADMIN" &&
        target.isActive
      ) {
        const activeAdmins = await tx.user.count({
          where: { role: "ADMIN", isActive: true },
        });

        if (activeAdmins <= 1) {
          throw createError(
            "You cannot demote the last active Admin.",
            409
          );
        }
      }

      const updatedUser = await tx.user.update({
        where: { id: targetId },
        data: { role: newRole },
        select: userSelect,
      });

      await tx.activityLog.create({
        data: {
          action: "ROLE_CHANGED",
          userId: adminId,
          details: {
            targetUserId: targetId,
            targetEmail: target.email,
            previousRole: target.role,
            newRole,
          },
        },
      });

      return updatedUser;
    },
    { isolationLevel: "Serializable" }
  );
}

// Activate or deactivate a user account
export async function updateUserStatus(adminId, targetId, isActive) {
  if (adminId === targetId) {
    throw createError(
      "You cannot change your own account status.",
      400
    );
  }

  return prisma.$transaction(
    async (tx) => {
      const target = await tx.user.findUnique({
        where: { id: targetId },
      });

      if (!target) {
        throw createError("User not found.", 404);
      }

      if (target.isActive === isActive) {
        throw createError(
          `User is already ${isActive ? "active" : "inactive"}.`,
          400
        );
      }

      if (
        target.role === "ADMIN" &&
        target.isActive &&
        !isActive
      ) {
        const activeAdmins = await tx.user.count({
          where: { role: "ADMIN", isActive: true },
        });

        if (activeAdmins <= 1) {
          throw createError(
            "You cannot deactivate the last active Admin.",
            409
          );
        }
      }

      const updatedUser = await tx.user.update({
        where: { id: targetId },
        data: { isActive },
        select: userSelect,
      });

      await tx.activityLog.create({
        data: {
          action: "USER_UPDATED",
          userId: adminId,
          details: {
            targetUserId: targetId,
            targetEmail: target.email,
            previousStatus: target.isActive,
            newStatus: isActive,
          },
        },
      });

      return updatedUser;
    },
    { isolationLevel: "Serializable" }
  );
}

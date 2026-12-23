
import bcrypt from "bcryptjs";
import { prisma } from "../lib/prisma.js";
import { generateToken } from "../utils/jwt.js";

const SALT_ROUNDS = 12;

function sanitizeUser(user) {
  const { passwordHash, ...safeUser } = user;
  return safeUser;
}

export async function registerUser(data) {
  const passwordHash = await bcrypt.hash(
    data.password,
    SALT_ROUNDS
  );

  try {
    const user = await prisma.user.create({
      data: {
        name: data.name,
        email: data.email,
        passwordHash,
        // Role defaults to VIEWER in the database.
      },
    });

    await prisma.activityLog.create({
      data: { action: "USER_REGISTERED", userId: user.id },
    });

    return {
      user: sanitizeUser(user),
      token: generateToken(user),
    };
  } catch (error) {
    if (error.code === "P2002") {
      const conflict = new Error("An account with this email already exists.");
      conflict.statusCode = 409;
      throw conflict;
    }

    throw error;
  }
}

export async function loginUser(data) {
  const user = await prisma.user.findUnique({
    where: {
      email: data.email,
    },
  });

  if (!user || !user.isActive) {
    const error = new Error("Invalid email or password.");
    error.statusCode = 401;
    throw error;
  }

  const passwordMatches = await bcrypt.compare(
    data.password,
    user.passwordHash
  );

  if (!passwordMatches) {
    const error = new Error("Invalid email or password.");
    error.statusCode = 401;
    throw error;
  }

  await prisma.activityLog.create({
    data: { action: "USER_LOGIN", userId: user.id },
  });

  return {
    user: sanitizeUser(user),
    token: generateToken(user),
  };
}

export async function getUserProfile(userId) {
  return prisma.user.findUnique({
    where: { id: userId },
    select: {
      id: true,
      name: true,
      email: true,
      role: true,
      isActive: true,
      avatarUrl: true,
      jobTitle: true,
      department: true,
      createdAt: true,
      updatedAt: true,
    },
  });
}

export async function updateUserProfile(userId, data) {
  return prisma.user.update({
    where: { id: userId },
    data,
    select: {
      id: true,
      name: true,
      email: true,
      role: true,
      isActive: true,
      avatarUrl: true,
      jobTitle: true,
      department: true,
      createdAt: true,
      updatedAt: true,
    },
  });
}

export async function updateUserCredentials(userId, { currentPassword, email, newPassword }) {
  const user = await prisma.user.findUnique({ where: { id: userId } });

  // 400 rather than 401, which would sign the user out of the app.
  if (!(await bcrypt.compare(currentPassword, user.passwordHash))) {
    const error = new Error("Current password is incorrect.");
    error.statusCode = 400;
    throw error;
  }

  try {
    const updated = await prisma.user.update({
      where: { id: userId },
      data: {
        ...(email && { email }),
        ...(newPassword && { passwordHash: await bcrypt.hash(newPassword, SALT_ROUNDS) }),
      },
    });

    await prisma.activityLog.create({
      data: { action: "USER_UPDATED", userId },
    });

    return sanitizeUser(updated);
  } catch (error) {
    if (error.code === "P2002") {
      const conflict = new Error("An account with this email already exists.");
      conflict.statusCode = 409;
      throw conflict;
    }

    throw error;
  }
}

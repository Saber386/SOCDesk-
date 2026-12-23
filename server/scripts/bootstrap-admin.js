
import "dotenv/config";

import { prisma } from "../src/lib/prisma.js";

const email = process.argv[2]?.trim().toLowerCase();

if (!email) {
  console.error("Usage: npm run admin:bootstrap -- user@example.com");
  process.exitCode = 1;
} else {
  try {
    await prisma.$transaction(
      async (tx) => {
        const existingAdmin = await tx.user.findFirst({
          where: { role: "ADMIN" },
          select: { id: true },
        });

        if (existingAdmin) {
          throw new Error(
            "An Admin already exists. Bootstrap is disabled."
          );
        }

        const user = await tx.user.findUnique({
          where: { email },
        });

        if (!user) {
          throw new Error(
            `No registered user found with email: ${email}`
          );
        }

        if (!user.isActive) {
          throw new Error("Cannot promote an inactive account.");
        }

        if (user.role === "ADMIN") {
          throw new Error("This account is already an Admin.");
        }

        await tx.user.update({
          where: { id: user.id },
          data: { role: "ADMIN" },
        });

        await tx.activityLog.create({
          data: {
            action: "ROLE_CHANGED",
            userId: user.id,
            details: {
              fromRole: user.role,
              toRole: "ADMIN",
              method: "INITIAL_ADMIN_BOOTSTRAP",
              email: user.email,
            },
          },
        });

        console.log(`Successfully promoted ${email} to ADMIN.`);
      },
      {
        isolationLevel: "Serializable",
      }
    );
  } catch (error) {
    console.error("Admin bootstrap failed:", error.message);
    process.exitCode = 1;
  } finally {
    await prisma.$disconnect();
  }
}

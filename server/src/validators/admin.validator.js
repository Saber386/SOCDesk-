import { z } from "zod";

// Validation for listing and searching users
export const listUsersSchema = z.object({
  search: z.string().trim().max(100).optional(),

  role: z.enum(["ADMIN", "ANALYST", "VIEWER"]).optional(),

  isActive: z.enum(["true", "false"]).optional(),

  page: z.coerce.number().int().min(1).default(1),

  limit: z.coerce.number().int().min(1).max(100).default(20),
});

// Validation for reading the system logs
export const listLogsSchema = z.object({
  search: z.string().trim().max(100).optional(),

  priority: z.enum(["err", "warning", "info"]).optional(),

  limit: z.coerce.number().int().min(1).max(1000).default(200),
});

// Validation for changing a user's role
export const updateRoleSchema = z.object({
  role: z.enum(["ADMIN", "ANALYST", "VIEWER"]),
}).strict();

// Validation for activating or deactivating an account
export const updateStatusSchema = z.object({
  isActive: z.boolean(),
}).strict();

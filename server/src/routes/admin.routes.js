import { Router } from "express";

import {
  getUsers,
  changeUserRole,
  changeUserStatus,
} from "../controllers/admin.controller.js";
import { readLogs } from "../services/log.service.js";

import { authenticate } from "../middleware/authenticate.js";
import { authorize } from "../middleware/authorize.js";
import { validate } from "../middleware/validate.js";
import { validateQuery } from "../middleware/validateQuery.js";

import {
  listUsersSchema,
  listLogsSchema,
  updateRoleSchema,
  updateStatusSchema,
} from "../validators/admin.validator.js";

const router = Router();

// Every route below requires an authenticated Admin
router.use(authenticate);
router.use(authorize("ADMIN"));

// List and search users
router.get(
  "/users",
  validateQuery(listUsersSchema),
  getUsers
);

// System logs of this machine
router.get(
  "/logs",
  validateQuery(listLogsSchema),
  async (req, res) => {
    const entries = await readLogs(req.validatedQuery);
    res.json({ success: true, data: { entries } });
  }
);

// Change user role
router.patch(
  "/users/:id/role",
  validate(updateRoleSchema),
  changeUserRole
);

// Activate or deactivate a user
router.patch(
  "/users/:id/status",
  validate(updateStatusSchema),
  changeUserStatus
);

export default router;

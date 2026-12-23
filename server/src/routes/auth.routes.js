
import { Router } from "express";

import {
  register,
  login,
  getMe,
  updateProfile,
  updateCredentials,
} from "../controllers/auth.controller.js";

import { validate } from "../middleware/validate.js";
import { authenticate } from "../middleware/authenticate.js";

import {
  registerSchema,
  loginSchema,
  updateProfileSchema,
  updateCredentialsSchema,
} from "../validators/auth.validator.js";

const router = Router();

router.post("/register", validate(registerSchema), register);
router.post("/login", validate(loginSchema), login);

router.get("/me", authenticate, getMe);

router.patch(
  "/profile",
  authenticate,
  validate(updateProfileSchema),
  updateProfile
);

router.patch(
  "/credentials",
  authenticate,
  validate(updateCredentialsSchema),
  updateCredentials
);

export default router;

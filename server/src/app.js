import authRoutes from "./routes/auth.routes.js";
import adminRoutes from "./routes/admin.routes.js";
import incidentRoutes from "./routes/incident.routes.js";
import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import express from "express";
import cors from "cors";
import helmet from "helmet";
import rateLimit from "express-rate-limit";

import {
  notFoundHandler,
  errorHandler,
} from "./middleware/errorHandler.js";

const app = express();

// SOCDesk is served over plain HTTP on localhost, so do not force HTTPS.
app.use(
  helmet({
    hsts: false,
    contentSecurityPolicy: { directives: { upgradeInsecureRequests: null } },
  })
);

app.use(
  cors({
    origin: process.env.CLIENT_URL || "http://localhost:5173",
    credentials: true,
  })
);

// A general limit for normal use, and a strict one against password guessing.
const limiter = (limit, options) =>
  rateLimit({
    windowMs: 15 * 60 * 1000,
    limit,
    standardHeaders: "draft-8",
    legacyHeaders: false,
    skip: () => process.env.NODE_ENV === "test",
    ...options,
  });

app.use("/api", limiter(1000));
app.use(["/api/auth/login", "/api/auth/register", "/api/auth/credentials"], limiter(20, { skipSuccessfulRequests: true }));

app.use(express.json({ limit: "1mb" }));
app.use(express.urlencoded({ extended: true }));

app.get("/api/health", (req, res) => {
  res.status(200).json({
    success: true,
    message: "SOCDesk API is running",
    timestamp: new Date().toISOString(),
  });
});

// Authentication routes
app.use("/api/auth", authRoutes);
app.use("/api/admin", adminRoutes);
app.use("/api", incidentRoutes);

// A built frontend (as in the Docker image) is served from here too.
const clientDir = fileURLToPath(new URL("../../client/dist", import.meta.url));

if (existsSync(clientDir)) {
  app.use(express.static(clientDir));
  // Page addresses such as /incidents are handled by the frontend.
  app.get(/^(?!\/api\/)/, (req, res) => res.sendFile("index.html", { root: clientDir }));
}

// 404 and centralized error handling
app.use(notFoundHandler);
app.use(errorHandler);

export default app;

import { Router } from "express";

import * as controller from "../controllers/incident.controller.js";
import { authenticate } from "../middleware/authenticate.js";
import { authorize } from "../middleware/authorize.js";
import { validate } from "../middleware/validate.js";
import { validateQuery } from "../middleware/validateQuery.js";
import * as schema from "../validators/incident.validator.js";

const router = Router();
const staff = authorize("ADMIN", "ANALYST");
const admin = authorize("ADMIN");

router.use(["/dashboard", "/techniques", "/assignees", "/audit", "/incidents"], authenticate);

router.get("/dashboard/stats", controller.stats);
router.get("/techniques", validateQuery(schema.techniqueQuerySchema), controller.techniques);
router.get("/assignees", staff, controller.assignees);
router.get("/audit", admin, validateQuery(schema.auditQuerySchema), controller.activity);

router.get("/incidents", validateQuery(schema.listIncidentsSchema), controller.list);
router.post("/incidents", staff, validate(schema.createIncidentSchema), controller.create);
router.get("/incidents/:id", controller.show);
router.patch("/incidents/:id", staff, validate(schema.updateIncidentSchema), controller.update);
router.delete("/incidents/:id", admin, controller.remove);

router.post("/incidents/:id/comments", staff, validate(schema.commentSchema), controller.comment);
router.put("/incidents/:id/bookmark", controller.bookmark(true));
router.delete("/incidents/:id/bookmark", controller.bookmark(false));
router.post("/incidents/:id/techniques", staff, validate(schema.linkTechniqueSchema), controller.link);
router.delete("/incidents/:id/techniques/:techniqueId", staff, controller.unlink);

export default router;

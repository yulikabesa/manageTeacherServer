import express from "express";
import { auth } from "../middleware/auth.ts";
import { requireRole } from "../middleware/requireRole.ts";
import { RoleRequestController } from "../controllers/roleRequestController.ts";
const router = express.Router();
router.use(auth);

// POST create new role request (TEACHER or COMMANDER)
router.post(
  "/",
  requireRole("STAFF"),
  RoleRequestController.createRequest,
);

// GET role requests
// usage: /api/role-requests?status=PENDING
router.get(
  "/",
  requireRole("COMMANDER", "SYSTEM_ADMIN"),
  RoleRequestController.getRequests,
);

// PATCH answer (approve or reject) a request
router.patch(
  "/:id/review",
  requireRole("COMMANDER", "SYSTEM_ADMIN"),
  RoleRequestController.reviewRequest,
);

export default router;

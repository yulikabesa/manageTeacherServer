import express from "express";
import { auth } from "../middleware/auth.ts";
import { requireRole } from "../middleware/requireRole.ts";
import { TeacherController } from "../controllers/teachersController.ts";
const router = express.Router();
router.use(auth);

// POST create new teacher application
router.post(
  "/teacherApplications",
  requireRole("STAFF"),
  TeacherController.createTeacherApplication,
);

// get Applications
// usage: /teacher-applications?status=PENDING
router.get(
  "/teacherApplications",
  requireRole("COMMANDER", "SYSTEM_ADMIN"),
  TeacherController.getApplications,
);

// PATCH answer (approve or reject) application
router.patch(
  "/teacherApplications/:id/review",
  requireRole("COMMANDER", "SYSTEM_ADMIN"),
  TeacherController.answerApplication,
);

export default router;

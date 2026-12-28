import express from "express";
import { auth } from "../middleware/auth.ts";
import { requireRole } from "../middleware/requireRole.ts";
import { GroupController } from "../controllers/groupController.ts";
const router = express.Router();

// GET active teacher groups
// No auth: the registration page needs it before the user has an account
router.get("/", GroupController.getActiveGroups);

// POST create a new teacher group
// body: { group_name, description? }
router.post(
  "/",
  auth,
  requireRole("SYSTEM_ADMIN"),
  GroupController.createGroup,
);

// POST make a commander responsible for a group
// body: { commander_user_id, access_level? }
router.post(
  "/:groupId/commanders",
  auth,
  requireRole("SYSTEM_ADMIN"),
  GroupController.assignCommander,
);

export default router;

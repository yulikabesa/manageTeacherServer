import express from "express";
import { auth } from "../middleware/auth.ts";
import { requireRole } from "../middleware/requireRole.ts";
import { TagController } from "../controllers/tagController.ts";
const router = express.Router();

router.use(auth);

// GET all tags
router.get("/", TagController.getTags);

// POST create a new tag
// body: { tag_name, tag_category? }
router.post("/", requireRole("SYSTEM_ADMIN", "COMMANDER"), TagController.createTag);

export default router;

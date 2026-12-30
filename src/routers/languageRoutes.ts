import express from "express";
import { auth } from "../middleware/auth.ts";
import { LanguageController } from "../controllers/languageController.ts";
const router = express.Router();

// GET all languages
router.get("/", auth, LanguageController.getLanguages);

export default router;

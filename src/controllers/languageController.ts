import type { Request, Response } from "express";
import { StatusCodes } from "http-status-codes";
import { LanguageService } from "../services/languageService";

export class LanguageController {
  // GET all languages
  static async getLanguages(req: Request, res: Response): Promise<void> {
    try {
      const languages = await LanguageService.getLanguages();
      res.status(StatusCodes.OK).json({ success: true, languages });
    } catch (error) {
      console.error("failed to fetch languages:", error);
      res.status(StatusCodes.INTERNAL_SERVER_ERROR).json({
        success: false,
        message: "Failed to fetch languages",
      });
    }
  }
}

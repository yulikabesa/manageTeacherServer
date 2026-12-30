import type { Request, Response } from "express";
import { StatusCodes } from "http-status-codes";
import { TagService, TAG_CATEGORIES } from "../services/tagService";

export class TagController {
  // GET all tags
  static async getTags(req: Request, res: Response): Promise<void> {
    try {
      const tags = await TagService.getTags();
      res.status(StatusCodes.OK).json({ success: true, tags });
    } catch (error) {
      console.error("failed to fetch tags:", error);
      res.status(StatusCodes.INTERNAL_SERVER_ERROR).json({
        success: false,
        message: "Failed to fetch tags",
      });
    }
  }

  // POST create a new tag (System Admin only)
  // body: { tag_name, tag_category? (GENERAL / SUBJECT / LANGUAGE / OTHER, default GENERAL) }
  static async createTag(req: Request, res: Response): Promise<void> {
    const { tag_name, tag_category = "GENERAL" } = req.body ?? {};

    if (
      typeof tag_name !== "string" ||
      !tag_name.trim() ||
      tag_name.trim().length > 50
    ) {
      res.status(StatusCodes.BAD_REQUEST).json({
        success: false,
        message: "tag_name is required (up to 50 characters)",
      });
      return;
    }
    if (!TAG_CATEGORIES.includes(tag_category)) {
      res.status(StatusCodes.BAD_REQUEST).json({
        success: false,
        message: `tag_category must be one of: ${TAG_CATEGORIES.join(", ")}`,
      });
      return;
    }

    try {
      const tag = await TagService.createTag(tag_name.trim(), tag_category);
      res.status(StatusCodes.CREATED).json({ success: true, tag });
    } catch (error: any) {
      const message = error.cause?.message ?? error.message ?? "";
      // tag_name is UNIQUE
      if (message.includes("Violation of UNIQUE")) {
        res.status(StatusCodes.CONFLICT).json({
          success: false,
          message: "A tag with this name already exists",
        });
        return;
      }
      console.error("failed to create tag:", error);
      res.status(StatusCodes.INTERNAL_SERVER_ERROR).json({
        success: false,
        message: "Failed to create tag",
      });
    }
  }
}

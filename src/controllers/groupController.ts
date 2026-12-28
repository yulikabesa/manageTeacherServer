import type { Request, Response } from "express";
import { StatusCodes } from "http-status-codes";
import { GroupService } from "../services/groupService";
import { UserService } from "../services/userService";

export class GroupController {
  // GET active teacher groups - for the dropdown in registration
  static async getActiveGroups(req: Request, res: Response): Promise<void> {
    try {
      const groups = await GroupService.getActiveGroups();
      res.status(StatusCodes.OK).json({ success: true, groups });
    } catch (error) {
      console.error("failed to fetch groups:", error);
      res.status(StatusCodes.INTERNAL_SERVER_ERROR).json({
        success: false,
        message: "Failed to fetch groups",
      });
    }
  }

  // POST create a new teacher group (System Admin only)
  // body: { group_name, description? }
  static async createGroup(req: Request, res: Response): Promise<void> {
    const adminId = req.user!.user_id;
    const { group_name, description } = req.body ?? {};

    if (
      typeof group_name !== "string" ||
      !group_name.trim() ||
      group_name.trim().length > 150
    ) {
      res.status(StatusCodes.BAD_REQUEST).json({
        success: false,
        message: "group_name is required (up to 150 characters)",
      });
      return;
    }
    if (
      description !== undefined &&
      description !== null &&
      (typeof description !== "string" || description.length > 500)
    ) {
      res.status(StatusCodes.BAD_REQUEST).json({
        success: false,
        message: "description must be text of up to 500 characters",
      });
      return;
    }

    try {
      const group = await GroupService.createGroup(
        group_name.trim(),
        description?.trim() || null,
        adminId,
      );
      res.status(StatusCodes.CREATED).json({ success: true, group });
    } catch (error: any) {
      const message = error.cause?.message ?? error.message ?? "";
      // group_name is UNIQUE
      if (message.includes("Violation of UNIQUE")) {
        res.status(StatusCodes.CONFLICT).json({
          success: false,
          message: "A group with this name already exists",
        });
        return;
      }
      console.error("failed to create group:", error);
      res.status(StatusCodes.INTERNAL_SERVER_ERROR).json({
        success: false,
        message: "Failed to create group",
      });
    }
  }

  // POST make a commander responsible for a group (System Admin only)
  // body: { commander_user_id, access_level? (MANAGER / DELEGATE, default MANAGER) }
  static async assignCommander(req: Request, res: Response): Promise<void> {
    const adminId = req.user!.user_id;
    const groupId = Number(req.params.groupId);
    const { commander_user_id, access_level = "MANAGER" } = req.body ?? {};

    if (!Number.isInteger(groupId) || groupId <= 0) {
      res
        .status(StatusCodes.BAD_REQUEST)
        .json({ success: false, message: "Invalid group ID" });
      return;
    }
    if (!Number.isInteger(commander_user_id) || commander_user_id <= 0) {
      res.status(StatusCodes.BAD_REQUEST).json({
        success: false,
        message: "commander_user_id must be a valid user ID",
      });
      return;
    }
    if (!["MANAGER", "DELEGATE"].includes(access_level)) {
      res.status(StatusCodes.BAD_REQUEST).json({
        success: false,
        message: "access_level must be MANAGER or DELEGATE",
      });
      return;
    }

    try {
      const group = await GroupService.getGroupById(groupId);
      if (!group) {
        res
          .status(StatusCodes.NOT_FOUND)
          .json({ success: false, message: "Group not found" });
        return;
      }

      // Only users with the COMMANDER role can be in charge of a group
      const role = await UserService.getUserRole(commander_user_id);
      if (role?.roleCode !== "COMMANDER") {
        res.status(StatusCodes.BAD_REQUEST).json({
          success: false,
          message: "This user is not a commander",
        });
        return;
      }

      if (await GroupService.isGroupCommander(groupId, commander_user_id)) {
        res.status(StatusCodes.CONFLICT).json({
          success: false,
          message: "This commander is already assigned to this group",
        });
        return;
      }

      const assignment = await GroupService.assignCommander(
        groupId,
        commander_user_id,
        access_level,
        adminId,
      );
      res.status(StatusCodes.CREATED).json({ success: true, assignment });
    } catch (error) {
      console.error("failed to assign commander:", error);
      res.status(StatusCodes.INTERNAL_SERVER_ERROR).json({
        success: false,
        message: "Failed to assign commander to group",
      });
    }
  }
}

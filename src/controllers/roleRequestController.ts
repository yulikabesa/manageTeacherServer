import type { Request, Response } from "express";
import { StatusCodes } from "http-status-codes";
import {
  RoleRequestService,
  type ReviewStatus,
  type RequestedRole,
} from "../services/roleRequestService";
import { UserService } from "../services/userService";

export class RoleRequestController {
  // POST create new role request (TEACHER or COMMANDER)
  static async createRequest(
    req: Request,
    res: Response,
  ): Promise<void> {
    const userId = req.user!.user_id;
    const { requested_role, requested_group_id } = (req.body ?? {}) as {
      requested_role: RequestedRole;
      requested_group_id?: number;
    };

    if (!["TEACHER", "COMMANDER"].includes(requested_role)) {
      res.status(StatusCodes.BAD_REQUEST).json({
        success: false,
        message: "requested_role must be TEACHER or COMMANDER",
      });
      return;
    }

    try {
      // TEACHER needs an existing active group, COMMANDER gets no group
      const groupError = await RoleRequestService.checkGroupForRole(
        requested_role,
        requested_group_id,
      );
      if (groupError) {
        res
          .status(StatusCodes.BAD_REQUEST)
          .json({ success: false, message: groupError });
        return;
      }

      // Check for an open request, or an approved one for this role
      const existingRequest = await RoleRequestService.findActiveRequest(
        userId,
        requested_role,
      );

      if (existingRequest) {
        res.status(StatusCodes.CONFLICT).json({
          success: false,
          message:
            existingRequest.status === "APPROVED"
              ? `Your ${requested_role} request was already approved.`
              : `You already have a pending ${existingRequest.requested_role} request.`,
        });
        return;
      }

      const roleRequest = await RoleRequestService.createRequest(
        userId,
        requested_role,
        requested_role === "TEACHER" ? requested_group_id! : null,
      );

      res.status(StatusCodes.CREATED).json({
        success: true,
        message: "Request submitted",
        roleRequest,
      });
    } catch (error) {
      console.error("request wasnt submitted:", error);
      res.status(StatusCodes.INTERNAL_SERVER_ERROR).json({
        success: false,
        message: "Failed to submit request",
      });
    }
  }

  // GET role requests, the logged-in commander/admin is allowed to see
  static async getRequests(req: Request, res: Response): Promise<void> {
    try {
      const viewerId = req.user!.user_id;
      const viewerRole = await UserService.getUserRole(viewerId);
      const isAdmin = viewerRole?.roleCode === "SYSTEM_ADMIN";

      const requests = await RoleRequestService.getRequests(
        viewerId,
        isAdmin,
      );
      res.status(StatusCodes.OK).json({
        success: true,
        requests,
      });
    } catch (error) {
      console.error("failed to fetch requests:", error);
      res.status(StatusCodes.INTERNAL_SERVER_ERROR).json({
        success: false,
        message: "Failed to fetch requests",
      });
    }
  }

  // PATCH approve/reject role request
  // also creates profile and תנאי העסקה rows in dbs
  // TODO: add details to teacher profile
  static async reviewRequest(req: Request, res: Response): Promise<void> {
    try {
      const requestId = Number(req.params.id);
      const adminId = req.user!.user_id;
      const { status, review_note } = (req.body ?? {}) as {
        status: ReviewStatus;
        review_note?: string;
      };

      if (!Number.isInteger(requestId) || requestId <= 0) {
        res.status(StatusCodes.BAD_REQUEST).json({
          success: false,
          message: "Invalid request ID",
        });
        return;
      }
      if (!["APPROVED", "REJECTED"].includes(status)) {
        res.status(StatusCodes.BAD_REQUEST).json({
          success: false,
          message: "Status must be APPROVED or REJECTED",
        });
        return;
      }
      // Update only pending requests
      const roleRequest =
        await RoleRequestService.findPendingRequest(requestId);

      if (!roleRequest) {
        res.status(StatusCodes.NOT_FOUND).json({
          success: false,
          message: "Request not found or already reviewed",
        });
        return;
      }

      // A teacher request can only be reviewed by a commander of that group
      const reviewerRole = await UserService.getUserRole(adminId);
      const canReview = await RoleRequestService.canReview(
        roleRequest,
        adminId,
        reviewerRole?.roleCode === "SYSTEM_ADMIN",
      );
      if (!canReview) {
        res.status(StatusCodes.FORBIDDEN).json({
          success: false,
          message: "Only a commander of this group can review this request",
        });
        return;
      }

      await RoleRequestService.reviewRequest(
        roleRequest,
        status,
        review_note,
        adminId,
      );

      res.status(StatusCodes.OK).json({
        success: true,
        message: `Request ${status.toLowerCase()} successfully`,
      });
    } catch (error) {
      console.error("Failed to review request:", error);
      res.status(StatusCodes.INTERNAL_SERVER_ERROR).json({
        success: false,
        message: "Failed to review request",
      });
    }
  }
}

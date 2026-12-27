import type { Request, Response } from "express";
import { StatusCodes } from "http-status-codes";
import {
  TeacherService,
  type ReviewStatus,
} from "../services/teacherService";

export class TeacherController {
  // POST create new teacher application
  static async createTeacherApplication(
    req: Request,
    res: Response,
  ): Promise<void> {
    const userId = req.user!.user_id;

    try {
      // Check for an existing application that isn't rejected
      const existingApplication =
        await TeacherService.findActiveApplication(userId);

      if (existingApplication) {
        res.status(StatusCodes.CONFLICT).json({
          success: false,
          message:
            existingApplication.status === "APPROVED"
              ? "You are already an approved teacher."
              : "You already have a pending teacher application.",
        });
        return;
      }

      const application = await TeacherService.createApplication(userId);

      res.status(StatusCodes.CREATED).json({
        success: true,
        message: "Application submitted",
        application,
      });
    } catch (error) {
      console.error("application wasnt submitted:", error);
      res.status(StatusCodes.INTERNAL_SERVER_ERROR).json({
        success: false,
        message: "Failed to submit application",
      });
    }
  }

  // GET pending teacher applications
  static async getApplications(req: Request, res: Response): Promise<void> {
    try {
      const applications = await TeacherService.getApplications();
      res.status(StatusCodes.OK).json({
        success: true,
        applications,
      });
    } catch (error) {
      console.error("failed to fetch applications:", error);
      res.status(StatusCodes.INTERNAL_SERVER_ERROR).json({
        success: false,
        message: "Failed to fetch applications",
      });
    }
  }

  // PATCH approve/reject teacher application
  // also creates profile and תנאי העסקה rows in dbs
  // TODO: add details to teacher profile
  static async answerApplication(req: Request, res: Response): Promise<void> {
    try {
      const applicationId = Number(req.params.id);
      const adminId = req.user!.user_id;
      const { status, review_notes } = (req.body ?? {}) as {
        status: ReviewStatus;
        review_notes?: string;
      };

      if (!Number.isInteger(applicationId) || applicationId <= 0) {
        res.status(StatusCodes.BAD_REQUEST).json({
          success: false,
          message: "Invalid application ID",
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
      // Update only pending applications
      const application =
        await TeacherService.findPendingApplication(applicationId);

      if (!application) {
        res.status(StatusCodes.NOT_FOUND).json({
          success: false,
          message: "Application not found or already reviewed",
        });
        return;
      }

      await TeacherService.reviewApplication(
        application,
        status,
        review_notes,
        adminId,
      );

      res.status(StatusCodes.OK).json({
        success: true,
        message: `Application ${status.toLowerCase()} successfully`,
      });
    } catch (error) {
      console.error("Failed to review application:", error);
      res.status(StatusCodes.INTERNAL_SERVER_ERROR).json({
        success: false,
        message: "Failed to review application",
      });
    }
  }
}

import type { Request, Response } from "express";
import { StatusCodes } from "http-status-codes";
import { db } from "../db/db";
import { users } from "../db/schemas/users";
import { eq, and, ne, desc, getTableColumns, sql } from "drizzle-orm";
import { teacherApplications } from "../db/schemas/teacherApplications";
import { teacherProfiles } from "../db/schemas/teacherProfiles";
import { userRoles } from "../db/schemas/userRoles";

type ReviewStatus = "APPROVED" | "REJECTED";

export class TeacherController {
  // POST create new teacher application
  static async createTeacherApplication(
    req: Request,
    res: Response,
  ): Promise<void> {
    const userId = req.user!.user_id;

    try {
      // Check for an existing application that isn't rejected
      const [existingApplication] = await db
        .select({ status: teacherApplications.status })
        .top(1)
        .from(teacherApplications)
        .where(
          and(
            eq(teacherApplications.user_id, userId),
            ne(teacherApplications.status, "REJECTED"),
          ),
        );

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

      const [application] = await db
        .insert(teacherApplications)
        .output()
        .values({ user_id: userId });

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
      const applications = await db
        .select({
          ...getTableColumns(teacherApplications),
          user: {
            // TODO: decide what user columns does the frontend need
            user_id: users.user_id,
            username: users.username,
            full_name: users.full_name,
            email: users.email,
          },
        })
        .from(teacherApplications)
        .leftJoin(users, eq(teacherApplications.user_id, users.user_id))
        .orderBy(desc(teacherApplications.requested_at_utc));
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
      const [application] = await db
        .select()
        .from(teacherApplications)
        .where(
          and(
            eq(teacherApplications.application_id, applicationId),
            eq(teacherApplications.status, "PENDING"),
          ),
        );

      if (!application) {
        res.status(StatusCodes.NOT_FOUND).json({
          success: false,
          message: "Application not found or already reviewed",
        });
        return;
      }

      await db.transaction(async (tx) => {
        await tx
          .update(teacherApplications)
          .set({
            status,
            reviewed_by: adminId,
            reviewed_at_utc: sql`SYSUTCDATETIME()`,
            review_notes: review_notes ?? null,
          })
          .where(
            and(
              eq(teacherApplications.application_id, applicationId),
              eq(teacherApplications.status, "PENDING"),
            ),
          );

        // If approved, create the teacher profile
        if (status === "APPROVED") {
          await tx.insert(teacherProfiles).values({
            teacher_id: application.user_id,
            approved_by: adminId,
            approved_at_utc: sql`SYSUTCDATETIME()`,
          });

          // One role per user: STAFF becomes TEACHER
          await tx
            .update(userRoles)
            .set({
              roleCode: "TEACHER",
              assignedBy: adminId,
              assignedAtUtc: sql`SYSUTCDATETIME()`,
            })
            .where(
              and(
                eq(userRoles.user_id, application.user_id),
                eq(userRoles.roleCode, "STAFF"),
              ),
            );
        }
      });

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

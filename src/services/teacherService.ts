// src/services/teacherService.ts
import { db } from "../db/db";
import { users } from "../db/schemas/users";
import { eq, and, ne, desc, getTableColumns, sql } from "drizzle-orm";
import { teacherApplications } from "../db/schemas/teacherApplications";
import { teacherProfiles } from "../db/schemas/teacherProfiles";
import { userRoles } from "../db/schemas/userRoles";

export type ReviewStatus = "APPROVED" | "REJECTED";

type Application = typeof teacherApplications.$inferSelect;

export class TeacherService {
  // Returns the user's application that isn't rejected (PENDING or APPROVED), if any
  static async findActiveApplication(userId: number) {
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
    return existingApplication;
  }

  static async createApplication(userId: number) {
    const [application] = await db
      .insert(teacherApplications)
      .output()
      .values({ user_id: userId });
    return application;
  }

  static async getApplications() {
    return db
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
  }

  // Returns the application only if it's still PENDING
  static async findPendingApplication(applicationId: number) {
    const [application] = await db
      .select()
      .from(teacherApplications)
      .where(
        and(
          eq(teacherApplications.application_id, applicationId),
          eq(teacherApplications.status, "PENDING"),
        ),
      );
    return application;
  }

  // Saves the review. If approved: creates the teacher profile and
  // changes the user's role from STAFF to TEACHER
  static async reviewApplication(
    application: Application,
    status: ReviewStatus,
    review_notes: string | undefined,
    adminId: number,
  ) {
    const applicationId = application.application_id;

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
  }
}

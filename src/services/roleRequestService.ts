// src/services/roleRequestService.ts
import { db } from "../db/db";
import { users } from "../db/schemas/users";
import { eq, and, or, desc, getTableColumns, inArray, sql } from "drizzle-orm";
import { roleRequests } from "../db/schemas/roleRequests";
import { teacherProfiles } from "../db/schemas/teacherProfiles";
import { userRoles } from "../db/schemas/userRoles";
import { groupCommanders } from "../db/schemas/groupCommanders";
import { groupTeachers } from "../db/schemas/groupTeachers";
import { GroupService } from "./groupService";

export type ReviewStatus = "APPROVED" | "REJECTED";
export type RequestedRole = "TEACHER" | "COMMANDER";

type RoleRequest = typeof roleRequests.$inferSelect;

export class RoleRequestService {
  // Checks whether the user is allowed to submit a new role request.
  // An APPROVED request for the same role. They already got it.
  // EJECTED requests don't block, so the user can apply again after a rejection.
  // returns The blocking request ({ status, requested_role }), or undefined if the user can submit a new request
  static async findActiveRequest(userId: number, requestedRole: RequestedRole) {
    const [existingRequest] = await db
      .select({
        status: roleRequests.status,
        requested_role: roleRequests.requested_role,
      })
      .top(1) // one blocking request is enough
      .from(roleRequests)
      .where(
        and(
          // Only this user's requests
          eq(roleRequests.requester_user_id, userId),
          or(
            // A request still waiting for review (any role)
            eq(roleRequests.status, "PENDING"),
            // Or a request for this same role that was already approved
            and(
              eq(roleRequests.requested_role, requestedRole),
              eq(roleRequests.status, "APPROVED"),
            ),
          ),
        ),
      );
    return existingRequest;
  }

  // Returns an error message if the group doesn't fit the role, otherwise null.
  // TEACHER must pick an existing active group; COMMANDER has no group.
  static async checkGroupForRole(
    requestedRole: RequestedRole,
    groupId: unknown,
  ): Promise<string | null> {
    if (requestedRole !== "TEACHER") return null;

    if (
      typeof groupId !== "number" ||
      !Number.isInteger(groupId) ||
      groupId <= 0
    ) {
      return "A teacher request must include a valid requested_group_id";
    }
    const group = await GroupService.findActiveGroup(groupId);
    if (!group) return "This group doesn't exist or isn't open for requests";
    return null;
  }

  static async createRequest(
    userId: number,
    requestedRole: RequestedRole,
    requestedGroupId: number | null = null,
  ) {
    const [roleRequest] = await db.insert(roleRequests).output().values({
      requester_user_id: userId,
      requested_role: requestedRole,
      requested_group_id: requestedGroupId,
    });
    return roleRequest;
  }

  // A system admin sees every request. A commander sees all COMMANDER requests
  // (every commander can approve those) and TEACHER requests of their own groups.
  static async getRequests(viewerId: number, isAdmin: boolean) {
    const myGroupIds = db
      .select({ group_id: groupCommanders.group_id })
      .from(groupCommanders)
      .where(eq(groupCommanders.commander_user_id, viewerId));

    const visibleToViewer = isAdmin
      ? undefined // admin: no filter → sees every request
      : or(
          // anyone else (a commander) sees a request if ONE of these is true:
          eq(roleRequests.requested_role, "COMMANDER"), // every commander can approve commander reqs
          inArray(roleRequests.requested_group_id, myGroupIds), // commander sees requests to become a teacher only for their own groups
        );

    return db
      .select({
        ...getTableColumns(roleRequests),
        user: {
          // TODO: decide what user columns does the frontend need
          user_id: users.user_id,
          username: users.username,
          full_name: users.full_name,
          email: users.email,
        },
      })
      .from(roleRequests)
      .leftJoin(users, eq(roleRequests.requester_user_id, users.user_id))
      .where(visibleToViewer)
      .orderBy(desc(roleRequests.requested_at_utc));
  }

  // TEACHER request: only a commander of the requested group (or a system admin).
  // COMMANDER request: any commander or system admin.
  static async canReview(
    roleRequest: RoleRequest,
    reviewerId: number,
    isAdmin: boolean,
  ) {
    if (isAdmin) return true;
    if (roleRequest.requested_role === "COMMANDER") return true;
    if (roleRequest.requested_group_id === null) return false;
    return GroupService.isGroupCommander(
      roleRequest.requested_group_id,
      reviewerId,
    );
  }

  // Returns the request only if it's still PENDING
  static async findPendingRequest(requestId: number) {
    const [roleRequest] = await db
      .select()
      .from(roleRequests)
      .where(
        and(
          eq(roleRequests.request_id, requestId),
          eq(roleRequests.status, "PENDING"),
        ),
      );
    return roleRequest;
  }

  // Saves the review. If approved: changes the user's role from STAFF to the
  // requested role, and for TEACHER also creates the teacher profile
  static async reviewRequest(
    roleRequest: RoleRequest,
    status: ReviewStatus,
    review_note: string | undefined,
    adminId: number,
  ) {
    const requestId = roleRequest.request_id;
    const requesterId = roleRequest.requester_user_id;

    await db.transaction(async (tx) => {
      await tx
        .update(roleRequests)
        .set({
          status,
          reviewed_by_user_id: adminId,
          reviewed_at_utc: sql`SYSUTCDATETIME()`,
          review_note: review_note ?? null,
        })
        .where(
          and(
            eq(roleRequests.request_id, requestId),
            eq(roleRequests.status, "PENDING"),
          ),
        );

      if (status === "APPROVED") {
        // If it's a teacher request, create the teacher profile
        if (roleRequest.requested_role === "TEACHER") {
          await tx.insert(teacherProfiles).values({
            teacher_id: requesterId,
            approved_by: adminId,
            approved_at_utc: sql`SYSUTCDATETIME()`,
          });

          // Add the teacher to the group they asked to join
          await tx.insert(groupTeachers).values({
            group_id: roleRequest.requested_group_id!,
            teacher_user_id: requesterId,
            approved_request_id: requestId,
          });
        }

        // One role per user: STAFF becomes the requested role
        await tx
          .update(userRoles)
          .set({
            roleCode: roleRequest.requested_role,
            assignedBy: adminId,
            assignedAtUtc: sql`SYSUTCDATETIME()`,
          })
          .where(
            and(
              eq(userRoles.user_id, requesterId),
              eq(userRoles.roleCode, "STAFF"),
            ),
          );
      }
    });
  }
}

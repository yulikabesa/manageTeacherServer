import {
  bigint,
  varchar,
  datetime2,
  check,
  mssqlTable,
  nvarchar,
} from "drizzle-orm/mssql-core";
import { sql } from "drizzle-orm";
import { users } from "./users";
import { teacherGroups } from "./teacherGroups";

// A user's request to get the TEACHER or COMMANDER role
export const roleRequests = mssqlTable(
  "role_requests",
  {
    request_id: bigint("request_id", { mode: "number" })
      .primaryKey()
      .identity(),
    requester_user_id: bigint("requester_user_id", { mode: "number" })
      .notNull()
      .references(() => users.user_id),
    // not unique so user can reapply after rejection
    requested_role: varchar("requested_role", { length: 20 }).notNull(),
    requested_group_id: bigint("requested_group_id", {
      mode: "number",
    }).references(() => teacherGroups.group_id),
    status: varchar("status", { length: 20 }).notNull().default("PENDING"),
    reviewed_by_user_id: bigint("reviewed_by_user_id", {
      mode: "number",
    }).references(() => users.user_id),
    review_note: nvarchar("review_note", { length: 500 }),
    requested_at_utc: datetime2("requested_at_utc", { precision: 0 })
      .notNull()
      .default(sql`SYSUTCDATETIME()`),
    reviewed_at_utc: datetime2("reviewed_at_utc", { precision: 0 }),
  },
  (table) => [
    check(
      "role_requests_requested_role_check",
      sql`${table.requested_role} IN ('TEACHER', 'COMMANDER')`,
    ),

    // A teacher request must name a group; a commander request has no group
    check(
      "role_requests_group_check",
      sql`
        (${table.requested_role} = 'TEACHER' AND ${table.requested_group_id} IS NOT NULL)
        OR
        (${table.requested_role} = 'COMMANDER' AND ${table.requested_group_id} IS NULL)
      `,
    ),

    check(
      "role_requests_status_check",
      sql`${table.status} IN ('PENDING', 'APPROVED', 'REJECTED')`,
    ),

    check(
      "role_requests_review_check",
      sql`
        (
          ${table.status} = 'PENDING'
          AND ${table.reviewed_by_user_id} IS NULL
          AND ${table.reviewed_at_utc} IS NULL
        )
        OR
        (
          ${table.status} IN ('APPROVED', 'REJECTED')
          AND ${table.reviewed_by_user_id} IS NOT NULL
          AND ${table.reviewed_at_utc} IS NOT NULL
        )
      `,
    ),
  ],
);

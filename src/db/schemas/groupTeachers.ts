import { sql } from "drizzle-orm";
import {
  mssqlTable,
  bigint,
  datetime2,
  check,
  uniqueIndex,
} from "drizzle-orm/mssql-core";
import { users } from "./users";
import { teacherGroups } from "./teacherGroups";
import { roleRequests } from "./roleRequests";

// A teacher's membership in a group
export const groupTeachers = mssqlTable(
  "group_teachers",
  {
    group_teacher_id: bigint("group_teacher_id", { mode: "number" })
      .primaryKey()
      .identity(),
    group_id: bigint("group_id", { mode: "number" })
      .notNull()
      .references(() => teacherGroups.group_id),
    // A user with the TEACHER role
    teacher_user_id: bigint("teacher_user_id", { mode: "number" })
      .notNull()
      .references(() => users.user_id),
    // The join request that led to this membership
    approved_request_id: bigint("approved_request_id", {
      mode: "number",
    }).references(() => roleRequests.request_id),
    joined_at_utc: datetime2("joined_at_utc", { precision: 0 })
      .notNull()
      .default(sql`SYSUTCDATETIME()`),
    // NULL = still in the group
    left_at_utc: datetime2("left_at_utc", { precision: 0 }),
  },
  (table) => [
    // Only one active membership per teacher (filtered unique index)
    uniqueIndex("group_teachers_one_active_per_teacher")
      .on(table.teacher_user_id)
      .where(sql`${table.left_at_utc} IS NULL`),

    check(
      "group_teachers_left_after_joined_check",
      sql`${table.left_at_utc} IS NULL OR ${table.left_at_utc} >= ${table.joined_at_utc}`,
    ),
  ],
);

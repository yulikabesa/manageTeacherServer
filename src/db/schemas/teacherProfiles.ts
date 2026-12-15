import { sql } from "drizzle-orm";
import {
  mssqlTable,
  bigint,
  nvarchar,
  varchar,
  bit,
  datetime2,
  check,
} from "drizzle-orm/mssql-core";
import { users } from "./users";

export const teacherProfiles = mssqlTable(
  "teacher_profiles",
  {
    teacher_id: bigint("teacher_id", { mode: "number" })
      .primaryKey()
      .notNull()
      .references(() => users.user_id),
    profession: nvarchar("profession", { length: 150 }),
    education: nvarchar("education", { length: 500 }),
    seniority_start_date: datetime2("seniority_start_date", { precision: 0 }),
    approved_by: bigint("approved_by", { mode: "number" }).references(
      () => users.user_id,
    ),
    approved_at_utc: datetime2("approved_at_utc", { precision: 0 }),
  },
  (table) => [
    check(
      "teacher_profiles_approval_consistency",
      sql`(${table.approved_by} IS NULL AND ${table.approved_at_utc} IS NULL)
        OR (${table.approved_by} IS NOT NULL AND ${table.approved_at_utc} IS NOT NULL)`,
    ),
    check(
      "teacher_profiles_seniority_start_date_not_future",
      sql`${table.seniority_start_date} IS NULL OR ${table.seniority_start_date} <= SYSUTCDATETIME()`,
    ),
  ],
);

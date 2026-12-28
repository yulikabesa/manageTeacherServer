import { sql } from "drizzle-orm";
import {
  mssqlTable,
  bigint,
  nvarchar,
  bit,
  datetime2,
} from "drizzle-orm/mssql-core";
import { users } from "./users";

// קבוצת מורים שניתן לשייך אליה כמה מפקדים.

export const teacherGroups = mssqlTable("teacher_groups", {
  group_id: bigint("group_id", { mode: "number" }).primaryKey().identity(),
  // Shown in the dropdown when a user requests to become a teacher
  group_name: nvarchar("group_name", { length: 150 }).notNull().unique(),
  description: nvarchar("description", { length: 500 }),
  // Whether users can request to join this group
  is_active: bit("is_active").notNull().default(true),
  created_by_user_id: bigint("created_by_user_id", {
    mode: "number",
  }).references(() => users.user_id),
  created_at_utc: datetime2("created_at_utc", { precision: 0 })
    .notNull()
    .default(sql`SYSUTCDATETIME()`),
});

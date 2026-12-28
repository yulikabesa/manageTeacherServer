import { sql } from "drizzle-orm";
import {
  mssqlTable,
  bigint,
  varchar,
  datetime2,
  check,
  primaryKey,
} from "drizzle-orm/mssql-core";
import { users } from "./users";
import { teacherGroups } from "./teacherGroups";

// Which commanders are in charge of which teacher groups (a group can have several)
export const groupCommanders = mssqlTable(
  "group_commanders",
  {
    group_id: bigint("group_id", { mode: "number" })
      .notNull()
      .references(() => teacherGroups.group_id),
    // Must hold the COMMANDER role (checked in code, SQL can't check another table)
    commander_user_id: bigint("commander_user_id", { mode: "number" })
      .notNull()
      .references(() => users.user_id),
    // MANAGER / DELEGATE - the exact permissions of each are still to be decided
    access_level: varchar("access_level", { length: 20 })
      .notNull()
      .default("MANAGER"),
    // The commander who granted the access
    granted_by_user_id: bigint("granted_by_user_id", {
      mode: "number",
    }).references(() => users.user_id),
    granted_at_utc: datetime2("granted_at_utc", { precision: 0 })
      .notNull()
      .default(sql`SYSUTCDATETIME()`),
  },
  (table) => [
    primaryKey({ columns: [table.group_id, table.commander_user_id] }),

    check(
      "group_commanders_access_level_check",
      sql`${table.access_level} IN ('MANAGER', 'DELEGATE')`,
    ),
  ],
);

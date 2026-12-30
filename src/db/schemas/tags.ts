import { bigint, check, mssqlTable, nvarchar } from "drizzle-orm/mssql-core";
import { users } from "./users";
import { sql } from "drizzle-orm";

// תגיות משותפות למורה, קורס או ציר, לצורכי התאמה וסינון
export const tags = mssqlTable("tags", {
  tag_id: bigint("tag_id", { mode: "number" }).primaryKey().identity(),

  tag_name: nvarchar("tag_name", { length: 50 }).notNull().unique(),

  tag_category: nvarchar("tag_category", { length: 30 })
    .notNull()
    .default("GENERAL"),
}, (table) => [
  check(
    "tag_category_check",
    sql`${table.tag_category} IN ('GENERAL', 'SUBJECT', 'LANGUAGE', 'OTHER')`
  ),
]);

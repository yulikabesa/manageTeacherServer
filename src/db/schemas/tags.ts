import { bigint, bit, mssqlTable, nvarchar } from "drizzle-orm/mssql-core";
import { users } from "./users";

export const tags = mssqlTable("tags", {
  tag_id: bigint("tag_id", { mode: "number" }).primaryKey().identity(),

  tag_name: nvarchar("tag_name", { length: 50 }).notNull().unique(),

  created_by: bigint("created_by", { mode: "number" })
    .notNull()
    .references(() => users.user_id),

  is_active: bit("is_active").notNull().default(true),
});

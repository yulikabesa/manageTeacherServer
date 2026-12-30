import { mssqlTable, int, nvarchar } from "drizzle-orm/mssql-core";

// רשימת שפות נלמדות
export const languages = mssqlTable("languages", {
  language_id: int("language_id").primaryKey().identity(),
  language_name: nvarchar("language_name", { length: 100 }).notNull().unique(),
});

import { integer, sqliteTable, text } from "drizzle-orm/sqlite-core";
export const assignments = sqliteTable("assignments", {
  id: text("id").primaryKey(),
  owner: text("owner").notNull(),
  payload: text("payload").notNull(),
  revision: integer("revision").notNull().default(1),
  updatedAt: text("updated_at").notNull(),
});

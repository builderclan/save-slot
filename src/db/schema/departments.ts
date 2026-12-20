import {
  pgTable,
  uuid,
  varchar,
  boolean,
  timestamp,
  uniqueIndex,
  check,
  type AnyPgColumn,
} from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";
import { users } from "./users";

export const departments = pgTable(
  "departments",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    name: varchar("name", { length: 255 }).notNull(),
    code: varchar("code", { length: 20 }).notNull().unique(),
    hodUserId: uuid("hod_user_id").references((): AnyPgColumn => users.id, {
      onDelete: "set null",
    }),
    actingHodUserId: uuid("acting_hod_user_id").references(
      (): AnyPgColumn => users.id,
      {
        onDelete: "set null",
      },
    ),
    isActingHodActive: boolean("is_acting_hod_active").notNull().default(false),
    actingHodToggledBy: uuid("acting_hod_toggled_by").references(
      (): AnyPgColumn => users.id,
      {
        onDelete: "set null",
      },
    ),
    actingHodToggledAt: timestamp("acting_hod_toggled_at", {
      withTimezone: true,
    }),
    isActive: boolean("is_active").notNull().default(true),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    uniqueIndex("departments_hod_user_id_unique")
      .on(table.hodUserId)
      .where(sql`${table.hodUserId} IS NOT NULL`),
    uniqueIndex("departments_acting_hod_user_id_unique")
      .on(table.actingHodUserId)
      .where(sql`${table.actingHodUserId} IS NOT NULL`),
    check(
      "departments_hod_ne_acting_hod_check",
      sql`${table.hodUserId} IS NULL OR ${table.actingHodUserId} IS NULL OR ${table.hodUserId} <> ${table.actingHodUserId}`,
    ),
  ],
);

export type DepartmentRecord = typeof departments.$inferSelect;
export type NewDepartment = typeof departments.$inferInsert;

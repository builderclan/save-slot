import { pgTable, uuid, varchar, timestamp, unique } from "drizzle-orm/pg-core";
import { departments } from "./departments";
import { users } from "./users";

export const departmentMembers = pgTable(
  "department_members",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    departmentId: uuid("department_id")
      .notNull()
      .references(() => departments.id, { onDelete: "cascade" }),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    role: varchar("role", { length: 50 }).notNull().default("coordinator"), // 'coordinator' | 'staff'
    status: varchar("status", { length: 50 }).notNull().default("active"), // 'active' | 'inactive'
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow(),
  },
  (table) => [
    unique("department_members_department_id_user_id_key").on(
      table.departmentId,
      table.userId,
    ),
  ],
);

export type DepartmentMemberRecord = typeof departmentMembers.$inferSelect;
export type NewDepartmentMember = typeof departmentMembers.$inferInsert;

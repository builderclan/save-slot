import { pgTable, varchar, integer, timestamp, index } from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";

export const authRateLimits = pgTable(
  "auth_rate_limits",
  {
    key: varchar("key", { length: 255 }).primaryKey(),
    failedAttempts: integer("failed_attempts").notNull().default(1),
    firstFailedAt: timestamp("first_failed_at", { withTimezone: true }).defaultNow().notNull(),
    lockedUntil: timestamp("locked_until", { withTimezone: true }),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index("idx_auth_rate_limits_locked_until")
      .on(table.lockedUntil)
      .where(sql`${table.lockedUntil} IS NOT NULL`),
    index("idx_auth_rate_limits_first_failed_unlocked")
      .on(table.firstFailedAt)
      .where(sql`${table.lockedUntil} IS NULL`),
  ],
);

export type AuthRateLimitRecord = typeof authRateLimits.$inferSelect;
export type NewAuthRateLimit = typeof authRateLimits.$inferInsert;

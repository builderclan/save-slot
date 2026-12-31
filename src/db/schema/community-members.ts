import { pgTable, uuid, varchar, timestamp, unique, index } from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";
import { communities } from "./communities";
import { users } from "./users";

export const communityMembers = pgTable(
  "community_members",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    communityId: uuid("community_id")
      .notNull()
      .references(() => communities.id, { onDelete: "cascade" }),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    role: varchar("role", { length: 50 }).notNull().default("lead"), // 'lead' | 'fic' | 'member'
    status: varchar("status", { length: 50 }).notNull().default("active"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow(),
  },
  (table) => [
    unique("community_members_community_id_user_id_key").on(
      table.communityId,
      table.userId,
    ),
    index("idx_community_members_user_id_active")
      .on(table.userId)
      .where(sql`${table.status} = 'active'`),
  ],
);

export type CommunityMemberRecord = typeof communityMembers.$inferSelect;
export type NewCommunityMember = typeof communityMembers.$inferInsert;

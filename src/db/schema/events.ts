import {
  pgTable,
  uuid,
  varchar,
  text,
  boolean,
  jsonb,
  numeric,
  timestamp,
  index,
} from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";
import { DEFAULT_CAMPUS_TIMEZONE } from "@/lib/timezone";
import { communities } from "./communities";
import { departments } from "./departments";
import { venues } from "./venues";
import { users } from "./users";
import type { EventAudience } from "@/types/database";

export const events = pgTable(
  "events",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    originType: varchar("origin_type", { length: 20 })
      .notNull()
      .default("community"),
    communityId: uuid("community_id").references(() => communities.id, {
      onDelete: "restrict",
    }),
    departmentId: uuid("department_id").references(() => departments.id, {
      onDelete: "restrict",
    }),
    venueId: uuid("venue_id").references(() => venues.id, {
      onDelete: "set null",
    }),
    coordinatorId: uuid("coordinator_id").references(() => users.id, {
      onDelete: "set null",
    }),
    referenceNumber: varchar("reference_number", { length: 100 }).unique(),
    academicYear: varchar("academic_year", { length: 20 }),
    title: varchar("title", { length: 255 }).notNull(),
    slug: varchar("slug", { length: 255 }).notNull(),
    description: text("description").notNull(),
    category: varchar("category", { length: 50 }).notNull(),
    targetAudience: text("target_audience")
      .array()
      .notNull()
      .default(["All Students"]),
    audience: jsonb("audience")
      .$type<EventAudience>()
      .notNull()
      .default({
        departments: [],
        students: true,
        studentYears: [],
        faculty: false,
        staff: false,
      }),
    tags: text("tags").array().default([]),
    startTime: timestamp("start_time", { withTimezone: true }).notNull(),
    endTime: timestamp("end_time", { withTimezone: true }).notNull(),
    timezone: varchar("timezone", { length: 50 }).default(DEFAULT_CAMPUS_TIMEZONE),
    locationName: varchar("location_name", { length: 255 }).notNull(),
    isVirtual: boolean("is_virtual").default(false),
    virtualLink: text("virtual_link"),
    externalRegistrationUrl: text("external_registration_url"),
    coverImageUrl: text("cover_image_url"),
    estimatedBudget: numeric("estimated_budget", { precision: 12, scale: 2 })
      .notNull()
      .default("0"),
    fundingSource: varchar("funding_source", { length: 100 })
      .notNull()
      .default("No Cost"),
    isLeadTimeOverridden: boolean("is_lead_time_overridden")
      .notNull()
      .default(false),
    overrideReason: text("override_reason"),
    status: varchar("status", { length: 50 }).notNull().default("draft"),
    rejectionReason: text("rejection_reason"),
    cancellationReason: text("cancellation_reason"),
    createdBy: uuid("created_by").references(() => users.id, {
      onDelete: "set null",
    }),
    reviewedBy: uuid("reviewed_by").references(() => users.id, {
      onDelete: "set null",
    }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow(),
  },
  (table) => [
    index("idx_events_start_time").on(table.startTime),
    index("idx_events_status_start").on(table.status, table.startTime),
    index("idx_events_origin_dept").on(
      table.originType,
      table.departmentId,
      table.communityId,
    ),
    index("idx_events_venue_time").on(
      table.venueId,
      table.startTime,
      table.endTime,
    ),
    index("idx_events_target_audience").using("gin", table.targetAudience),
    index("idx_events_audience").using("gin", table.audience),
    index("idx_events_ref_num").on(table.referenceNumber),
    index("idx_events_created_by")
      .on(table.createdBy)
      .where(sql`${table.createdBy} IS NOT NULL`),
    index("idx_events_coordinator_id")
      .on(table.coordinatorId)
      .where(sql`${table.coordinatorId} IS NOT NULL`),
    index("idx_events_department_id")
      .on(table.departmentId)
      .where(sql`${table.departmentId} IS NOT NULL`),
  ],
);

export type EventRecord = typeof events.$inferSelect;
export type NewEvent = typeof events.$inferInsert;

import { describe, it, expect } from "vitest";
import { Pool } from "pg";

const testDatabaseUrl = process.env.TEST_DATABASE_URL;

describe.skipIf(!testDatabaseUrl)(
  "Conflict Engine PostgreSQL Integration (Migration 019)",
  () => {
    it("enforces events_no_overlapping_active_venue_bookings exclusion constraint", async () => {
      const pool = new Pool({ connectionString: testDatabaseUrl });
      const client = await pool.connect();
      try {
        await client.query("BEGIN");

        const venueRes = await client.query<{ id: string }>(
          `INSERT INTO venues (name, building, capacity, is_active)
           VALUES ('Integration Test Hall', 'Test Block', 100, true)
           RETURNING id`,
        );
        const venueId = venueRes.rows[0].id;

        await client.query(
          `INSERT INTO events (
             origin_type, venue_id, title, slug, description, category,
             start_time, end_time, location_name, status
           ) VALUES (
             'college', $1, 'First Booking', 'first-booking-int', 'Integration test',
             'Academic', '2027-06-15T04:30:00.000Z', '2027-06-15T06:30:00.000Z',
             'Integration Test Hall', 'published'
           )`,
          [venueId],
        );

        await expect(
          client.query(
            `INSERT INTO events (
               origin_type, venue_id, title, slug, description, category,
               start_time, end_time, location_name, status
             ) VALUES (
               'college', $1, 'Overlapping Booking', 'overlap-booking-int', 'Should fail',
               'Academic', '2027-06-15T05:30:00.000Z', '2027-06-15T07:30:00.000Z',
               'Integration Test Hall', 'pending_stage2'
             )`,
            [venueId],
          ),
        ).rejects.toMatchObject({ code: "23P01" });
      } finally {
        await client.query("ROLLBACK");
        client.release();
        await pool.end();
      }
    });
  },
);

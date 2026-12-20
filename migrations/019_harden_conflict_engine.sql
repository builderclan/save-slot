-- Migration: 019_harden_conflict_engine.sql
-- Hardens the conflict engine at the database layer:
--   1. Adds a PostgreSQL GiST exclusion constraint preventing overlapping active bookings
--      in the same venue even if a script or RPC bypasses application-level locking.
--   2. Adds a GIN index on events.audience (jsonb) matching structured audience queries.
--   3. Revokes EXECUTE on the unused legacy SECURITY DEFINER check_venue_conflict RPC
--      from PUBLIC, anon, and authenticated so unauthenticated callers cannot probe
--      pending/private venue bookings.
--
-- Pre-flight checks (both must return 0 rows before running in staging/production):
--   1. Inverted/zero-length ranges (tstzrange throws if start_time > end_time):
--      SELECT id, venue_id, start_time, end_time, status
--      FROM events
--      WHERE start_time >= end_time;
--   2. Overlapping active bookings in the same venue:
--      SELECT a.id, b.id, a.venue_id, a.start_time, a.end_time, b.start_time, b.end_time
--      FROM events a
--      JOIN events b
--        ON a.venue_id = b.venue_id
--       AND a.id < b.id
--       AND tstzrange(a.start_time, a.end_time, '[)') && tstzrange(b.start_time, b.end_time, '[)')
--      WHERE a.venue_id IS NOT NULL
--        AND a.status IN ('pending_stage2', 'pending_executive', 'published', 'pending_report_verification', 'completed')
--        AND b.status IN ('pending_stage2', 'pending_executive', 'published', 'pending_report_verification', 'completed');
--
-- Rollback:
--   ALTER TABLE events DROP CONSTRAINT IF EXISTS events_no_overlapping_active_venue_bookings;
--   DROP INDEX IF EXISTS idx_events_audience;
--   -- Optionally restore RPC grant if ever needed:
--   -- GRANT EXECUTE ON FUNCTION check_venue_conflict(UUID, TIMESTAMPTZ, TIMESTAMPTZ, UUID) TO anon, authenticated, service_role;

CREATE EXTENSION IF NOT EXISTS btree_gist;

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM pg_constraint
        WHERE conname = 'events_no_overlapping_active_venue_bookings'
          AND conrelid = 'public.events'::regclass
    ) THEN
        ALTER TABLE events
            ADD CONSTRAINT events_no_overlapping_active_venue_bookings
            EXCLUDE USING gist (
                venue_id WITH =,
                tstzrange(start_time, end_time, '[)') WITH &&
            )
            WHERE (
                venue_id IS NOT NULL
                AND status IN (
                    'pending_stage2',
                    'pending_executive',
                    'published',
                    'pending_report_verification',
                    'completed'
                )
            );
    END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_events_audience
    ON events USING gin (audience);

DO $$
BEGIN
    IF EXISTS (
        SELECT 1
        FROM pg_proc p
        JOIN pg_namespace n ON n.oid = p.pronamespace
        WHERE n.nspname = 'public'
          AND p.proname = 'check_venue_conflict'
    ) THEN
        REVOKE EXECUTE ON FUNCTION public.check_venue_conflict(UUID, TIMESTAMPTZ, TIMESTAMPTZ, UUID)
            FROM PUBLIC, anon, authenticated;
    END IF;
END $$;

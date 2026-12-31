-- Migration: 023_optimize_hot_path_indexes.sql
-- Adds missing partial/FK indexes for hot application queries and drops
-- provably redundant or never-queried indexes.
--
-- Note: scripts/migrate.js executes each migration inside BEGIN...COMMIT, so
-- standard CREATE INDEX IF NOT EXISTS is used (CREATE INDEX CONCURRENTLY is
-- invalid inside a transaction block). Run during a quiet window in prod:
-- CREATE INDEX briefly takes a SHARE lock (blocks writes, allows reads),
-- DROP INDEX briefly takes an ACCESS EXCLUSIVE lock.
--
-- Rollback:
--   DROP INDEX IF EXISTS idx_community_members_user_id_active;
--   DROP INDEX IF EXISTS idx_event_stage2_approvals_dept_id;
--   DROP INDEX IF EXISTS idx_event_stage2_approvals_comm_id;
--   DROP INDEX IF EXISTS idx_events_created_by;
--   DROP INDEX IF EXISTS idx_events_coordinator_id;
--   DROP INDEX IF EXISTS idx_events_department_id;
--   DROP INDEX IF EXISTS idx_auth_rate_limits_locked_until;
--   DROP INDEX IF EXISTS idx_auth_rate_limits_first_failed_unlocked;
--   CREATE INDEX IF NOT EXISTS idx_events_status_start_time ON events (status, start_time);
--   CREATE INDEX IF NOT EXISTS idx_events_status ON events (status);
--   CREATE INDEX IF NOT EXISTS idx_auth_rate_limits_updated_at ON auth_rate_limits (updated_at);

-- Add missing indexes for hot queries
CREATE INDEX IF NOT EXISTS idx_community_members_user_id_active
  ON community_members (user_id)
  WHERE status = 'active';

CREATE INDEX IF NOT EXISTS idx_event_stage2_approvals_dept_id
  ON event_stage2_approvals (department_id)
  WHERE department_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_event_stage2_approvals_comm_id
  ON event_stage2_approvals (community_id)
  WHERE community_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_events_created_by
  ON events (created_by)
  WHERE created_by IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_events_coordinator_id
  ON events (coordinator_id)
  WHERE coordinator_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_events_department_id
  ON events (department_id)
  WHERE department_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_auth_rate_limits_locked_until
  ON auth_rate_limits (locked_until)
  WHERE locked_until IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_auth_rate_limits_first_failed_unlocked
  ON auth_rate_limits (first_failed_at)
  WHERE locked_until IS NULL;

-- Drop redundant / never-queried indexes
DROP INDEX IF EXISTS idx_events_status_start_time;    -- exact duplicate of idx_events_status_start (013)
DROP INDEX IF EXISTS idx_events_status;               -- redundant prefix of idx_events_status_start
DROP INDEX IF EXISTS idx_auth_rate_limits_updated_at; -- prune filters locked_until & first_failed_at

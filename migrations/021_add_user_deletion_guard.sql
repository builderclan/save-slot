-- Migration: 021_add_user_deletion_guard.sql
-- Prevents HOD assignment while an administrator is deleting the user's Auth account.
--
-- Rollback:
--   ALTER TABLE public.users
--       DROP COLUMN IF EXISTS deletion_started_at,
--       DROP COLUMN IF EXISTS deletion_claim_id,
--       DROP COLUMN IF EXISTS is_deleting;

ALTER TABLE public.users
    ADD COLUMN IF NOT EXISTS is_deleting BOOLEAN NOT NULL DEFAULT FALSE,
    ADD COLUMN IF NOT EXISTS deletion_claim_id UUID,
    ADD COLUMN IF NOT EXISTS deletion_started_at TIMESTAMPTZ;

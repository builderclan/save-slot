-- Migration: 024_add_lead_time_settings.sql
-- Adds configurable advance notice period toggle and days to college_settings.

ALTER TABLE college_settings
    ADD COLUMN IF NOT EXISTS lead_time_enabled BOOLEAN NOT NULL DEFAULT true,
    ADD COLUMN IF NOT EXISTS lead_time_days INTEGER NOT NULL DEFAULT 7;

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM pg_constraint
        WHERE conname = 'college_settings_lead_time_days_range'
          AND conrelid = 'public.college_settings'::regclass
    ) THEN
        ALTER TABLE college_settings
            ADD CONSTRAINT college_settings_lead_time_days_range
            CHECK (lead_time_days >= 1 AND lead_time_days <= 365);
    END IF;
END $$;

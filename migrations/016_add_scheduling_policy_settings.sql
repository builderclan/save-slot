-- Migration: 016_add_scheduling_policy_settings.sql
-- Adds configurable Sunday and campus-hours advisory scheduling policy fields to college_settings.

ALTER TABLE college_settings
    ADD COLUMN IF NOT EXISTS allow_sundays BOOLEAN NOT NULL DEFAULT false,
    ADD COLUMN IF NOT EXISTS campus_open_time VARCHAR(5) DEFAULT '08:00',
    ADD COLUMN IF NOT EXISTS campus_close_time VARCHAR(5) DEFAULT '18:00';

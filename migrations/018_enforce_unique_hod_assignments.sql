-- Migration: 018_enforce_unique_hod_assignments.sql
-- Enforces strict 1-to-1 governance between departments and their HOD / Acting HOD:
--   1. A user may be primary HOD of at most one department.
--   2. A user may be Acting HOD of at most one department.
--   3. A department's HOD and Acting HOD cannot be the same user.
--
-- Cross-column exclusivity (a user cannot be HOD of Dept A and Acting HOD of Dept B)
-- and department membership (assigned HOD / Acting HOD must belong to that department)
-- are enforced in application API validation under transactions.
--
-- Rollback:
--   DROP INDEX IF EXISTS departments_hod_user_id_unique;
--   DROP INDEX IF EXISTS departments_acting_hod_user_id_unique;
--   ALTER TABLE departments DROP CONSTRAINT IF EXISTS departments_hod_ne_acting_hod_check;

CREATE UNIQUE INDEX IF NOT EXISTS departments_hod_user_id_unique
    ON departments (hod_user_id)
    WHERE hod_user_id IS NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS departments_acting_hod_user_id_unique
    ON departments (acting_hod_user_id)
    WHERE acting_hod_user_id IS NOT NULL;

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM pg_constraint
        WHERE conname = 'departments_hod_ne_acting_hod_check'
          AND conrelid = 'public.departments'::regclass
    ) THEN
        ALTER TABLE departments
            ADD CONSTRAINT departments_hod_ne_acting_hod_check
            CHECK (
                hod_user_id IS NULL
                OR acting_hod_user_id IS NULL
                OR hod_user_id <> acting_hod_user_id
            );
    END IF;
END $$;

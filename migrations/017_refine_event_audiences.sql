-- Migration: 017_refine_event_audiences.sql
-- Stores department, student-year, faculty, and staff targeting as separate dimensions.

ALTER TABLE events
    ADD COLUMN IF NOT EXISTS audience JSONB;

UPDATE events e
SET audience = CASE
    WHEN e.origin_type = 'college' THEN
        jsonb_build_object(
            'departments', '[]'::jsonb,
            'students', true,
            'studentYears', '[]'::jsonb,
            'faculty', true,
            'staff', true
        )
    ELSE
        jsonb_build_object(
            'departments',
            COALESCE(
                (
                    SELECT jsonb_agg(d.code ORDER BY d.code)
                    FROM departments d
                    WHERE d.code = ANY(COALESCE(e.target_audience, ARRAY[]::TEXT[]))
                ),
                '[]'::jsonb
            ),
            'students',
            CASE
                WHEN e.target_audience IS NULL OR cardinality(e.target_audience) = 0 THEN true
                WHEN e.target_audience && ARRAY[
                    'All Students', '1st Year', '2nd Year', '3rd Year', 'Final Year',
                    '4th Year', 'Postgraduate'
                ]::TEXT[] THEN true
                WHEN EXISTS (
                    SELECT 1
                    FROM departments d
                    WHERE d.code = ANY(COALESCE(e.target_audience, ARRAY[]::TEXT[]))
                ) THEN true
                WHEN e.target_audience <@ ARRAY['Faculty & Staff', 'Faculty', 'Staff']::TEXT[] THEN false
                ELSE true
            END,
            'studentYears',
            COALESCE(
                (
                    SELECT jsonb_agg(
                        DISTINCT CASE
                            WHEN audience_item = 'Final Year' THEN '4th Year'
                            ELSE audience_item
                        END
                    )
                    FROM unnest(COALESCE(e.target_audience, ARRAY[]::TEXT[]))
                        AS audience_values(audience_item)
                    WHERE audience_item IN (
                        '1st Year', '2nd Year', '3rd Year', 'Final Year', '4th Year', 'Postgraduate'
                    )
                ),
                '[]'::jsonb
            ),
            'faculty',
            COALESCE(e.origin_type = 'college', false)
                OR 'Faculty' = ANY(COALESCE(e.target_audience, ARRAY[]::TEXT[]))
                OR 'Faculty & Staff' = ANY(COALESCE(e.target_audience, ARRAY[]::TEXT[])),
            'staff',
            COALESCE(e.origin_type = 'college', false)
                OR 'Staff' = ANY(COALESCE(e.target_audience, ARRAY[]::TEXT[]))
                OR 'Faculty & Staff' = ANY(COALESCE(e.target_audience, ARRAY[]::TEXT[]))
        )
END
WHERE e.audience IS NULL;

ALTER TABLE events
    ALTER COLUMN audience SET NOT NULL,
    ALTER COLUMN audience SET DEFAULT
        '{"departments":[],"students":true,"studentYears":[],"faculty":false,"staff":false}'::JSONB;

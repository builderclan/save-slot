-- Migration: 015_add_department_members.sql
-- Adds department_members table to explicitly authorize department event team members
-- (e.g., department staff or student coordinators) per department.

CREATE TABLE IF NOT EXISTS department_members (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    department_id UUID NOT NULL REFERENCES departments(id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    role VARCHAR(50) NOT NULL DEFAULT 'coordinator' CHECK (role IN ('coordinator', 'staff')),
    status VARCHAR(50) NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'inactive')),
    created_at TIMESTAMPTZ DEFAULT NOW(),
    CONSTRAINT department_members_department_id_user_id_key UNIQUE (department_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_department_members_user_id
    ON department_members (user_id)
    WHERE status = 'active';

CREATE INDEX IF NOT EXISTS idx_department_members_department_id
    ON department_members (department_id)
    WHERE status = 'active';

ALTER TABLE department_members ENABLE ROW LEVEL SECURITY;

-- Users can read their own department team memberships
DROP POLICY IF EXISTS "Users read own department memberships" ON department_members;
CREATE POLICY "Users read own department memberships" ON department_members
    FOR SELECT USING (user_id = auth.uid());

-- Admins and service_role manage department team memberships
DROP POLICY IF EXISTS "Admins manage department memberships" ON department_members;
CREATE POLICY "Admins manage department memberships" ON department_members
    FOR ALL USING (
        EXISTS (
            SELECT 1 FROM users
            WHERE users.id = auth.uid()
              AND users.role = 'admin'
              AND users.is_active = true
        )
    );

-- Backfill existing active department staff so they retain department event permissions
INSERT INTO department_members (department_id, user_id, role, status)
SELECT department_id, id, 'staff', 'active'
FROM users
WHERE role = 'staff'
  AND department_id IS NOT NULL
  AND is_active = true
ON CONFLICT (department_id, user_id) DO NOTHING;

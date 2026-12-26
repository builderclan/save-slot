-- Migration: 022_harden_rls_policies.sql
-- Locks down direct Supabase PostgREST access for all application tables.
-- All database reads and writes run server-side through Drizzle ORM (`src/lib/db.ts`);
-- browser clients only use Supabase Auth for password-recovery session exchange.
--
-- Fixes pre-release security audit findings:
--   C-1: Prevents self-privilege escalation via unrestricted UPDATE on public.users.
--   H-1: Prevents unauthenticated enumeration of emails/roles via SELECT on public.users.
--   H-2: Prevents bypassing formatPublicCampusEvent() redaction via direct SELECT on public.events.
--   M-0: Revokes EXECUTE on remaining SECURITY DEFINER helper RPCs (is_admin, is_executive,
--        is_community_lead, is_community_member) from PUBLIC, anon, authenticated.
--
-- Rollback (if direct PostgREST access is ever deliberately re-introduced):
--   GRANT SELECT ON public.college_settings, public.departments, public.communities,
--       public.community_members, public.venues, public.users, public.events
--       TO anon, authenticated;
--   GRANT SELECT, UPDATE ON public.notifications TO authenticated;
--   -- Recreate specific least-privilege policies from 013_v1_college_system.sql
--   -- and 015_add_department_members.sql (never restore unrestricted UPDATE on public.users
--   -- or USING (TRUE) SELECT on public.users).

-- ==========================================================================
-- 1. Drop overly permissive RLS policies from 013 & 015
-- ==========================================================================

DROP POLICY IF EXISTS "Public can view college settings" ON public.college_settings;
DROP POLICY IF EXISTS "Admin can update college settings" ON public.college_settings;

DROP POLICY IF EXISTS "Public can view active departments" ON public.departments;
DROP POLICY IF EXISTS "Admin can manage departments" ON public.departments;

DROP POLICY IF EXISTS "Public can view approved communities" ON public.communities;
DROP POLICY IF EXISTS "Admin and executives can manage communities" ON public.communities;

DROP POLICY IF EXISTS "Public read community members" ON public.community_members;
DROP POLICY IF EXISTS "Admin manages community members" ON public.community_members;

DROP POLICY IF EXISTS "Public can view active venues" ON public.venues;
DROP POLICY IF EXISTS "Admin can manage venues" ON public.venues;

DROP POLICY IF EXISTS "Public read active user names" ON public.users;
DROP POLICY IF EXISTS "Users can update own profile" ON public.users;
DROP POLICY IF EXISTS "Admin manages users" ON public.users;

DROP POLICY IF EXISTS "Public can view published and completed events" ON public.events;
DROP POLICY IF EXISTS "Executives can manage events" ON public.events;
DROP POLICY IF EXISTS "Creators can view own events" ON public.events;

DROP POLICY IF EXISTS "Users read own notifications" ON public.notifications;
DROP POLICY IF EXISTS "Users update own notifications" ON public.notifications;

DROP POLICY IF EXISTS "Users read own department memberships" ON public.department_members;
DROP POLICY IF EXISTS "Admins manage department memberships" ON public.department_members;

-- ==========================================================================
-- 2. Ensure Row Level Security is enabled on every application table
-- ==========================================================================

ALTER TABLE public.college_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.departments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.department_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.communities ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.community_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.venues ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.users ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.event_stage2_approvals ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.event_approvals ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.event_mentors ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.event_reports ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.event_reference_counters ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;

-- ==========================================================================
-- 3. Revoke direct PUBLIC/anon/authenticated table access; isolate to service_role
-- ==========================================================================

REVOKE ALL ON TABLE
    public.college_settings,
    public.departments,
    public.department_members,
    public.communities,
    public.community_members,
    public.venues,
    public.users,
    public.events,
    public.event_stage2_approvals,
    public.event_approvals,
    public.event_mentors,
    public.event_reports,
    public.event_reference_counters,
    public.notifications
FROM PUBLIC, anon, authenticated;

GRANT ALL ON TABLE
    public.college_settings,
    public.departments,
    public.department_members,
    public.communities,
    public.community_members,
    public.venues,
    public.users,
    public.events,
    public.event_stage2_approvals,
    public.event_approvals,
    public.event_mentors,
    public.event_reports,
    public.event_reference_counters,
    public.notifications
TO service_role;

-- ==========================================================================
-- 4. Revoke EXECUTE on SECURITY DEFINER helper RPCs from PUBLIC/anon/authenticated
-- ==========================================================================

DO $$
DECLARE
    fn_sig TEXT;
BEGIN
    FOREACH fn_sig IN ARRAY ARRAY[
        'is_admin(uuid)',
        'is_executive(uuid)',
        'is_community_lead(uuid, uuid)',
        'is_community_member(uuid, uuid)'
    ]
    LOOP
        IF to_regprocedure('public.' || fn_sig) IS NOT NULL THEN
            EXECUTE format(
                'REVOKE EXECUTE ON FUNCTION public.%s FROM PUBLIC, anon, authenticated',
                fn_sig
            );
        END IF;
    END LOOP;
END $$;

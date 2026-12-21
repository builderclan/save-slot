# Database Migrations Architecture & Operations Guide

This guide details SaveSlot's database migration strategy (**Option A: Timestamped/Sequenced SQL Files with Ledger Table & GitHub Actions**), explaining how schema changes are safely tested in development and deployed to production without data loss or race conditions.

---

## 1. System Overview

Database migrations in SaveSlot use a versioned ledger table pattern:

1. **Migration Files**: Stored under [`migrations/`](../migrations) as ordered SQL files (`001_...sql`, `002_...sql`, etc.).
2. **Ledger Table**: Tracks executed migrations in PostgreSQL (`public._schema_migrations`).
3. **Migration Runner**: [`scripts/migrate.js`](../scripts/migrate.js) executes pending migrations within transactions, guarded by PostgreSQL advisory locks.
4. **CI/CD Automation**: [`.github/workflows/db-migrate.yml`](../.github/workflows/db-migrate.yml) runs migrations upon merge to `main` using repository secrets.

```mermaid
flowchart TD
    subgraph Local [Developer Machine (Dev Environment)]
        DevCode[Write Migration: migrations/00X_xxx.sql] --> DevStatus[pnpm db:migrate:status]
        DevStatus --> DevMigrate[pnpm db:migrate]
        DevMigrate --> DevDB[(Dev PostgreSQL / Supabase)]
    end

    subgraph GitHub [GitHub Actions CI/CD (Prod Environment)]
        PR[Merge PR to main] --> Workflow[db-migrate.yml Workflow]
        Workflow --> LockCheck[Acquire pg_advisory_lock]
        LockCheck --> LedgerCheck[Compare _schema_migrations]
        LedgerCheck --> RunPending[BEGIN -> Run SQL -> INSERT Ledger -> COMMIT]
        RunPending --> ProdDB[(Production PostgreSQL / Supabase)]
        RunPending --> ReleaseLock[Release Lock & Notify]
    end

    subgraph Vercel [Vercel Hosting]
        VercelDeploy[Deploy Web Application]
        Note[Runs Next.js App Router ONLY<br/>Zero DB Migrations in Build Step]
    end

    PR --> VercelDeploy
```

---

## 2. Managing Two Environments: `dev` and `prod`

### Development Environment

- Connected via `.env` or `.env.local` pointing to your development database (e.g. local Docker Postgres or a Dev Supabase project).
- Run commands:

  ```bash
  # Check which migrations are pending vs applied
  pnpm db:migrate:status

  # Preview pending migrations without executing
  pnpm db:migrate --dry-run

  # Apply pending migrations
  pnpm db:migrate
  ```

### Production Environment

- Production database credentials are stored in **GitHub Repository Secrets**:
  - `PROD_DB_HOST` (or `DB_HOST`)
  - `PROD_DB_PORT` (default: `6543`)
  - `PROD_DB_USER`
  - `PROD_DB_PASSWORD`
  - `PROD_DB_NAME` (default: `postgres`)
  - `DB_SSL_REJECT_UNAUTHORIZED` (`false`)
- Migrations deploy automatically when code merges to `main`.
- Can also be triggered manually via GitHub Actions **Run workflow** (`workflow_dispatch`) with environment selection.

---

## 3. Why Migrations Must NEVER Run on Vercel

A common anti-pattern is executing database migrations inside `next build` or serverless API routes on Vercel. In SaveSlot, this is strictly prohibited for the following reasons:

| Risk | Vercel Build / Serverless Migrations | GitHub Actions Workflow (SaveSlot) |
| :--- | :--- | :--- |
| **Concurrent Race Conditions** | Parallel preview builds and production builds execute DDL at the same time, leading to deadlock or corrupted ledger records. | Guaranteed sequential execution (`cancel-in-progress: false`, advisory locks). |
| **Failed Deploys & Dirty State** | If `next build` runs a migration and then fails on a TypeScript error, the DB is already mutated while deployment is aborted. | CI tests (`lint`, `typecheck`, `test`) must pass before production deployment. |
| **Connection Starvation** | Serverless function invocations spin up dozens of ephemeral instances; migrating in handlers exhausts connection limits. | Runs a single dedicated client instance with an advisory lock. |
| **Execution Timeouts** | Vercel build & serverless steps have rigid timeouts (10s - 15s). Large DDL changes can time out mid-execution. | GitHub Actions provides ample job timeouts for transactional DDL. |

---

## 4. How the Ledger Table Works

The migration runner ensures the table `public._schema_migrations` exists:

```sql
CREATE TABLE IF NOT EXISTS public._schema_migrations (
  name VARCHAR(255) PRIMARY KEY,
  applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
```

### Transaction Safety

Each migration `.sql` file is executed inside its own PostgreSQL transaction:

```sql
BEGIN;
-- Migration SQL executed here
INSERT INTO public._schema_migrations (name, applied_at) VALUES ($1, NOW());
COMMIT;
```

If any error occurs, the runner issues an immediate `ROLLBACK;`, reports the line and error message, and exits with code 1. No partial table or column mutations remain.

### Advisory Concurrency Locking

The runner acquires a PostgreSQL advisory lock (`pg_advisory_lock(7429184712)`) before inspecting the ledger and releases it in a `finally` block upon completion. This ensures no two CI runners or developer terminals can migrate the same database concurrently.

---

## 5. Migration Ledger Catalog

| File | Purpose / Scope |
| :--- | :--- |
| `001_initial_schema.sql` | Core schema: `campuses`, `venues`, `communities`, `users`, `events` |
| `002_optional_registration_url.sql` | Makes `registration_url` optional for internal club meetings |
| `003_complete_rls_and_conflict_engine.sql` | Comprehensive Row-Level Security policies & initial conflict check functions |
| `004_fix_rls_recursion.sql` | Resolves circular evaluation in community members RLS policies |
| `005_auth_and_multicampus_hardening.sql` | Multi-campus foreign key relationships and auth hardening |
| `006_community_onboarding.sql` | Community application lifecycle (`pending`, `approved`, `rejected`) |
| `007_add_reviewed_by.sql` | Adds `reviewed_by` auditor tracking to `events` table |
| `008_add_principal_and_vice_principal_roles.sql` | Extends user role enum to support `principal` and `vice_principal` |
| `009_add_target_audience.sql` | Adds `target_audience` cohort array column to `events` |
| `010_add_events_status_start_time_idx.sql` | Composite performance index for rapid date-window calendar queries |
| `011_harden_rpc_and_community_members_rls.sql` | Enforces server-side `auth.uid()` in RPCs & revokes public execution |
| `012_add_auth_rate_limits.sql` | Persistent table for atomic distributed auth rate limiting & lockouts |
| `013_v1_college_system.sql` | Full v1.0.0 college governance schema (`college_settings`, `departments`, `event_stage2_approvals`, `event_approvals`, `event_mentors`, `event_reports`, `event_reference_counters`, `notifications`) |
| `014_rename_tic_to_fic.sql` | Renames internal `tic` role/stage references to `fic` |
| `015_add_department_members.sql` | Adds `department_members` table with RLS policies and active `staff` backfill for department event team permissions |
| `016_add_scheduling_policy_settings.sql` | Adds `allow_sundays`, `campus_open_time`, and `campus_close_time` columns to `college_settings` |
| `017_refine_event_audiences.sql` | Adds structured audience dimensions and backfills department/year intersections, separate faculty/staff groups, and campus-wide College events |
| `018_enforce_unique_hod_assignments.sql` | Enforces 1-to-1 HOD and Acting HOD assignments across departments |
| `019_harden_conflict_engine.sql` | Adds `btree_gist` venue overlap exclusion constraint, `idx_events_audience` GIN index, and revokes `EXECUTE` on `check_venue_conflict` from `PUBLIC`, `anon`, and `authenticated` |

### `v1.0.0` Schema Expansion (Single-College Architecture)

In the `v1.0.0` architecture (dedicated 1-host, 1-DB per college):

- Drops the POC `campuses` table and all `campus_id` foreign keys in favor of a single-row `college_settings` table
- Adds `departments` (with HOD, Acting HOD self/Admin/P-VP toggles)
- Updates `communities` (`scope: internal | external`, `code`), `community_members` (`fic` role), and `users` (expanded roles & `department_id`)
- Updates `events` (`origin_type`, `department_id`, `coordinator_id`, `reference_number`, `academic_year`, expanded status)
- Adds `event_stage2_approvals`, `event_approvals`, `event_mentors`, `event_reports`, `event_reference_counters`, and `notifications`

---

## 6. Authoring a New Migration

1. Create a new sequential `.sql` file in [`migrations/`](../migrations), for example:

   ```bash
   migrations/020_add_event_attendee_limit.sql
   ```

2. Write idempotent SQL where possible:

   ```sql
   -- Migration: 020_add_event_attendee_limit.sql
   ALTER TABLE events ADD COLUMN IF NOT EXISTS max_attendees INT DEFAULT 100;
   CREATE INDEX IF NOT EXISTS idx_events_max_attendees ON events (max_attendees);
   ```

3. Test the migration locally:

   ```bash
   pnpm db:migrate:status
   pnpm db:migrate
   ```

4. Run validation checks:

   ```bash
   pnpm validate
   ```

5. Commit and open a PR. Once reviewed and merged, GitHub Actions safely deploys the change to production.

---

## 7. Disaster Recovery & Rollback Strategy

SaveSlot follows a **forward-fix migration discipline**: because each file executes inside an isolated transaction (`BEGIN...COMMIT`), failed migrations roll back automatically with zero partial state.

### 7.1 Forward-Fix Rollbacks (Production)

If an applied migration needs to be reverted in production:

1. Do **not** delete the existing migration file from git or edit the production ledger manually.
2. Create a new compensating migration file (e.g. `019_revert_event_attendee_limit.sql`) that explicitly drops or restores the schema state.
3. Test locally and deploy through the standard CI/CD workflow.

### 7.2 Recovering from a Stuck Advisory Lock

If a CI runner or development machine crashed mid-execution before releasing the advisory lock (`7429184712`), other runs will pause waiting for the lock.

To diagnose and release:

```sql
-- 1. Check for active advisory locks
SELECT pid, locktype, mode, granted 
FROM pg_locks 
WHERE classid = 7429184712;

-- 2. Unlock explicitly from any active superuser / admin connection
SELECT pg_advisory_unlock(7429184712);
```

### 7.3 Development Ledger Reset

For local development databases only, you can check ledger status or re-run by deleting the specific ledger record:

```sql
-- View applied migrations
SELECT * FROM public._schema_migrations ORDER BY applied_at DESC;

-- Re-enable a specific migration for local re-testing
DELETE FROM public._schema_migrations WHERE name = '012_add_auth_rate_limits.sql';
```

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

# Project Rules • SaveSlot (Campus Events & Scheduling)

## Core

* **Understand Before Changing**: Understand the existing codebase, routes, and component tree before making edits.
* **Smallest Effective Change**: Make the smallest change that solves the problem. Do not modify unrelated code.
* **Reuse Patterns**: Reuse existing components, utilities, database helpers, and UI patterns. Avoid unnecessary abstractions and over-engineering.
* **Human-Looking Craft**: Write clean, readable, maintainable code. Preserve existing comments, docstrings, and types.
* **No AI Clichés**: Avoid generic SaaS templates, neon pulse pills, rainbow gradient stripes, sparkles, and fake metric widgets. Maintain a quiet, high-craft Linear / Apple aesthetic.

## Tech Stack & Conventions

* **Package Manager**: Strictly use **pnpm** (`pnpm run dev`, `pnpm build`, `pnpm add`). Respect `pnpm-lock.yaml`.
* **Framework**: Next.js 16 (App Router with Turbopack) & React 19.
  * Respect Server Components vs. Client Components (`"use client"`).
  * API routes live under `src/app/api/.../route.ts`.
* **Styling**: Tailwind CSS v4 (`@tailwindcss/postcss`) with custom utility classes.
* **Icons & Helpers**: Use `lucide-react` for icons and `date-fns` for date/time formatting.
* **Database**: Supabase Auth & PostgreSQL (`@supabase/ssr`, `@supabase/supabase-js`) with **Drizzle ORM** (`drizzle-orm`, `src/db/schema/`, `withDbRetry`) and SQL migrations under `migrations/`.
  * Never run destructive migrations without permission; verify migration structure with `pnpm db:migrate:check`.
  * Enforce default limits/pagination; avoid unbounded queries and N+1 queries.
* **Validation & Testing**: Use `zod` schemas (`src/lib/validations/`) and `vitest` (`pnpm test`).

## Mobile & UI/UX Standards

* **Mobile-First & Edge-to-Edge**: On mobile viewports (e.g. 360px Galaxy A55):
  * Lists and queues must be edge-to-edge full width with clean hairline dividers (`divide-y`).
  * Never cram wide desktop data tables into narrow screens — render mobile-optimized list rows.
  * Prevent awkward multi-line text wrapping on buttons (`whitespace-nowrap`, responsive stacking).
* **Tactile & Responsive**:
  * Provide active touch feedback (`active:bg-slate-100/70`, `active:scale-[0.98]`).
  * Provide instant visual confirmation and handle loading/empty states cleanly.

## Performance & State

* **Search & Filters**: Debounce or memoize search queries and filter pipelines.
* **Avoid Wasteful Re-renders**: Use `useMemo` / `useCallback` for derived event lists and expensive calculations.
* **Build & Suite Verification**: Verify changes with `pnpm validate` (`db:migrate:check`, `typecheck`, `lint`, `test`, and `build`) before declaring tasks complete.

## Refactoring & Legacy Code

* **Prune Dead Code Proactively**: Remove unused imports, obsolete helpers, and replaced logic.
* **Respect Preserved Markers**: NEVER delete code or comments marked `# DO NOT REMOVE`, `# KEEP`, or `# BACKWARD COMPATIBILITY`.
* **Verify Before Deletion**: Search the entire workspace before deleting any helper or export to ensure nothing else imports it.

## Git & Workflow

* **Branching Model (Two-Tier Trunk / GitFlow-Lite)**:
  * `main`: Production branch. Protected. Direct push blocked. Triggers automated production migrations (`db-migrate.yml`) and production Vercel deployment.
  * `develop`: Integration & Staging branch. Protected. Direct push blocked. All regular work converges here first.
* **The Universal Rule (`feat`, `fix`, `chore`, `refactor`)**:
  * **ALL regular work branches from `develop` and targets `develop` via PR.**
  * **Fork Workflow**: Treat fork `main` and `develop` strictly as mirrors of `upstream` (`builderclan/save-slot`). Always start a fresh topic branch from `upstream/develop` and open the PR from `<fork>:topic-branch` → `builderclan/save-slot:develop`. Never merge work into fork `develop`, never merge `upstream/main` into a topic branch, and never reuse an already-merged branch for follow-up PRs (see `CONTRIBUTING.md`).
  * **Chores are NOT exempt**: Dependency upgrades, tooling updates, and config changes must go through `develop` first to verify builds/tests in preview and avoid lockfile/branch drift.
  * Only production releases target `main` (via PR from `develop` → `main`).
  * **Emergency Hotfix Exception**: Only if production is actively crashing, branch `hotfix/*` from `main`, PR into `main`, and immediately backport `main` into `develop`.
* **Merge Strategies**:
  * **Topic branch → `develop`**: **Squash and Merge** (`gh pr merge --squash --delete-branch`) to maintain clean, atomic, conventional commit history on `develop`.
  * **`develop` → `main`**: **Merge Commit** (`gh pr merge --merge`) to keep exact commit lineage and prevent branch divergence.
* **Atomic Commits Only**: Never bundle unrelated concerns. Keep fixes, features, and refactors separate.
  * **Separate by Layer**: Keep **DB/migrations (`migrations/`, `src/db/`)**, **Types/Validation/API routes**, **Business/Conflict logic (`src/lib/`, `src/server/`)**, **Frontend UI (`src/features/`, `src/components/`, `src/app/`)**, and **Docs (`CHANGELOG.md`, `docs/`)** in separate commits—alongside their matching unit tests—unless a change is a single-file fix.
  * **Single-Concern Check**: Every commit in a Pre-Commit Plan must have one clear `type(scope)` and be independently revertible without reverting unrelated layers. If a proposed commit spans multiple concerns, split it before presenting the plan.
* **Mandatory Pre-Commit Plan**: Before committing, always present a numbered plan showing:
  * Commit message (`type(scope): message`)
  * Target files
  * Purpose
  * **Wait for explicit user approval before staging or committing.**
* **Never Discard User Changes**: Keep user modifications (such as `next.config.ts`) intact.
* **Permissions**:
  * **Always ask before committing.**
  * **Always ask before pushing.**
  * **Always present PR title, description (following `.github/pull_request_template.md`), and target branch before creating a PR.**
  * Update `CHANGELOG.md` under `## [Unreleased]` for user-facing features, fixes, and security changes.
  * Never force-push without explicit permission.

## Communication & Explanation Style

* **Conversations & Technical Explanations**: Explain issues, root causes, and system behavior in clear, natural, human-readable language (plain cause-and-effect and concrete examples) while keeping full technical precision (exact file paths, symbol names, endpoints, schemas, and queries).
* **PR Descriptions (Strict Human-Readable Style — No AI Slop)**:
  * Follow `.github/pull_request_template.md`, lead `## Problem` and `## Solution` with plain-English *why* and concrete behavior, and never narrate the diff file-by-file, folder-by-folder, or commit-by-commit.
  * **One idea per bullet (~25 words max).** Split long compound sentences instead of chaining clauses with commas, parentheses, or semicolons.
  * **NO `**Bold Label**:` prefixes on bullets.** Start directly with a plain verb or subject (e.g. *"Clicking a row opens event details inline..."*, never *"**Inline details**: Clicking a row..."*).
  * **NO AI buzzwords or marketing tone.** Avoid words like *"seamless"*, *"robust"*, *"comprehensive"*, *"alignment"*, *"action-first"*, *"sharply"*, *"centered on"*, or *"directly reachable"*. Write like a teammate skimming on GitHub (read-it-out-loud test).
  * **Use concrete Before → After behavior** instead of implementation jargon (*"changing two filters quickly won't drop the first one from the URL"*, not *"ref-backed pending params buffer"*).
  * Never open bullets with file paths or *"Added/Updated X in Y"*. Include endpoints, migrations, or key symbols only when they orient the reviewer or clarify a contract.
  * Put only non-obvious trade-offs, known edge cases, or unused code left behind under a short `Notes:` list.
  * **Never skip previewing the PR title, body, and target branch for user approval before running `gh pr create`.**

## Completion Checklist (Pre-Commit Verification)

Before declaring a task done or presenting a commit plan:

1. Run `pnpm validate` (`db:migrate:check`, `typecheck`, `lint`, `test`, and `build`) and fix any failures.
2. Run CodeRabbit review (`coderabbit review --agent -t uncommitted`) and fix any bugs or major/minor issues found, then re-verify with `pnpm validate`.
3. Verify the feature or fix end-to-end in the browser across viewports (mobile 360px & desktop 1280px). Do not stop at visual UI changes — submit real actions through the API/database and confirm data flow and persistence work as required (cleaning up any test records afterward).
4. Review `git diff` and `git status`, report changes clearly, and present the Pre-Commit Plan for approval before staging, committing, or pushing.

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->

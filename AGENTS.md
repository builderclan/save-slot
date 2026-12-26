<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

# SaveSlot Rules

- **Stack**: `pnpm` only, Next.js 16 (App Router, Turbopack), React 19 (React Compiler is **not** enabled in `next.config.ts`), Tailwind v4, Drizzle ORM + Supabase Postgres (`migrations/`), `zod` v4, `vitest` v5, `typescript` v6, `eslint` v10, `lucide-react` v1, `date-fns` v4.
- **Gotchas**: Next 16 uses `src/proxy.ts` (not `middleware.ts`). Use `zod` v4 APIs (not v3). `eslint-config-next` v16 enforces `react-hooks/purity` (no `Date.now()` in render/`useMemo`); `eslint.config.mjs` temporarily disables `react-hooks/set-state-in-effect`.
- **UI**: Reuse primitives exported from `src/components/ui/index.ts` (plus `print-layout.tsx`). Always pass an explicit React element to `EmptyState` (`icon={<Icon ... />}`) — `lucide-react` v1 icons are `forwardRef` objects, so component refs (including its default `FolderOpen`) fail `typeof Icon === "function"`. Use `zinc-*` for new/updated UI (`empty-state.tsx`, `notification-banner.tsx`, and some legacy components still use `slate-*`). Keep a quiet Linear/Apple aesthetic — no sparkles, neon pills, or rainbow gradients.
- **Desks**: `/fic`, `/hod`, `/principal`, `/lead` use the full-height `h-[calc(100vh-3.5rem)]` collapsible sidebar shell with inline `?event=<id>` `InternalEventDetailView` (`router.push` to open so Back works; `router.replace` for filters). `/admin` also embeds `InternalEventDetailView` (via local `selectedEvent` state, not `?event=<id>`). For URL updates that might fire back-to-back, follow the `pendingParamsRef` buffering pattern in `use-lead-workspace.ts` / `fic-desk.tsx` (`hod-desk.tsx` and `use-admin-dashboard.ts` currently rebuild from `searchParams` directly).
- **Mobile (360px)**: Edge-to-edge `divide-y` lists (no crammed tables), `whitespace-nowrap` buttons, active touch feedback on interactive rows (`active:bg-zinc-100/70`; `Button` already includes `active:scale-[0.98]`).
- **Database & Auth**: Check session/role via `getCurrentUser()` in `src/server/auth` (respect RLS boundaries). Use Drizzle (`src/db/schema/`, `withDbRetry` in `src/lib/db.ts`), `zod` v4 schemas (`src/lib/validations/`), and `for("update")` row locks inside `db.transaction` for approval-state updates. Never run destructive migrations without permission. Bound all queries (no N+1 or unbounded reads).
- **Safety & Scope**: Understand existing code first and make the smallest change. Keep uncommitted user changes intact. Search before deleting exports. NEVER delete code marked `# DO NOT REMOVE`, `# KEEP`, or `# BACKWARD COMPATIBILITY`.

## Git & PRs

- **Branching**: `main` (prod) and `develop` (staging) are protected. Branch regular work (`feat`, `fix`, `chore`, `refactor`, including dep bumps) fresh from `upstream/develop` (or `origin/develop`) and PR to `develop` (squash merge). Never merge `upstream/main` into topic branches or reuse merged branches. Only releases PR `develop` → `main` (merge commit); emergency hotfixes only if prod is crashing. See `CONTRIBUTING.md`.
- **Atomic Commits**: Split by layer — DB/migrations (`migrations/`, `src/db/`), API/validation, business/conflict logic (`src/lib/`, `src/server/`), UI (`src/features/`, `src/components/`, `src/app/`), and docs (`CHANGELOG.md`, `docs/`) — with matching tests (`__tests__/`).
- **Approvals**: Present a numbered Pre-Commit Plan (`type(scope): message`, files, purpose) and wait for approval before staging, committing, pushing, or force-pushing. Preview PR title, body (`.github/pull_request_template.md`), and target branch before `gh pr create`.

## Writing Style (Chat, Titles, PRs & Changelog)

- **Chat**: Lead with the plain takeaway ("what happened and why it matters") in short, everyday language. Avoid jargon dumps — explain technical terms simply with concrete examples, and mention exact file paths or symbol names only when they help the user locate or check something.
- **Titles (commits & PRs)**: `<type>(<scope>): <lowercase imperative summary>` (≤72 chars, no period). E.g. `feat(lead): rebuild Organizer Workspace as sidebar desk`.
- **PRs**: Follow `.github/pull_request_template.md`, leading `## Problem` / `## Solution` with plain-English *why*.
- **Changelog**: Add user-facing changes under `## [Unreleased]` (`### Added` / `Changed` / `Fixed` / `Security`).
- **Bullets**: For PR descriptions, keep one idea per bullet (~25 words max), no `**Bold Label**:` prefixes, and no filler buzzwords (e.g. *"seamless"*, *"robust"*, *"comprehensive"*). Use concrete Before → After behavior without internal names (`pendingParamsRef`, `Date.now()`) or file-by-file narration. Put only non-obvious trade-offs/edge cases/leftover dead code under `Notes:`. (Existing `CHANGELOG.md` entries use `**Bold Label**:` prefixes — don't rewrite them.)
- **Bad**: `**URL Sync**: Implemented ref-backed pending params buffer for seamless filter alignment.`
- **Good**: `Changing two filters quickly won't drop the first one from the URL.`

## Done Checklist

1. Run `pnpm validate` (`db:migrate:check`, `typecheck`, `lint`, `test`, `build`).
2. For non-trivial changes, run `coderabbit review --agent -t uncommitted` and fix verified issues (re-run `pnpm validate` after fixes). If `coderabbit` is unavailable, report it explicitly.
3. For UI/mutation changes, verify in the browser at `360px` and `1280px` using a local/dev account, confirm real API/DB persistence where relevant, and clean up any test data.
4. Review `git diff` / `git status` and present the Pre-Commit Plan.

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->

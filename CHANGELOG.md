# Changelog

All notable changes to the SaveSlot project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### Fixed

- **Admin Floating Toast (`/admin`)**: Replaced the inline top-of-page notice banner in `/admin` with the shared floating `NotificationBanner` (`variant="toast"`) so save, cancel, and delete confirmations stay visible regardless of scroll position, matching `/lead`, `/principal`, `/fic`, and `/hod`.

### Removed

- **Legacy Admin Endpoints, Auth Shim & Unused Validation Schemas**: Removed unused `POST /api/admin/events/[id]/status` (replaced by `/api/principal/events/[id]/{approve,reject}`), duplicate `PATCH /api/admin/venues` (use `PATCH /api/admin/venues/[id]`), the `@/lib/auth` re-export shim, and unused v0 schemas (`ProposeEventSchema`, `UpdateEventStatusSchema`, `UpdateVenueSchema`, and redundant `FundingSourceEnum`, which also gives clearer `400` validation errors on invalid `ClosureReportSchema.fundingSource`). Ported executive approval/rejection route tests and live `WorkspaceEventSchema` / `UpdateVenueFullSchema` checks.

### Added

- **Admin Event Cancel & Cancelled Cleanup (`POST /api/admin/events/[id]/cancel`, `/admin`)**: Added a quiet **Danger Zone** at the bottom of the Admin event detail view matching Communities/Departments — **Cancel Event** for `published` / `needs_reschedule` events (releases the venue slot, preserves reference number and audit trail, notifies creator/Stage 2/executives, and logs `event.cancelled`), and **Delete Event** for `draft`, `rejected`, and `cancelled` events (also enabled in `AdminEventsList` rows and `DELETE /api/admin/events/[id]`).
- **Configurable Advance Notice Period (`024_add_lead_time_settings.sql`, `GET /api/policy/scheduling`, `/admin`)**: Added an **Enforce Advance Notice Period** toggle (default ON) and **Minimum Notice Period (Days)** input (`1–365`, default `7`) in Admin **College Settings** while leaving the conflict engine and venue overlap constraint unchanged. Turning enforcement off preserves the saved day count, adds an explicit server-side `PAST_DATE` guard on submissions, exposes the active notice policy to non-admin roles via `GET /api/policy/scheduling`, and updates all lead/principal validation messages, `DatePicker` bounds/presets (in campus timezone), and duplicate/create-mode starting dates dynamically.
- **Lead Workspace Cursor Pagination (`GET /api/workspace/events`, `/lead`)**: Added opt-in keyset cursor pagination (`limit`, `cursor`, `status`, `category`, `search`, `communityId`, `sortDir` → `{ events, overdueReports, nextCursor, hasMore, counts }`) backed by `src/server/workspace/pagination.ts` (preserving the default response when unpaginated), and wired exact sidebar counts, debounced server-side search & status/category filtering, and **Load more** (20/batch) into `/lead`.
- **HOD Summary & Cursor-Paginated Events API (`GET /api/hod/summary`, `GET /api/hod/events`)**: Reused the shared Stage 2 summary and keyset cursor-pagination handlers for `/api/hod/summary` and `/api/hod/events` (supporting HOD and active Acting HOD access), and wired `/hod` sidebar/tab totals, debounced server-side history search & status filtering, and **Load more** (20/batch) across **Review Inbox**, **Closure Reports** (Pending & Completed), and **Reviewed History**.
- **FIC Summary & Cursor-Paginated Events API (`GET /api/fic/summary`, `GET /api/fic/events`)**: Added shared Stage 2 summary and keyset cursor-pagination handlers (`src/server/stage2/pagination.ts`), mounted them at `/api/fic/summary` and `/api/fic/events` (`view=inbox|reports|reports_completed|history`, `status`, `search`, `sortDir`, `limit`, `cursor`), and wired `/fic` sidebar/tab totals, per-community counts, debounced server-side history search & status filtering, and **Load more** (20/batch) across **Review Inbox**, **Closure Reports** (Pending & Completed), and **Reviewed History**.
- **Principal Summary & Cursor-Paginated Events API (`GET /api/principal/summary`, `GET /api/principal/events`)**: Added compact executive summary counts (`inbox`, `reports`, `masterScheduleActive`, `masterScheduleAll`, `history`, `departments`, `communities`) and a keyset cursor-paginated executive events endpoint reusing `src/server/admin/cursor.ts` (`view=inbox|reports|schedule|history`, `category`, `search`, `includeCompleted`, `sortDir`, `limit`, `cursor`), and wired `/principal` sidebar totals and **Load more** pagination (20/batch) to them.
- **Admin System Summary & Cursor-Paginated Endpoints (`GET /api/admin/summary`, `GET /api/admin/events`, `GET /api/admin/events/summary`)**: Added a compact admin/principal overview summary endpoint returning exact database counts and campus hours (paired with lazy directory tab loading in `/admin`), a cursor-paginated admin events endpoint (`scope`, `group`, `status`, `category`, `search`, `sortDir`, `limit`, `cursor`), and opt-in cursor pagination plus server-side search/filters on `GET /api/admin/users`, `GET /api/admin/communities`, and `GET /api/admin/departments`.
- **Load-Test Seeder & Runners (`scripts/seed-loadtest.js`, `scripts/loadtest/`)**: Added a guarded, tagged bulk demo seeder (`--scale=small|medium|large`, `--dry-run`, `--cleanup`) and zero-dependency Node.js load/profile scripts for benchmarking local production builds.
- **Layered Top-Right Toast Stack (`ToastProvider` / `useToast`)**: Added a pure-CSS notification stack in `src/components/ui/toast-provider.tsx` mounted in the root layout that groups identical toasts with a popping `×2`/`×3` counter badge, layers distinct toasts of the same type as a card queue (`error` → `warning` → `success` → `info`) that expands vertically on hover or keyboard focus with **Clear all**, pauses countdown timers on hover/focus, and keeps error toasts open until dismissed.
- **Virtual / Online-Only Events**: Added an **Online / Virtual event** toggle and optional **Meeting Link** input to `ProposeEventModal` (`StepSchedule`), made `venueId` optional when `isVirtual` is `true` in `WorkspaceEventSchema`, and skipped physical venue locks in `POST /api/workspace/events` and `PUT /api/workspace/events/[id]` (storing `locationName: "Online"`).
- **Academic-Year Bulk Dossier Packet (`/reports/summary/print`)**: Added a **Dossier Packet** export button on `/reports/summary` that carries the active filters into a print-ready A4 multi-dossier page (bounded to 50 events per packet with a clear truncation banner) reusing `EventDossier` with page breaks and one shared print toolbar for single-file NAAC/NBA PDF export.
- **Duplicate as Draft in Lead Workspace (`/lead`)**: Added a **Duplicate as draft** action to the event row menu that opens `ProposeEventModal` pre-filled with the event's host, co-hosts, category, audience, venue, description, budget, mentors, and poster while appending `(Copy)` to the title and resetting the date to 8 days ahead as a new proposal (without excluding the original event from conflict checks).
- **Public iCal Subscription Feed (`GET /api/events/feed.ics`)**: Added a public, filterable RFC 5545 `.ics` subscription endpoint (supporting `originType`, `communityScope`, `departmentId`, `community`, and `category`) and a **Subscribe** popover on the desktop notice board filter bar so students can copy the feed URL, subscribe in Google Calendar or Apple/Outlook (`webcal://`), or download `.ics`.

### Changed

- **Public Calendar UI, Time-Grid Week View & Event Drawer (`/`)**: Refined the public notice board header (3-column grid lock on `xl+`, anchored `Today`/`<`/`>` controls, header Subscribe button synced with active host/department filters, and tablet `768px` overflow fixes), redesigned the mobile/tablet navigation menu (solid portaled panel, full-screen backdrop scrim, shorter labels matching desktop, `40px` rows, Escape close, and full email/role layout), aligned desktop/mobile filter bar heights with accurate overlapping week counts, switched Month view to full-height soft category-tinted pills (softening `Arts` from pink to rose), converted Week view (`md+`) to a scrollable `7 AM–10 PM` time grid with overlap packing and live current-time line (keeping the mobile day stream), standardized Board cards to `16:9` media frames with neutral category-icon fallbacks, and converted event details into a right-side drawer (desktop/tablet) / bottom sheet (mobile) with synced enter/exit motion.
- **Single-Query Auth Session Resolution (`resolveAuthSessionForUser`)**: Collapsed the 4 parallel database queries executed after Supabase Auth into 1 type-safe Drizzle query with derived `json_agg` subqueries joined onto the user row (filtering inactive users up front, sorting community/department scopes deterministically by `name, id`, and failing loudly on malformed JSON), relieving `DB_POOL_MAX=2` connection-pool pressure with identical session output.
- **Closure Report Executive Approval**: Closure reports now move through FIC/HOD verification to Principal/VP final approval before an event is marked completed. Revision requests reset host verification, notify the organizer and reviewers, and require the full review cycle again.
- **Zod v4 Format Helpers & Status Badge Cleanup**: Migrated deprecated Zod v3 `.email()`, `.url()`, and `.uuid()` calls (32 sites across `src/lib/validations/index.ts` and 4 API routes) to top-level Zod v4 `z.email()`, `z.url()`, and `z.uuid()` (preserving `.trim()` ordering via `.pipe(...)`). Replaced duplicated status style maps in Admin Community and Department detail views with the shared `StatusBadge` component (preserving `Pending FIC` / `Pending HOD` labels), added the missing `Draft` label in `/reports/summary`, and aligned `docs/API_REFERENCE.md` workspace payload field names (`departmentId` / `communityId`).
- **Unified FIC & HOD Stage 2 Desks (`/fic`, `/hod`)**: Consolidated duplicated FIC and HOD desk shells, Inbox, Closure Reports, Reviewed History, and status formatters into shared components under `src/features/stage2/` while preserving thin compatibility wrappers (`FicDesk`, `HodDesk`, `Fic*View`, `Hod*View`). Fixed pagination overwrite merging and URL buffering on `/fic`, added active-tab-first detail lookup and history filter rollback on `/fic`, added stale-verification guards and dead `?event=` cleanup (gated on active tab readiness so deep links aren't dropped prematurely) on `/hod`, fixed double-firing initial `"completed"` report filter notifications on `/fic`, fixed filtered empty-state copy in `/fic` history, collapsed unanimous joint-decision pills consistently on desktop and mobile, aligned `/hod` Inbox and History UI polish with `/fic` (including a History **Refresh** button and **`Approve`** label), and unified report-refresh error messaging.
- **Shared Desk Sidebars, Error Boundaries & Leaf Utilities**: Extracted reusable `DeskNavSidebar` across `/admin`, `/principal`, `/lead`, `/fic`, and `/hod` (standardizing `aria-current="page"`, collapsed accessible labels, focus rings, group dividers, and mobile overflow fades, and removing misplaced `tablist`/`tab` roles on `/principal`). Added shared `RouteErrorView`, missing `/hod` loading/error boundaries, `useFloatingPortal` for `DatePicker`/`TimePicker`/`Select`, `usePendingSearchParams` URL buffering (also fixing unbuffered tab/entity switches in `/admin` and `/hod`), `mergeById`/`upsertById` with overwrite semantics in `src/lib/collections.ts`, `DEFAULT_CAMPUS_TIMEZONE` in `src/lib/timezone.ts`, `toDate` in `src/features/events/utils.ts`, and reused `isValidUuid` on `/principal`. Migrated remaining `slate-*` classes in `EmptyState`, root layout, global error, and not-found pages to `zinc-*`.
- **Performance & Database Indexes (`023_optimize_hot_path_indexes.sql`)**: Added 8 targeted/partial indexes covering active community memberships, Stage 2 department/community approvals, event ownership/department filters, and auth rate-limit pruning, and dropped 3 redundant/unused indexes (`idx_events_status_start_time`, `idx_events_status`, `idx_auth_rate_limits_updated_at`). Cached `Intl.DateTimeFormat` instances in `src/lib/conflicts/timezone.ts`, narrowed conflict-engine event columns (keeping API-compatible fields), and cached parsed booking bounds via `WeakMap` in `scanner.ts`. Scoped `GET /api/admin/users/[id]`'s membership aggregation to the requested user, batched Stage 2 bump recipients outside the `FOR UPDATE` loop in `bumpCollidingEventsForCollegeTx()`, removed the 3-table `ILIKE` search pre-query in `reports/summary.ts`, replaced heavy barrel imports (`@/features/events`, `@/features/reports/components`) with direct imports, gated `EventDetailModal` on selection, and added `requestAnimationFrame` + passive capture scroll listeners to `DatePicker`, `TimePicker`, and `Select`.
- **Dead Code & Unused Provider Cleanup**: Removed replaced admin views and edit modals (`AdminArchiveView`, `AdminEditCommunityModal`, `AdminMetricsRow`, `CommunityAssignmentsSelector`), unused lead/events components (`LeadStatsRow`, `FilterBar`, `PrintLayout`, unused `Card*` subcomponents), unused barrel files and API wrappers, dead conflict-engine exports, unreachable JSX branches, and a legacy role fallback. Unmounted the unused global `ToastProvider` from the root layout, moved shared admin types into `src/features/admin/types.ts`, and switched `src/app/api/admin/venues/[id]/route.ts` from `@/lib/auth` to `@/server/auth`.
- **Narrower Queries for Calendar Feed & Reports Summary (`GET /api/events/feed.ics`, `GET /api/reports/summary`)**: Selected only the columns needed for iCal entries (via a minimal `IcsFeedEvent` type) and summary register rows, skipping unused large text fields and cutting `p95` latency against the 2,894-event dev dataset from `1,195ms → 99ms` (`feed.ics`) and `1,228ms → 336ms` (`reports/summary`) with identical output.
- **Admin Master Calendar Redesign & Directory Pagination (`/admin`)**: Rebuilt Master Calendar as a cardless edge-to-edge date-rail list matching `/lead`, split **Active** into **Live & upcoming** first and **Awaiting report / reschedule** below (10 events per batch with independent **Load more** buttons), placed `cancelled` and `rejected` events inside **Archive**, replaced client-only non-date sorts with server-backed **Oldest first / Newest first** ordering, and added **Load more** pagination (20/batch) with debounced server-side search/filters to **User Accounts**, **Communities**, and **Departments**.
- **FIC Desk Polish (`/fic`, `/fic?tab=history`, `/fic?tab=communities`)**: In **Review Inbox**, simplified the count badge to just the number and replaced the stacked category/club/ref pills with a single muted subtitle line under the title. In **Reviewed History**, renamed **Stage 2 Sign-Off** to **Decision**, simplified desktop Event rows to title + muted `Category · Club` subtitle (removing extra badges and reference codes from the table), collapsed unanimous joint decisions into a single pill, shortened headers, count badge, search placeholder (**Search events...**), and filter label (**All Statuses**), showed muted **Ended** for past published events, and aligned labels to `text-xs`. In **Communities**, replaced the three stacked pills above each club name with a quiet `Scope · Category` subtitle and simplified the count badge to just the number.
- **HOD Desk Polish (`/hod?tab=department`, `/hod?tab=history`)**: Removed the department code badge and redundant `STAFF` pills, shortened **Primary HOD Active** to **HOD Active**, aligned leave cover buttons with `/principal` (**Activate Cover** / **Deactivate Cover**), simplified count badges to just the number, changed **+ Add Member** to a quiet outlined button without the eligible-count badge, dropped the member-row avatar circle, and cleaned up the slide-over drawer (**Add Team Member**, **Coordinator | Staff**). In **Reviewed History**, renamed **Stage 2 Sign-Off** to **Decision**, dropped the repeated department prefix on single-approver pills, shortened table headers and filter label (**All Statuses**), showed muted **Ended** for past published events, and aligned labels to `text-xs`.
- **Lead Workspace Polish (`/lead`)**: Aligned the overdue closure-report banner on one desktop row with a concise **File report** / **View N overdue** secondary button (replacing the truncated brown pill); switched **+ Propose event** to a quiet secondary button so **File report** stands out on overdue rows; replaced internal **Stage 2 review** status text with **FIC review** / **HOD review** / **Host review**; clarified **Waiting on:** labels with the approver role (e.g. `IEEE FIC`, `CSE HOD`); excluded ended events with overdue reports from the **Live on campus** count. Polished `ClosureReportModal` with no header icon and a hairline divider, pinned footer buttons outside the scroll container, shared custom `Select` for funding source and mentor type (hiding amount and spending notes when **No Cost** is selected), cleaner **Budget & Spending** / **Event Summary** / **Key Outcomes** labels, live minimum-character counters, and `tabular-nums` alignment.
- **Event Detail Modal Cleanup (`EventDetailModal`)**: Removed the duplicate origin pill and top-bar reference code, dropped the floating `Safe-Slot Conflict-Free` poster badge, moved **Overview** above the organizer/approval info, replaced the bordered approval card (initials squares and `Sign-Off` / `Campus Lead` pills) with a quiet footer meta row including the reference number, folded venue capacity into plain subtitle text, and aligned modal labels to `text-xs`.
- **Calendar Month View & Filter Bar Polish (`/`)**: Counted only the active month's events in the desktop toolbar (`5 in Dec`) instead of total loaded events; hid the redundant `All Dates` filter while in Month view; renamed `All Origins` to `All Hosts` and `Search club or venue...` to `Search events...`; removed the stacked colored dots from the `Categories` button; toned down the navbar **Staff Login** button from solid black to a quiet outlined style so it doesn't overpower the public calendar. In the Month grid, muted out-of-month day cells (`bg-zinc-50/90`, `text-zinc-400`), styled ended event pills in neutral gray, allowed desktop event titles to wrap to two lines, and bumped tiny `10px`/`11px` labels to `text-xs`.
- **Proposal Modal Redesign (`ProposeEventModal`)**: Rebuilt the proposal wizard on an 8-point grid and 4-size type scale (`20 / 14 / 12 / 11px`) with a fixed desktop height (`sm:h-[min(680px,calc(100vh-4rem))]`) so header, stepper, and footer stay pinned across steps. Split **Proposal Summary** into a dedicated **Step 5** tab with quick **Edit** links back to each section, tightened Step 4 to remove scroll on desktop, added field-level inline validation errors directly under inputs, and replaced `"Stage 2"` button copy with dynamic **Submit for FIC Approval** / **Submit for HOD Approval**.
- **Calendar & Notice Board Micro-Interactions**: Added subtle cover image hover zoom on `EventCard`, fade-in transitions when stepping months (`MonthView`) or weeks (`WeekView`), popover entrance animation and checkmark pop feedback on `SubscribeCalendarButton`, and crisp active press states on copy actions.
- **Pure-CSS Motion Foundation & Navigation Polish**: Added missing CSS keyframes for existing `animate-in`, `fade-in`, `zoom-in-95`, and `slide-in-from-*` utilities plus a global `prefers-reduced-motion: reduce` rule in `src/app/globals.css`, redesigned `NotificationBanner` floating toasts as crisp white top-right cards (`top-16 right-4 sm:right-6`), added a sliding active pill indicator to the `Month` / `Week` / `Board` view switcher, added entrance animation to the desktop account menu, and added subtle badge pop, chevron nudge, and `Select` checkmark pop animations.
- **Modularized Server Reports Layer**: Split the 1,404-line `src/server/reports/index.ts` into focused modules (`shared.ts`, `closure.ts`, `dossier.ts`, `summary.ts`, `verify.ts`) with `index.ts` as a backward-compatible barrel re-export.
- **Standardized Auth Imports**: Updated remaining `@/lib/auth` imports in `src/app/` and `src/features/auth/api.ts` (and matching tests) to the canonical `@/server/auth` module.

### Fixed

- **Principal Queue Badge Accuracy & Poster Loading (`/principal`)**: Aligned inbox queue badges with live conflict, blocker, audience overlap, lead-time, and policy-warning results instead of labeling unchecked or conflicting proposals as **Safe Slot**, and marked the detail poster image for eager loading to clear the LCP warning.
- **Mobile Month Grid, Select Form ID & Admin Label**: Prevented `Dec 1` / `Jan 1` day labels from wrapping inside narrow 360px Month grid cells (showing compact numeric dates on mobile and keeping `MMM d` on `sm+`), added deterministic IDs to `<Select>`'s hidden native `<select>` element to clear DevTools form-field warnings, and standardized the `admin` role display label to **Admin** across Admin and Principal views.
- **SSR Session Isolation & `EmptyState` Default Icon**: Scoped `AuthContext`'s in-memory session cache to the browser so server-rendered requests cannot leak sessions between visitors, and updated `EmptyState` to render `lucide-react` v1 `forwardRef` default icons safely without crashing.
- **Admin Route Row Locks, Duplicate Errors & Member Checks**: Extracted `extractPgErrorInfo()` in `src/lib/db.ts` so Drizzle-wrapped `23505` unique-constraint violations return `400` instead of `500` across user and community routes; locked `DELETE /api/admin/venues/[id]` and `DELETE /api/admin/departments/[id]` with `FOR UPDATE` (blocking deletion for active/completed bookings and linked events/co-host approval history); locked the Principal emergency Acting HOD toggle and rejected `actingHodUserId` reassignment (`403`); filtered inactive leads/FICs out of admin community queries; and validated target users in `POST /api/admin/communities/[id]/members` and `leadId` in `POST /api/principal/communities`.
- **Public Meeting Link Redaction**: Stripped `virtual_link` from `formatPublicCampusEvent()` so private meeting links are not returned on public notice-board responses.
- **Campus Timezone Alignment & Conflict Validation**: Updated `getAcademicYear()` (and reference-number generation) and bulk dossier date filters (`src/server/reports/dossier.ts`) to use the campus timezone instead of UTC; rejected inverted multi-day conflict ranges (`end <= start - 24h`) using DST-safe `+24h` math; and emitted `AUDIENCE_OVERLAP` advisories for non-venue clashes even when the first overlap is a venue clash.
- **Login Redirects & QR Verification Decoding**: Preserved query strings on `returnTo` redirects in `src/proxy.ts`, aligned `/reports/*` redirects to `?returnTo=` (with `?next=` accepted on `/login`), caught malformed percent-encoding on `/verify/[...code]`, and removed double-decoding in `getPublicVerifyPayload()`.
- **Principal Search Filters & Desk Layout Polish (`/principal`)**: Wired debounced server-side `search` and `category` filtering on **Master Calendar** and `search`, `outcome`, and `reviewerId` filtering on **Decision History** (clearing stale cursors whenever filters change), aliased `/principal?tab=calendar` to **Master Calendar**, kept **Departments** and **Communities** table headers visible while scrolling, made the inline **Add Community** form scrollable on short screens, and narrowed the `360px` mobile tab fade so **Calendar** stays readable.
- **Principal Search Filters & Desk Layout Polish (`/principal`)**: Wired debounced server-side `search` and `category` filtering on **Master Calendar** and `search`, `outcome`, and `reviewerId` filtering on **Decision History** (clearing stale cursors whenever filters change), aliased `/principal?tab=calendar` to **Master Calendar**, kept **Departments** and **Communities** table headers visible while scrolling, made the inline **Add Community** form scrollable on short screens, and narrowed the `360px` mobile tab fade so **Calendar** stays readable.
- **Principal Master Calendar Live Published Slice (`/principal`)**: Added a dedicated `status = 'published' AND end_time > NOW()` query (`asc(start_time)`, limit 200) to `GET /api/principal/queue` and SSR so future unpublished events no longer hide live published events on the Principal Master Calendar.
- **Principal Queue Integrity & URL Sync (`/principal`)**: Added dedicated `pending_executive` and `pending_report_verification` queries (oldest first, limit 200 each) to `GET /api/principal/queue` and SSR so refreshing no longer hides pending approvals or closure reports, filtered SSR community leads to `status = 'active'`, folded the `college_settings` timezone query into the SSR `Promise.all`, guarded directory updates with `mutationVersionRef`, surfaced refresh errors as toasts, and buffered URL updates with `pendingParamsRef`.
- **Admin Overview Counts & Drizzle Subquery Alias**: Fixed `/admin` System Summary showing `0 active` when historical events exceeded the client slice or included past non-published statuses, and explicitly qualified `"communities"."id"` in `GET /api/admin/summary` so Drizzle single-table prefix stripping no longer flags every community as missing a Lead or FIC.
- **Transactional Submission Preconditions**: Moved `validateSubmissionPreconditions()` inside `client.transaction(...)` in `POST /api/workspace/events` and `PUT /api/workspace/events/[id]` (matching `submit/route.ts`) so concurrent proposals cannot slip past the overdue closure-report gate.
- **Collision-Resistant Event Slugs**: Replaced the 4-digit `Date.now()` suffix in `slugifyTitle()` with a 6-character random hex suffix (`crypto.randomBytes(3)`).
- **Actionable Notification Deep Links & Visibility Polling**: Clicking notifications in `NotificationBell` now opens the relevant desk drawer (`/hod?event=`, `/fic?event=`, `/principal?event=`, or `/lead?event=`) based on notification type and role (falling back to `/events/[id]` for dual-role or general notices), background tabs pause the 60s poll until visible again, and the mobile inbox popover now uses a fixed viewport-inset layout (`fixed left-3 right-3 top-14`) so it no longer clips off the left edge at `360px`.
- **Pending Stage 2 Edit & Withdrawal Guards**: Saving a `pending_stage2` proposal back to `draft` now logs a `withdrawn_to_draft` audit entry and notifies assigned Stage 2 approvers; editing & resubmitting a `pending_stage2` proposal notifies previously approved co-hosts that re-approval is needed; deleting a `pending_stage2` proposal runs inside a row-locked transaction and alerts assigned Stage 2 approvers (with `eventId: null` so the notice survives deletion).
- **Public Notice Board Windowing & Active Lead Filter**: Added a default rolling date window (start of the previous month onward) and optional `startDate`/`endDate` query filters (`400` on invalid dates) to `GET /api/events` and `/` so past events cannot crowd upcoming events off the notice board, and filtered the `/` `leadName` lookup to active community leads (`status = 'active'`).
- **Event Detail Login Redirect**: Updated unauthenticated redirects on `/events/[id]` from `?next=` to `?returnTo=` so users return to the requested event after signing in.
- **Executive Cancellation Notifications**: Included Principal and Vice Principal accounts alongside Stage 2 approvers when an organizer cancels a published event.
- **Principal Desk Inbox, Sidebar & Modal Polish**: Made the `/principal` review pane container-responsive (`@lg:grid-cols-3` specs, `@2xl:flex-row` action bar) with non-wrapping buttons and audience pills so it no longer breaks at ~1024px widths; standardized inbox and sidebar typography to a 3-size scale (`24 / 14 / 12px`); removed the duplicate desktop lead-notice badge, shortened `By submission date` to `Oldest first`, renamed `Inspect Live Notice` to `Preview Notice` (with a poster hover hint), and moved **+ New Event** to the top of the sidebar in a neutral style. Simplified the shared `RejectionModal` presets into single-line toggle chips (`aria-pressed`), fixed the double-period join when combining presets, and linked textarea labels. Updated `PrincipalCollegeEventModal` to use a neutral `CalendarPlus` icon instead of purple `Sparkles`, clearer copy (**New College Event**), responsive mobile date/time fields (`grid-cols-1 sm:grid-cols-3`), linked labels, and consistent focus/type styles.
- **Principal Governance Communities Table & Alignment (`/principal?tab=communities`)**: Loaded active `lead` and `fic` member names in `/principal` and `GET /api/principal/queue`, replaced the Communities table columns with **Name**, **Type**, **Lead**, **FIC**, and **Description** (dropping code badges and using `Not assigned` / `No description` fallbacks, matching **Departments** to `Not assigned`), aligned sticky header/drawer padding with the table columns, simplified count badges, and standardized Governance typography to `text-sm` / `text-xs`.
- **Principal Governance Departments Polish (`/principal?tab=departments`)**: Renamed the rightmost column from **Leave Cover** to **Action**, changed the toggle button pair to **Activate Cover** / **Deactivate Cover** (mobile: **Activate** / **Deactivate**) with an inline **Active** pill next to the cover name, removed repeated **No cover** labels on unassigned rows, and removed department code badges to match **Communities**.
- **Principal Decision History Alignment & Host Fallback (`/principal?tab=history`)**: Aligned the toolbar, table, and pagination bar left edges (`px-4 sm:px-6 lg:px-10`), simplified column headers (**Event**, **Host**, **Date**, **Verdict**, **Reviewed By**, **Remarks**) and count badge, removed repetitive initials squares/avatars, unified typography to `text-sm` / `text-xs`, loaded `department` on initial SSR render so department events display their real host instead of `Campus Community`, and wrapped the mobile filter bar so `Search...` no longer clips at `360px`.
- **Principal Master Calendar Polish (`/principal?tab=master-schedule`)**: Aligned toolbar and table left edges (`px-4 sm:px-6 lg:px-10`), fixed host fallback to show department names and **College Event** instead of `Campus Community`, added a muted **Ended** pill for past events when **Hide Completed** is toggled off (instead of showing **Live**), dropped the club initials square, shortened column headers (**Event**, **Host**, **Venue**, **Date**, **Status**) and count badge, and standardized typography to `text-sm` / `text-xs`.

## [1.4.0] - 2026-12-26

### Added

- **Admin Audit Log (`admin_audit_logs`)**: Added migration `020_add_admin_audit_logs.sql` (RLS-isolated append-only audit table with rollback SQL) and `recordAdminAudit()` helper recording actor snapshots and secret-stripped metadata for user lifecycle, department/Acting HOD toggles, college settings, and event deletions.
- **Health Check Endpoint & Env Validation**: Added `GET /api/health` (`SELECT 1` readiness probe returning `200`/`503` with `Cache-Control: no-store`) and lazy Zod environment validation in `src/lib/config/env.ts`.

### Changed

- **Community FIC Desk (`/fic`) Redesign**: Rebuilt `/fic` as a dedicated full-height collapsible sidebar workspace (`src/features/fic/`) matching `/hod`, `/lead`, and `/principal`, with grouped **Approvals** (`Review Inbox`, `Closure Reports`), **Records** (`Reviewed History`), and read-only **Scope** (`Communities`) views. Added inline event details (`?event=<id>` with Back-button support), `pendingParamsRef` URL sync, `Pending` / `Completed` closure report filtering, history search/status filtering, route-level `loading.tsx` / `error.tsx` boundaries, and removed the unused legacy `Stage2Desk` component (keeping `stage2Api` shared with `/hod`).
- **Lead / Organizer Workspace (`/lead`) Redesign**: Rebuilt `/lead` as a full-height sidebar workspace matching `/hod` and `/principal`, with grouped **Proposals** and **Events** sections, a top-of-sidebar club switcher showing per-club action counts, and a top-right **Propose event** button.
- **Action-First Event Triage**: Replaced the summary stat cards with an edge-to-edge date-rail list that groups action-required items first, highlights overdue published events as **Report due**, names pending Stage 2 approvers (`Waiting on:`), and supports clicking any row to open full event details inline (`?event=<id>`) with contextual organizer actions.
- **Actionable Closure Reminders**: Replaced the text-only overdue banner with direct per-event **File report** actions and moved the overdue submission warning to Step 1 of the proposal wizard so organizers see it before filling out the form.
- **Design-System Alignment**: Extended `StatusBadge` to cover every event workflow state (`pending_stage2`, `pending_executive`, `needs_reschedule`, `report_due`, `pending_report_verification`, `completed`) and reused shared UI primitives across `/lead` filters, actions, empty states, and the closure report modal.

### Fixed

- **Approval & Audit Trail Formatting**: Replaced em dashes in stage labels (`Stage 2 (HOD)` / `(FIC)`, `Report (FIC)` / `(HOD)` / `(Principal)`), missing approver fallbacks (`Unknown`), and empty remarks cells (blank) in `ApprovalLogTable`.
- **UI & Accessibility Polish (`/fic`, `/hod`, `/lead`, `/admin`)**: Replaced raw `status.replace(/_/g, " ")` badges in Stage 2 desks with the shared `StatusBadge` component (fixing `"pending stage2"`), removed the nested `<main>` landmark inside `/lead`, and prevented awkward mid-badge wrapping on community membership pills in the Admin User Accounts table.
- **Active Community Membership Filtering**: Added `status = 'active'` filters to `community_members` lookups in `GET /api/events`, `GET /api/principal/queue`, Stage 2 `hod`/`fic` queues, and `GET /api/admin/users` (list and detail) so inactive memberships are excluded.
- **Clean Sign-Out Redirect & Notification Polling Guard**: Signing out now performs a full navigation to `/` instead of refreshing the current protected route, preventing `/lead` from redirecting to `/login?error=lead_required` and `/reports/summary` from staying visible after logout. Paused `NotificationBell` requests while signed out or signing out to eliminate stray `GET /api/notifications` `401` errors.
- **Admin User Concurrency Guards**: Prevented HOD assignments during Auth account deletion and made user status audit actions reflect the locked profile state.
- **Database Pool Stability**: Stopped `withDbRetry` and idle pool error handlers from tearing down the shared PostgreSQL pool on single-query transient errors; the pool is now recreated only when closed/ended.
- **Public Verification Stage 2 Signers**: Updated `/verify` to match the current Stage 2 approval stage labels (`stage2_fic`, `stage2_hod`) so approved events display their full approval chain.
- **Event Status Endpoint Validation**: Rejected unsupported status values (such as `"pending_executive"`) with `400` in `POST /api/admin/events/[id]/status` instead of silently treating them as rejections.
- **Campus Timezone Lead-Time Check**: Computed the 7-day proposal notice rule in the configured campus timezone during submission, matching executive approval around midnight.
- **UUID Parameter Validation**: Returned `400` instead of `500` on malformed `[id]` route parameters across admin, workspace, notification, and report endpoints.
- **Back Navigation from Event Details**: Opening an event inline inside `/lead` now pushes a browser history entry so the Back button returns to the proposals list instead of leaving `/lead`.
- **Filter URL Sync & Live Deadlines**: Rapid filter changes no longer overwrite each other in the URL, toast dismissal timers no longer cut newer notifications short, and unreported published events automatically transition to **Report due** when they end.
- **Responsive Status & Loading Polish**: Kept event status visible across `sm`–`md` screen widths and aligned loading/error screens and empty-state icons with the redesigned layout.

### Security

- **PostgreSQL TLS Verification Default in Production**: Changed `resolveSslConfig()` in `src/lib/db.ts` to default `rejectUnauthorized` to `true` when `NODE_ENV=production` (matching `docs/SELF_HOSTING.md`) unless explicitly opted out with `DB_SSL_REJECT_UNAUTHORIZED=false`.
- **API Validation, Stage 2 `401`s & Private Cache Headers**: Validated `UpdateCollegeSettingsSchema.timezone` against IANA timezones (`400` on invalid values), changed unauthenticated Stage 2 `/api/hod/*` and `/api/fic/*` responses from `403` to `401`, added `Cache-Control: private, no-store` to `/api/auth/me`, `/api/hod/queue`, `/api/fic/queue`, `/api/principal/queue`, and `/api/workspace/events`, and wrapped `decodeURIComponent` in `/api/verify/[...code]` to return `400` on malformed percent-encoding.
- **Supabase RLS & Helper RPC Lockdown**: Added migration `022_harden_rls_policies.sql` revoking direct `PUBLIC`, `anon`, and `authenticated` table privileges across all 14 application tables and `EXECUTE` on the `is_admin`, `is_executive`, `is_community_lead`, and `is_community_member` `SECURITY DEFINER` RPCs, keeping all database access server-side via Drizzle ORM.
- **Inactive Account & Community Assignment Guards**: Signed out inactive/unprovisioned users on `403` login without clearing the login rate-limit bucket, blocked inactive accounts and added per-IP rate limiting on `POST /api/auth/reset-password/confirm`, validated community route UUIDs (`400`), blocked deleting communities referenced by any event or co-host approval record, and restricted community lead/FIC assignments to active accounts (with FICs limited to `fic`, `staff`, or `hod`).
- **Admin Event Delete & User Safety Guards**: Restricted `DELETE /api/admin/events/[id]` to `draft` and `rejected` events (`409` for published/completed/pending events), blocked admin self-deactivation on `PATCH /api/admin/users/[id]` (`400`), and blocked deleting users assigned as HOD or Acting HOD (`409`).
- **Supabase Admin API User Management**: Migrated `/api/admin/users` creation, metadata sync, deactivation/reactivation (via `ban_duration`), and deletion off raw `auth.users` / `auth.identities` SQL onto a server-only Supabase Admin client (`SUPABASE_SERVICE_ROLE_KEY`), with compensating rollback when DB provisioning fails.
- **Dual-Bucket Rate Limiting & Endpoint Throttling**: Added separate IP-only (`25`/15m) and IP+email (`5`/15m) login rate-limit buckets so campus NAT users stop locking each other out while password spraying is blocked, added throttling on `POST /api/auth/reset-password/request` and `GET /api/verify/[...code]`, and added throttled pruning of expired `auth_rate_limits` rows.
- **Content-Security-Policy & Auth Hardening**: Added a baseline `Content-Security-Policy` header in `next.config.ts`, raised password minimum length to 10 characters (max 128) for newly created and reset passwords, neutralized leading whitespace/tab/CR-prefixed formula cells in CSV exports, blocked `/\` open redirects in `/auth/callback`, standardized auth/reset redirect origins on `NEXT_PUBLIC_APP_URL`, and added optional `DB_SSL_CA` support for strict PostgreSQL TLS verification.

## [1.3.0] - 2026-12-21

### Added

- **Conflict Engine DB Hardening, Venue Day Timeline & Quick Reschedule**: Added migration `019_harden_conflict_engine.sql` (`btree_gist` exclusion constraint `events_no_overlapping_active_venue_bookings`, `idx_events_audience` GIN index, and revoking `EXECUTE` on legacy `check_venue_conflict` from `PUBLIC`, `anon`, and `authenticated`), lightweight `dayBookings[]` returned with conflict checks, the compact `VenueDayTimeline` strip in `StepSchedule`, server-side `campusTimezone` wiring into `/principal`, a 1-click **Suggest Safe Slot** action in `PrincipalInboxView` to pre-fill the decline modal, and a guarded PostgreSQL integration test (`engine.integration.test.ts`).

- **Conflict Engine v2**: Added shared conflict constants (`ACTIVE_BOOKING_STATUSES`, `SOFT_HOLD_STATUSES`, `DEFAULT_LEAD_TIME_DAYS`), structured `severity` / `reasons[]` and ordered `conflictingEvents` / `conflictingAudienceEvents` lists (up to 5 each), explicit `VENUE_NOT_FOUND`, `VENUE_INACTIVE`, `PAST_DATE`, and `VENUE_SOFT_HOLD` vs `VENUE_HARD_CONFLICT` classification, and a pure in-memory safe-slot gap scanner (`findSafeSlots`) that replaces 6–8 sequential DB queries with 2 parallel batched queries and ranks alternative venues by best-fit capacity with `fixes` tags. Updated `StepSchedule` and `PrincipalInboxView` to distinguish tentative holds, render `fixes` tags, and accept an optional `campusTimezone` prop.

### Fixed

- **Build Noise (`getCurrentUser`)**: Re-threw Next.js `DYNAMIC_SERVER_USAGE` signals in `getCurrentUser()` (`src/server/auth/index.ts`) so cookie-reading dynamic routes (`/fic`, `/hod`, `/lead`, `/reports/summary`) build cleanly without false error logs.

- **Admin Community & Department Detail Stale-State Fixes**: Cleared previous entity data, errors, active tab, filters, and inline edit states immediately when switching `communityId` or `departmentId`, guarded fetches and post-save callbacks with selection-generation and request-sequence refs so out-of-order responses or stale saves cannot overwrite the currently selected entity, preserved the loaded view with an error notice on background refresh failures (falling back to the error state when no notice handler is provided), ensured post-save refreshes finish before triggering parent updates so success notices are not dropped, and made Student Lead and Faculty-in-Charge inline editors mutually exclusive in `AdminCommunityDetailPanel` (matching `AdminDepartmentDetailPanel`).

- **Conflict Engine Timezone & UI Trust Fixes**: Computed 7-day lead-time notice consistently in the campus timezone (`Asia/Kolkata` fallback) across conflict checks, executive approvals, college event creation, and the Principal Inbox (`differenceInCampusCalendarDays`). Rejected zero-duration (`startTime === endTime`) requests in `ConflictCheckSchema` and `checkEventConflicts`, added an explicit **"Ends next day"** toggle in `StepSchedule` so reversed same-day times (e.g. 4 PM → 2 PM) show **Invalid Duration** instead of silently creating a 22-hour overnight event, unified the default scheduling policy and logged settings query failures, cleared stale conflict results on check failures/event switches with inline retry in `ProposeEventModal`, removed the contradictory green "Safe Slot Verified" state when scheduling policy warnings exist, and surfaced all conflict and policy warnings (including Sunday and after-hours notices) alongside structured audience labels in `PrincipalInboxView`.

## [1.2.0] - 2026-12-20

### Added

- **1-to-1 HOD & Acting HOD Governance**: Enforced unique `hod_user_id` and `acting_hod_user_id` assignments across departments (partial unique indexes and `hod_user_id <> acting_hod_user_id` check constraint in migration `018_enforce_unique_hod_assignments.sql`), cross-column exclusivity and department-membership validation in department and user admin APIs (`409` on conflict), and department-filtered HOD/Acting HOD dropdowns in `AdminDepartmentModal` and `AdminDepartmentDetailPanel`. FIC ↔ Community remains many-to-one.

- **Internal Event Detail Page (`/events/[id]`) & Inline Desk Views**: Added an auth-gated two-column event detail view (`InternalEventDetailView`) displaying full schedule, venue, organizers/audience, budget/finance, `Post-Event Closure Report` (prioritized immediately after `Overview` when submitted), `Approval & Audit Trail`, `Mentors`, and a **Printable Dossier** link. Embedded the view inline inside Principal Desk (`?event=<id>`) and Admin Console (`Master Calendar`) with background dossier hydration (`GET /api/reports/events/[id]`), routed Stage 2 and Lead workspaces to `/events/[id]`, and added a signed-in **Full Details** link to `EventDetailModal`.

- **Inline User Provisioning in Admin Setup Modals**: Added `+ New HOD` / `+ New Staff` triggers in `AdminDepartmentModal` and `+ New Lead` / `+ New FIC` triggers in `AdminAddCommunityModal` so admins can provision accounts without losing modal context, with stacked-dialog `Escape`/`Tab` scoping and automatic selection of eligible created users.
- **Admin Console Overview (`?tab=overview`)**: Added a two-column **Console Overview** as the default `/admin` landing view (`AdminOverviewView`) featuring a prioritized **Needs Attention** queue (unassigned department HODs, communities missing a Lead or FIC, events awaiting approval or rescheduling, and inactive venues with 1-click entity chips and `?status=pending` deep links), **Quick Actions** wired to creation modals, and a compact **System Summary**.
- **Admin Community Detail Workspace**: Clicking a community in `/admin` now opens a centered, tabbed detail panel (`?tab=communities&community=<id>`) with inline Student Lead and Multi-FIC assignment, **Members**, **Events** (`All` / `Active` filter), and **Settings** (inline profile/links form + Danger Zone), backed by `GET /api/admin/communities/[id]` returning bounded members and recent events.
- **Admin Department Detail Workspace (`#149`)**: Clicking a department in `/admin` now opens an inline two-column detail panel (`?tab=departments&dept=<id>`) with inline Primary HOD and Acting HOD (Leave Cover) assignment, Event Team management, bounded department users and recent events, and status/deletion controls, backed by `GET /api/admin/departments/[id]` and grouped `team_count` on `GET /api/admin/departments`.
- **Audience Conflict Refinement**: Event audiences now combine department scope, student-year selection, and separate Faculty/Staff groups. Audience clash warnings compare actual intersecting populations (for example, ECE 1st years do not clash with CSE 1st years or ECE 2nd years); College events target the full campus.

### Changed

- **Notifications Inbox (`NotificationBell`)**: Added click-to-open navigation (`/events/[id]`) with automatic mark-read, an `All` | `Unread` filter toggle, semantic type icons, exact timestamp tooltips, `Escape` key dismissal with focus restoration, and smooth popover transitions.
- **HOD Desk (`/hod`) Redesign**: Replaced the single-column `Stage2Desk` view on `/hod` with a dedicated sidebar-nav desk (`HodDesk`, `HodNavSidebar`, `HodInboxView`, `HodReportsView`, `HodHistoryView`, `HodDepartmentView`) featuring a collapsible desktop icon rail, URL-synced tabs and inline `InternalEventDetailView` (`?tab=...&event=...`), `Pending`/`Completed` closure report filters, searchable history table with mobile edge-to-edge rows, and a full-width `Department & Team` workspace with `<UserAvatar />` rows, 1-click inline role switching (`Coordinator` ↔ `Department Staff`), and an animated slide-over same-department Roster drawer.
- **Public Calendar (`/`) Redesign**: Redesigned the root campus notice board into a full-width layout by removing the left sidebar in favor of a slim `DesktopFilterBar` (search, multi-select `Categories` popover, origin, department, and horizon filters), a clickable `MiniCalendar` date-picker popover on the navbar date heading, URL-synced view/date/filter state (`?view=`, `?date=`, `?origin=`, `?dept=`, `?horizon=`, `?q=`), hairline `MonthView` and `WeekView` grids, edge-to-edge mobile day agendas, and `BoardAgendaView` with a **Cards | List** density toggle.
- **Desk Event Inspection**: Removed `EventDetailModal` from Principal Desk, Admin Console, HOD/FIC Stage 2 Desk, and Lead/Staff Workspace in favor of inline desk detail views and `/events/[id]`, while keeping the public `EventDetailModal` on `/`.

- **Unified Master Calendar & Archive**: Consolidated the separate `Event Archive` sidebar tab into `Master Calendar` (`AdminEventsView`) using an **Active / Archive / All** scope toggle with `?tab=archive` URL compatibility, refreshed timestamp evaluation on reload, and tightened mobile sidebar tab spacing.
- **Principal Desk Redesign**: Synced `/principal` (`PrincipalNavSidebar`, `PrincipalInboxView`, `PrincipalReportsView`, `PrincipalScheduleView`, `PrincipalHistoryView`, `PrincipalHistoryList`, and `PrincipalGovernanceView`) to the pure-white cardless layout with a collapsible desktop sidebar icon rail (`localStorage`-persisted), inline `Approvals` collapse toggle, cardless split Review Inbox with dynamic lead-notice status, and edge-to-edge hairline tables across Reports, Master Calendar, Decision History, and Governance.
- **Collapsible Admin Sidebar**: Added a collapsible desktop icon rail (`w-16` / `w-60 xl:w-64`, persisted in `localStorage`) to `AdminSidebar`, unified the mobile active tab underline to indigo, set the `/admin` shell canvas to `bg-white`, and removed unused user props.
- **Departments & Communities Workspaces**: Synced `/admin` Academic Departments, Communities & Chapters, and both inline detail views (`AdminDepartmentDetailPanel`, `AdminCommunityDetailPanel`) to the pure-white cardless layout with single-row sticky toolbars, edge-to-edge hairline dividers, balanced horizontal padding, single-pass scope counts, and cardless tabbed detail sections.
- **Event Archive Workspace**: Streamlined `/admin` Event Archive into a pure-white cardless table matching Master Calendar, with a single-row sticky toolbar, dedicated **Type** column, `endDate` displayed under **Concluded On** with `tabular-nums`, edge-to-edge dividers with balanced side padding, live-region result counts (`role="status"`), and separated empty states.
- **Master Calendar & Delete Confirmation Modal**: Streamlined `/admin` Master Calendar into a pure-white cardless table with a single-row sticky toolbar, dedicated **Type** column, human-readable status labels, edge-to-edge dividers with balanced side padding, separated empty states, and a cleaner aligned `AdminConfirmDeleteModal` displaying the full target title and subtitle without redundant badges.
- **User Accounts & Provisioning Modals**: Redesigned `/admin` User Accounts into a pure-white cardless table with edge-to-edge dividers, responsive full department names on desktop (`lg+`), single-row toolbar with single-pass role counts, separated empty states, and streamlined Provision/Edit User modals (`maxWidth="xl"`, password visibility toggle, and community linking removed from initial provisioning).
- **Campus Facilities Workspace**: Streamlined `/admin` Campus Facilities into a pure-white cardless layout with a single-row sticky toolbar, edge-to-edge table dividers with balanced side padding and fixed column proportions, separated zero-facility and filtered-empty states, compact mobile rows, and accessible status toggles.
- **College Settings Workspace**: Redesigned the `/admin` College Settings view with a cardless pure-white `max-w-6xl` two-column section layout, a floating bottom `Reset` / `Save Settings` dock that appears only on unsaved changes, a curated IANA timezone selector, safe `http:`/`https:` logo thumbnail preview, dynamic academic year preview, and `beforeunload` unsaved-changes protection.
- **Unified Directory Detail & Static Admin Sidebar**: Aligned both Communities and Departments detail views to a single-line `<nav aria-label="Breadcrumb">` 2nd navbar, centered `max-w-5xl` tabbed workspace, and static desktop `AdminSidebar` scrolling; streamlined the Communities list into a 5-column scannable table with separated search/filter empty states.
- **Streamlined Academic Departments List (`#149`)**: Simplified the Departments table to four scannable columns (`Department`, `Approval Authority`, `Event Team`, `Status`), aligned department code badges, separated search-empty states from zero-department states, and added keyboard and modified-click navigation.

### Fixed

- **Department Staff Read-Only Workspace (`#177`)**: Restricted proposing, editing, submitting, cancelling, withdrawing, and filing closure reports on department events to department `coordinator` members, HODs / Acting HODs, and executives. Non-coordinator `staff` keep read-only visibility of department events (including previously created events) while assigned `coordinatorId` owners retain closure-report access; overdue closure-report blocks now exclude events the user is no longer authorized to submit.
- **Approval Audit Log**: Display each audit record's actual stage and avoid duplicate Stage 2 entries without hiding separate joint-event approvals.
- **Login Layout**: Reduced excess space above the mobile sign-in form, enlarged input and password-toggle targets, displayed BuilderClan copyright on mobile, removed a nested main landmark, and kept overflowing desktop forms reachable.
- **Public Calendar Readability & Card Layout**: Increased contrast for secondary text, replaced filtered-empty calendar grids with a compact no-results state, and tightened event cards with shorter media bands and a four-column wide-screen grid.
- **Department Team Scoping & Audit Role Labels**: Scoped `GET` and `POST /api/admin/departments/[id]/members` strictly to active users belonging to the target department (returning `400` on cross-department assignments), returned `avatarUrl` for team member rows, and formatted `HOD`/`FIC` actor roles in uppercase inside `ApprovalLogTable`.
- **Public Calendar (`/`) Audit Fixes**: Fixed dangling `•` host separators on Department/College events in mobile Month and Week agendas (`getEventHostLabel`), synced mobile `WeekView` day selection with navbar `Today` / `Prev` / `Next` controls, prevented desktop `WeekView` time wrapping, made the sidebar `Clear` category filter hide all events instead of showing all, and aligned `EventCard` clock typography (`tabular-nums`), mobile scroll behavior, and search input accessibility attributes.
- **Navbar Profile Dropdown**: Fixed the truncated role badge in the desktop avatar menu (`"Campus"` → `"IT Admin"`, `"College"` → `"Principal"`, `"Head"` → `"HOD"`, etc.), removed duplicate center-bar navigation links, and added a **Reset Password** shortcut alongside destructive-hover **Sign out**.
- **Student Lead Role Enforcement & Admin Modal Polish**: Restricted community Student Lead selectors and `POST`/`PATCH /api/admin/communities` validation to `lead` accounts only, and widened `AdminDepartmentModal` (`maxWidth="lg"`) with single-line `Acting HOD` labels so dropdowns align cleanly.
- **Lead Workspace Pending Filter**: Clicking the "Pending Review" card now shows events in `pending_stage2`, `pending_executive`, and `needs_reschedule` instead of an empty list.

## [1.1.0] - 2026-12-11

### Added

- **Department Target Audience (`#126`)**: Event proposers can now select active registered department codes (such as `CSE` or `ECE`) under Target Audience in the proposal modal, with server-side validation against active departments and conflict-engine overlap detection when checking `All Students` events.
- **Reopen Completed Closure Reports (`#114`)**: Principals and Vice Principals can now view completed closure reports in the Reports tab and reopen any accepted report for revision if a documentation issue is found later.
- **Configurable Scheduling Policy**: Admins can now set campus open/close hours and toggle Sunday scheduling warnings under College Settings. Events proposed on Sundays or outside campus hours display an advisory notice in the schedule step without blocking submission.
- **Department Event Teams**: Admins, Principals, and HODs can now manage an explicit event team for each department—adding faculty or student coordinators and removing members—from both the Admin Console and the HOD Approval Desk.

### Changed

- **4-Step Propose Event Modal**: Split the proposal wizard's overloaded first step into **Basics** (title, category, compact primary host, description) and **Audience & Co-Hosts** (target audience cohorts, collapsible department filters, and collapsible searchable joint co-hosts), and enabled **Save Draft** from Step 2 onward.
- **Performance & Faster Desk Loading (`#120`)**: Trimmed initial client bundle sizes by lazy-loading modals and inactive tabs across the Notice Board, Lead Workspace, Stage 2, Principal, and Admin desks, eliminated duplicate data fetching on the Principal Desk, and added loading skeletons for event dossiers and verification pages.
- **Codebase Cleanup & Consistent Auth Responses (`#122`)**: Standardized API authentication errors (`401` when signed out, `403` when lacking role access) and consolidated duplicated revision and venue modals along with large list views.

### Fixed

- **Propose Event Modal UX & Accessibility**: Hid **Estimated Budget (INR)** when **Planned Funding Source** is `"No Cost"`, disabled **Continue** on Step 3 while schedule blockers or invalid durations are active (eliminating duplicate error banners), fixed mentor row keys, and added `:focus-visible` rings, `aria-live` alerts, and an unsaved-changes discard confirmation on close.
- **Transient DB Connection Timeouts & False 401s**: Fixed database retry detection so Drizzle-wrapped connection timeouts and socket errors are properly retried instead of failing immediately and returning false `401 Unauthorized` responses during concurrent page loads, and raised the default pool connection timeout from 5s to 10s.
- **Multi-Community User Assignments (`#128`)**: Admins can now assign multiple communities with independent per-community roles (`lead`, `fic`, `member`) to teachers and student leads in `/admin` User Accounts, and edit or remove individual community memberships without wiping other assigned roles.
- **Premature Closure Reports (`#113`)**: Organizers can no longer file a post-event closure report before an event has ended—the **File Report** action is now hidden until the event's end time passes, and the API rejects early submissions.
- **Department Event Access Control**: Club leads and students can no longer propose official department events just because a department is listed on their profile. Only HODs, Acting HODs, department staff, executives, and explicitly assigned department team members can now select a department as the primary host.
- **Accessibility & Mobile 360px Polish (`#121`)**: Standardized modals with keyboard `Escape` closing, focus trapping, and proper screen-reader labels, added accessible labels to search controls, and fixed horizontal overflow on 360px mobile screens for the notification inbox and report tables.
- **Error Handling & Export Safety (`#122`)**: Sanitized CSV export filenames, mapped password-reset errors to clear user messages, surfaced notification read-status errors instead of failing silently, and added a fallback when copying event links.

### Security

- **Public Event Payload & Verification Privacy**: Stripped budget, funding source, override/rejection/cancellation reasons, and internal user IDs from public `GET /api/events` responses and the Notice Board SSR payload, and limited public `/verify/[...code]` responses to approved Lead, FIC/HOD, and Executive signatories from the current submission cycle.
- **Conflict Check Auth, Transactional Locking & Query Bounds (`#119`)**: Required sign-in before checking slot conflicts so unpublished event schedules stay private, prevented host-header reflection in password-reset links, moved legacy event submission and status routes onto transactional workflows with venue locking, added query limits and UUID validation, and batched bulk database updates.

### Removed

- **Legacy Lead Event Routes**: Removed the duplicate `/api/lead/events*` endpoints. Event proposal creation, listing, editing, and withdrawal now use `/api/workspace/events*` exclusively.
- **Unused Legacy Helpers (`db.ts`, `eventsApi`)**: Dropped the old raw-SQL `query()` and `withTransaction()` helpers from `src/lib/db.ts` (everything now runs on Drizzle ORM) along with the unused `eventsApi` methods (`getLeadEvents`, `propose`, `update`, `withdraw`, `updateEventStatus`) that were replaced by `workspaceApi` and `adminApi`.

## [1.0.1] - 2026-12-05

### Changed

- **Events Explorer Sidebar Redesign**: Flattened the desktop Notice Board sidebar with hairline dividers, compacted `Calendars` into a 2-column keyboard-accessible grid, and replaced `Host Origin` pills with side-by-side `Select` dropdowns (`#102`).
- **Dependencies & CI**: Updated runtime/dev dependencies and GitHub Actions (`#94`–`#101`), and tuned Dependabot with grouped minor/patch updates, a 3-day npm cooldown, and major-version guards (`#103`).

### Security

- **RFC 5545 iCalendar Escaping**: Added `escapeIcsText()` in `src/lib/calendar-export.ts` to escape backslashes, semicolons, commas, and CR/LF newlines across `.ics` exports, resolving 3 CodeQL `js/incomplete-sanitization` alerts (`#104`).

## [1.0.0] - 2026-12-04

### Added

- **Single-College v1.0.0 Foundation & Admin Console**: Migrated schema (`013_v1_college_system.sql`) for college departments, communities, venues, and IT & Ops Admin Console (`departments`, `communities`, `users`, `venues`, `settings`, `all-events`, `archive`).
- **Faculty-in-Charge (FIC) & Multi-Stage Approval Workflow**: Renamed TIC to FIC (`014_rename_tic_to_fic.sql`) and implemented Lead → FIC → HOD → Principal approval & rejection queues with emergency Acting HOD cover switches.
- **Closure Reports & QR Verification**: Added post-event closure report submission, verification workflow, A4 printable event dossiers, summary registers, and public QR verification (`/verify/[...code]`).
- **Public Notice Board Filters**: Added Origin and Department filters and origin badges to the public Notice Board.
- **Principal Governance Tabs & Admin Redesign**: Redesigned Admin Console with navbar avatar dropdown and role-isolated redirects; aligned Principal sidebar with Admin Console and split Governance into `Departments` and `Communities` tabs.
- **CI/CD & Security Automation**: Added CodeQL security scanning, Dependabot, and hardened GitHub Actions workflows.

### Fixed

- **Docker Build & Runtime Configuration**: Upgraded Docker base image to `node:22-alpine`, forwarded all `NEXT_PUBLIC_*` build-time variables (including `NEXT_PUBLIC_CAMPUS_NAME`), removed empty runtime Supabase overrides, and standardized Compose naming to `saveslot` / `saveslot-web`.
- **Demo Personas**: Updated quick-demo login personas to v1.0.0 institutional accounts.

## [0.3.0] - 2026-10-26

### Added

- **Single-Instance Institutional White-Labeling**: Centralized campus configuration (`src/lib/config/campus.ts`) with smart acronym (`extractAcronym`) and URL slug derivation (`slugify`) driven by `NEXT_PUBLIC_CAMPUS_*` environment variables.
- **Dynamic Brand Injection**: Injected institutional identity into navigation, authentication views, SEO metadata, web manifest, sitemaps, and `.ics` calendar exports.
- **Admin Workspace Loading Skeleton**: Added a 2-column sidebar loading skeleton (`src/app/admin/loading.tsx`) eliminating Cumulative Layout Shift (CLS).

### Changed

- **Next.js & Vitest Engine Upgrades**: Upgraded Next.js to `16.4.3` and Vitest to `5.0.5`.
- **Response Headers Modernization**: Updated `X-XSS-Protection: 0` per OWASP guidance and removed `preload` from `Strict-Transport-Security`.
- **Read-Path Campus Optimization**: Removed database mutation writes from `getPrimaryCampusId()`, caching resolved UUIDs in memory.
- **Slug Derivation Synchronization**: Aligned slug and acronym extraction across migration scripts and `scripts/seed.js`.

### Fixed

- **Principal Event Creation UI Leak**: Restricted Notice Board `isPrivileged` guard in `src/features/events/hooks/use-notice-board.ts` to Community Leads and Admins, preventing Principals from seeing the "Create Event" button and aligning UI with backend RBAC.
- **Open Redirect Vulnerability**: Rejected backslash normalization bypasses (`/\evil.com`) in `src/app/login/page.tsx`, strictly enforcing URL origin checks.
- **Auth Rate-Limiter Race Conditions**: Replaced multi-step read-then-write checks in `src/lib/rate-limit.ts` with atomic PostgreSQL upserts (`.insert().onConflictDoUpdate().returning()`), explicit `::timestamptz` casts, and rolling-window L1 cache preservation.
- **Multi-Tenant Campus Isolation Leaks**: Added missing tenant guards in `src/app/api/lead/events/route.ts` (returns `403 Forbidden` for unassociated accounts) and rendered an empty desk view on `src/app/principal/page.tsx` when `campusId` is absent.
- **Server-Side 409 Conflict Guard**: Enforced server-side double-booking and calendar-day lead-time policy validation on lead event proposals and edits.
- **TimePicker & DatePicker Accessibility**: Added keyboard navigation (`ArrowUp`/`ArrowDown`/`Enter`/`Space`/`Escape`/`Tab`), portal auto-scroll synchronization on mount, and Escape focus restoration.
- **DatePicker Preset Safety Guard**: Blocked date presets from selecting dates preceding `parsedMinDate`.
- **Card Interactive Trapping**: Fixed click delegation in `<Card isClickable>` to allow nested buttons and links to trigger naturally.
- **Admin Triage Filter Reset**: Auto-reset community filter to `"all"` when a selected club's pending proposals reach zero.
- **Production Seed Guard Bypass**: Corrected account query filters in `scripts/seed.js` to strictly preserve live accounts in production.

### Security

- **RPC Identity Verification**: Revoked client-supplied `p_admin_id` and enforced server-side `auth.uid()` in `approve_community()` and `reject_community()` (migration `011`).
- **RPC Public Execution Revocation**: Revoked `EXECUTE` privileges on community administrative RPCs from `PUBLIC`.
- **Client-Side Privilege Escalation Guard**: Hardened `community_members_insert` RLS policy to strictly require `role = 'member'`.
- **Stored XSS Protocol Whitelisting**: Enforced `SafeUrlSchema` on event posters and RSVP links, rejecting dangerous protocols (`javascript:`, `data:`).
- **Public Data Leakage Protection**: Restricted public `/api/communities` queries strictly to `status = 'approved'`.
- **Error Response Sanitization**: Stripped internal error stacks and database details from 500 error responses across all public and administrative API routes.

---

## [0.2.0] - 2026-10-19

### Added

- **Domain-Colocated Feature Slices (`src/features/`)**:
  - `src/features/admin/`: Full vertical slice for Admin Console (views, modals, stats, sidebar controls, tests, and API).
  - `src/features/lead/`: Full vertical slice for Community / Club Lead workspace (proposal wizard steps, views, modals, tests, and API).
  - `src/features/principal/`: Full vertical slice for College Principal Desk (split-view desk, triage inbox, schedule calendar, audit history, and rejection modals).
  - `src/features/events/`: Full vertical slice for Student Notice Board & Campus Events (month view, week view, mini-calendar, event card, filter bar, detail modal, category badge, and API).
  - `src/features/conflicts/`: Typed client and contract for the SafeSlot automated venue conflict prevention engine.
  - `src/features/venues/`: Dedicated client for campus facility lookups and management.
  - `src/features/auth/`: Centralized authentication and password reset API client.
- **Centralized Typed HTTP Client (`src/lib/api-client.ts`)**:
  - Reusable fetch wrapper with automatic JSON serialization, defensive error unwrapping, and custom `ApiException`.
- **Domain Custom Hooks**:
  - `useAdminDashboard()`: Encapsulates URL query synchronization, dataset loading per tab, and modal state transitions.
  - `useLeadWorkspace()`: Encapsulates lead event filtering, search, sorting, and proposal withdrawal.
  - `useNoticeBoard()`: Encapsulates multi-category filtering, date horizons, search, and deep-link event selection.
- **Centralized Design System Tokens (`src/app/globals.css`)**:
  - Mapped theme color tokens (`--color-card`, `--color-surface-hover`, `--color-danger`, `--color-success`) into the Tailwind CSS v4 `@theme` engine.
  - Explicit font bindings for `Inter` (`--font-sans`) on body and `JetBrains Mono` (`--font-mono`) on code elements.
  - Reusable UI utilities (`.btn-base`, `.btn-primary`, `.btn-secondary`, `.btn-danger`, `.btn-ghost`, `.input-base`, `.select-base`, `.card-surface`, `.focus-ring`).
- **Proposal Wizard Modularization**:
  - Decomposed 869-line monolithic modal into independent step components: `step-details.tsx`, `step-schedule.tsx`, and `step-poster.tsx`.

### Changed

- **App Router Orchestrators**:
  - `src/app/admin/page.tsx`: Shrunk from 759 lines to 240 lines (-68%) by delegating state to `useAdminDashboard`.
  - `src/app/lead/page.tsx`: Shrunk from 469 lines to 260 lines by delegating state to `useLeadWorkspace`.
  - `src/app/page.tsx`: Cleanly imports `NoticeBoardClient` from `@/features/events`.
- **Pure Component Layer (`src/components/`)**:
  - Refined to strictly contain shared design system primitives (`src/components/ui/`) and the root layout shell (`src/components/layout/`).
- **Validation Types (`src/lib/validations/`)**:
  - Exported Zod-inferred TypeScript input/output contracts for strict end-to-end type safety.

### Fixed

- **Desk View Loading Waterfall & Skeleton Flashing**:
  - Encapsulated the root student notice board (`page.tsx`) and its skeleton (`loading.tsx`) into an isolated `(board)` route group.
  - Eliminated root-level Suspense fallback leakage into `/principal`, `/admin`, and `/lead`, ensuring desk views immediately display their dedicated loading skeletons without flashing the student calendar view.
- **Lead Workspace Layout & Skeleton Width Consistency**:
  - Synchronized the live Lead Workspace container (`src/app/lead/page.tsx`) width (`max-w-7xl mx-auto w-full px-4 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-6`), page background (`bg-slate-50/50`), and elevated card container with `src/app/lead/loading.tsx`, eliminating layout shifts and matching the skeleton screen's visual boundaries.

### Removed

- **Legacy Facade Directories**:
  - Deleted `src/components/admin/` (views colocated in `src/features/admin/components/`).
  - Deleted `src/components/lead/` (views colocated in `src/features/lead/components/`).
  - Deleted `src/components/principal/` (views colocated in `src/features/principal/components/`).
  - Deleted `src/components/events/` and `src/components/notice-board/` (views colocated in `src/features/events/components/`).
- **Redundant Static Assets**:
  - Pruned duplicate icons (`public/icon.png`, `public/apple-icon.png`, `public/favicon.ico`) in favor of Next.js App Router metadata conventions.

---

## [0.1.0] - 2026-10-18

### Added

- **Multi-Persona E2E User Journey Test Suite**:
  - Comprehensive vitest suite covering Student, Club Lead, Principal, and Campus Admin flows.
- **Principal & Vice Principal Desk**:
  - Master schedule, approval inbox, and decision history with multi-campus role-based access control.
- **Automated SafeSlot Conflict Engine**:
  - Microsecond-level double-booking and cohort quiet-hour detection algorithms.
- **Edge Incremental Static Regeneration (ISR)**:
  - 60-second revalidation pipeline for public campus notice boards.

[Unreleased]: https://github.com/builderclan/save-slot/compare/v1.2.0...HEAD
[1.2.0]: https://github.com/builderclan/save-slot/compare/v1.1.0...v1.2.0
[1.1.0]: https://github.com/builderclan/save-slot/compare/v1.0.1...v1.1.0
[1.0.1]: https://github.com/builderclan/save-slot/compare/v1.0.0...v1.0.1
[1.0.0]: https://github.com/builderclan/save-slot/compare/v0.3.0...v1.0.0
[0.3.0]: https://github.com/builderclan/save-slot/compare/v0.2.0...v0.3.0
[0.2.0]: https://github.com/builderclan/save-slot/compare/v0.1.0...v0.2.0
[0.1.0]: https://github.com/builderclan/save-slot/releases/tag/v0.1.0

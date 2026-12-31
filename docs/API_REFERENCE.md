# SaveSlot — REST API Reference

**System:** SaveSlot REST API  
**Version:** `1.1.0`  
**Protocol:** HTTPS / JSON  
**Auth:** HTTP-Only Cookie (`saveslot_session`)  
**Validation:** Zod 4  

---

## 1. Conventions & Status Codes

All routes sit under `/api/*`, validate inputs with Zod, and serve a dedicated single-college instance (no multi-tenant `campus_id` routing).

| Status | Meaning | When It Happens |
| :--- | :--- | :--- |
| `200 OK` | Success | Read, update, approval, report submission, or login |
| `201 Created` | Created | New event proposal, department, community, venue, or user |
| `400 Bad Request` | Validation error | Malformed JSON, Zod error, or invalid state transition |
| `401 Unauthorized` | Not signed in | Missing or expired session cookie |
| `403 Forbidden` | Blocked / Not allowed | Wrong role, or **overdue post-event report block** |
| `404 Not Found` | Missing | Target record does not exist |
| `409 Conflict` | Clash / Race condition | Soft/hard venue overlap or `FOR UPDATE` collision |
| `429 Too Many Requests` | Rate limited | 5 failed login attempts in 15 minutes |

---

## 2. Public Endpoints (No Login Required)

### 2.1 `GET /api/events`

Returns public campus events (`published`, `pending_report_verification`, and `completed`; `admin` and `principal` callers may also pass `?status=...`).

- **Query Params:** `originType` (`community | department | college`), `communityScope` (`internal | external`), `departmentId` *(UUID)*, `community` *(slug)*, `status`, `category`, `search`, `startDate` *(ISO date; filters `end_time >= startDate`)*, `endDate` *(ISO date; filters `start_time <= endDate`)*, `sort` (`asc | desc`, default `asc`), `limit` (default `150`, max `300`), `offset`. Invalid `startDate` or `endDate` returns `400`. When neither date param is passed on a public request, defaults to a rolling window starting on the first day of the previous month (UTC).
- **Privacy:** Never returns `draft`, `pending_stage2`, `pending_executive`, `rejected`, `needs_reschedule`, or budget/fund fields to unauthenticated or non-executive callers.

### 2.1b `GET /api/events/feed.ics`

Returns an RFC 5545 `text/calendar` subscription feed of public campus events (`published`, `pending_report_verification`, `completed`) from the start of the previous month onward (`LIMIT 300`, cached `s-maxage=300`).

- **Query Params:** `originType` (`community | department | college`), `communityScope` (`internal | external`), `departmentId` *(UUID; `400` if invalid)*, `community` *(slug)*, `category`.
- **Privacy:** Public events only; omits drafts, pending requests, budgets, and rejection details.

### 2.2 `GET /api/departments`, `GET /api/communities`, `GET /api/venues`

- `GET /api/departments`: Active departments (`id`, `name`, `code`).
- `GET /api/communities`: Active communities (`id`, `name`, `slug`, `code`, `scope`, `category`, `logo_url`).
- `GET /api/venues`: Active campus venues (`id`, `name`, `building`, `capacity`).

### 2.3 `GET /api/verify/[...code]`

Public QR verification lookup by `reference_number` (e.g. `AISAT/2026-27/CSE/014`, URL-encoded) or `event.id`.

- **Returned:** `referenceNumber`, `title`, `originType`, `communityScope`, `hosts` (primary + co-hosts), `venue`, `startTime`, `endTime`, `status`, `isLeadTimeOverridden`, and `approvalChain` (`stage`, `action`, `actorName`, `actorRole`, `timestamp`).
- **Hidden:** Estimated/actual funds, rejection reasons, and personal emails or phone numbers.

---

## 3. Authentication (`/api/auth/*`)

- `POST /api/auth/login`: Email + password sign-in protected by `auth_rate_limits`.
- `POST /api/auth/logout`: Clears `saveslot_session`.
- `GET /api/auth/me`: Returns current user profile, `departmentId`, assigned `communities`, and effective permissions (`isActingHod`, `isFic`, etc.).
- `POST /api/conflicts/check` *(Authenticated — returns `401` if signed out, `400` if `startTime === endTime`)*: Checks soft (`pending_stage2`, `pending_executive`) and hard (`published`) venue overlaps, intersecting target populations, missing/inactive venues, past dates, campus scheduling policy notices (Sunday / after-hours), and the 7-day advance notice policy evaluated in the campus timezone (`Asia/Kolkata` fallback). Returns structured `severity` (`none` | `advisory` | `overrideable` | `blocker`), `reasons[]`, ordered `conflictingEvents` / `conflictingAudienceEvents` (capped at 5; hard conflicts prioritized ahead of tentative holds), lightweight `dayBookings[]` for the selected venue and campus day, and up to 3 best-fit `SafeSlotSuggestion` alternatives with `fixes` tags. All v1 top-level fields remain populated for backward compatibility.
- `POST /api/auth/reset-password/request` & `POST /api/auth/reset-password/confirm`: Self-service password reset for Admin-provisioned accounts.

---

## 4. Proposer Workspace (`/api/workspace/*`)

*For `lead`, `staff`, and `principal`/`vice_principal` (for `college` events or assigned closures).*

### 4.1 `GET /api/workspace/events`

Lists proposals created by the caller or belonging to their Community/Department, including soft-reserved status, co-host approval progress, rejection feedback, and `overdueReports` (any `published` event owned or coordinated by the user whose `end_time < now()` lacks an `event_reports` row). Supports opt-in keyset cursor pagination (`limit` default `20` max `100`, `cursor`, `status` `all | action | pending | published | draft | completed | cancelled`, `category`, `search`, `communityId`, `sort` `priority | date-desc | date-asc | created-desc | title-asc`, `sortDir` `asc | desc` → `{ events, overdueReports, nextCursor, hasMore, counts }`).

### 4.2 `POST /api/workspace/events`

Creates a `draft` or submits straight to `pending_stage2` (or `published` if P/VP creates a `college` event).

- **Overdue Gate (`403`):** Blocks `lead` and `staff` from submitting new proposals whenever `overdueReports.length > 0` (filtered to events the caller is still authorized to submit via `canSubmitClosureReport`).
- **Key Payload Fields:** `originType`, `primaryDepartmentId` / `primaryCommunityId`, `coHosts` (`[{ entityType, id }]`), `isVirtual` *(boolean; when `true`, `venueId` is optional and physical venue locking is skipped)*, `virtualLink` *(optional `http`/`https` URL)*, `mentors` (`[{ name, roleTitle, organization, mentorType }]`), `estimatedBudget`, `fundingSource`, `coordinatorId` *(optional for College events)*.
- **Audience payload:** `audience: { departments: string[], students: boolean, studentYears: string[], faculty: boolean, staff: boolean }`. Empty `departments` means all campus departments; empty `studentYears` means all student years. Department selection scopes every selected group. College events always target students, faculty, and staff campus-wide.

### 4.3 `GET / PUT /api/workspace/events/[id]` & `POST /api/workspace/events/[id]/submit`

- `GET`: Loads a single authorized workspace event by ID so deep links (`/lead?event=<id>`) resolve even when the event is outside the currently loaded page (`400` on invalid UUID, `403` if unauthorized, `404` if missing).
- `PUT`: Edits a `draft`, `rejected`, `needs_reschedule`, or `pending_stage2` proposal. Saving a `pending_stage2` event back to `draft` logs `withdrawn_to_draft` and notifies assigned Stage 2 approvers; editing and resubmitting with prior approvals logs `stage2_approvals_reset` and notifies previously approved co-hosts.
- `POST .../submit`: Submits a saved `draft` or resubmits a `rejected`/`needs_reschedule` event—resetting all `event_stage2_approvals` rows to `pending` and logging `submitted` in `event_approvals`. (Subject to the Overdue Gate and Safe-Slot check.)

### 4.4 `POST /api/workspace/events/[id]/cancel` & `DELETE /api/workspace/events/[id]`

- `DELETE`: Removes unapproved (`draft`, `rejected`, `needs_reschedule`, `pending_stage2`) proposals inside a row-locked transaction. When deleting a `pending_stage2` event, notifies assigned Stage 2 approvers (with `eventId: null`).
- `POST .../cancel`: Cancels an upcoming `published` event with a mandatory `cancellationReason` (logs audit entry, notifies Stage 2 approvers and Principal/VP executives, and releases the venue lock).

### 4.5 `POST /api/workspace/events/[id]/report`

Submits the post-event NAAC/NBA closure report (`event_reports` + confirmed `event_mentors`) once `now() > end_time`.

- Transitions `published` $\rightarrow$ `pending_report_verification` (for Community, Dept, and Staff-coordinated College events), or directly to `completed` when submitted by P/VP for a College event.

---

## 5. Stage 2 Desks (`/api/hod/*` & `/api/fic/*`)

### 5.1 Department HOD (`/api/hod/*`)

*Accessible to the department's `hod_user_id`, or `acting_hod_user_id` while `is_acting_hod_active = true`.*

- `GET /api/hod/summary`: Returns exact scoped HOD/Acting HOD counts (`inbox`, `reports`, `reportsCompleted`, `history`, `departments`, and per-department `byEntity` totals) with `Cache-Control: private, no-store`.
- `GET /api/hod/events`: Keyset cursor-paginated HOD events list (`(start_time, id)` cursor, `Cache-Control: private, no-store`). Supports `view` (`inbox | reports | reports_completed | history`, default `inbox`), `status` (`all | active | completed | declined`, for `view=history`), `search`, `sortDir` (`asc | desc`; defaults to `asc` for `inbox`, `desc` otherwise), `limit` (default `20`, max `100`), and `cursor`. Hydrates `stage2_approvals` only for the returned page.
- `GET /api/hod/queue`: Dept & Joint events in `pending_stage2` or `pending_report_verification` needing this department's action.
- `POST /api/hod/events/[id]/approve` & `POST /api/hod/events/[id]/reject`: Records sign-off on `event_stage2_approvals` + `event_approvals`; advances to `pending_executive` only when every required co-host has approved.
- `PATCH /api/hod/events/[id]/report/verify`: Quick-verifies closure report (locks `completed` once all participating hosts verify) or returns it for revision (`request_revision`).
- `PATCH /api/hod/acting-hod`: Lets the primary HOD toggle `is_acting_hod_active` on/off when going on leave.

### 5.2 Community Faculty-in-Charge (`/api/fic/*`)

*Accessible to users assigned as `fic` on the community in `community_members`.*

- `GET /api/fic/summary`: Returns exact scoped FIC counts (`inbox`, `reports`, `reportsCompleted`, `history`, `communities`, and per-community `byEntity` totals) with `Cache-Control: private, no-store`.
- `GET /api/fic/events`: Keyset cursor-paginated FIC events list (`(start_time, id)` cursor, `Cache-Control: private, no-store`). Supports `view` (`inbox | reports | reports_completed | history`, default `inbox`), `status` (`all | active | completed | declined`, for `view=history`), `search`, `sortDir` (`asc | desc`; defaults to `asc` for `inbox`, `desc` otherwise), `limit` (default `20`, max `100`), and `cursor`. Hydrates `stage2_approvals` only for the returned page.
- `GET /api/fic/queue`: Assigned Community & Joint events awaiting Stage 2 approval or closure report verification.
- `POST /api/fic/events/[id]/approve`, `POST /api/fic/events/[id]/reject`, `PATCH /api/fic/events/[id]/report/verify`.

---

## 6. Executive Desk (`/api/principal/*`)

*Requires `principal` or `vice_principal`.*

- `GET /api/principal/summary`: Returns compact executive desk counts (`inbox`, `reports`, `masterScheduleActive`, `masterScheduleAll`, `history`, `departments`, `communities`) with `Cache-Control: private, no-store`.
- `GET /api/principal/events`: Keyset cursor-paginated executive events list (`(start_time, id)` cursor, `Cache-Control: private, no-store`). Supports `view` (`inbox | reports | schedule | history`, default `inbox`; `400` on invalid value), `category`, `search`, `outcome` (`all | published | rejected`, for `view=history`), `reviewerId` *(UUID, for `view=history`)*, `includeCompleted` *(for `view=schedule`)*, `sortDir` (`asc | desc`; `history` defaults to `desc`), `limit` (default `20`, max `100`), and `cursor` (`400` on malformed cursor). Returns `{ events, nextCursor, hasMore }`.
- `GET /api/principal/queue`: Pending executive approvals, decision history, College events, and master campus schedule (includes a dedicated upcoming `published` query so Master Calendar is populated even when the 200 latest-dated events are unpublished).
- `POST /api/principal/events/[id]/approve`:
  - Runs inside `db.transaction` with `SELECT ... FOR UPDATE` on venue & colliding events.
  - Accepts `overrideLeadTime: true` + `overrideReason` if within 7 days.
  - Atomically increments `event_reference_counters` (`AISAT/YYYY-YY/CODE/NNN`), writes `event_approvals`, and sets status to `published`.
- `POST /api/principal/events/[id]/reject`: Mandatory `rejectionReason`; sets status to `rejected`.
- `POST /api/principal/college-events`: Creates and auto-publishes a `college` event (supports 7-day override, optional `coordinatorId`, and `forceRescheduleEventIds` to bump colliding Dept/Community events to `needs_reschedule`).
- `PATCH /api/principal/events/[id]/report/verify`: Verifies closure reports submitted by Staff coordinators for `college` events or final executive report verification.
- `POST /api/principal/communities`: Allows P/VP to add Internal/External communities.
- `PATCH /api/principal/departments/[id]/acting-hod`: Emergency Acting HOD toggle.

---

## 7. Admin IT & Operations (`/api/admin/*`)

*Requires `admin` (read endpoints also allow `principal`/`vice_principal` where noted). Legacy `DELETE /api/admin/events/[id]` requires `admin`; `POST /api/admin/events/[id]/status` delegates to executive approval (`principal`/`vice_principal`).*

- `GET /api/admin/summary`: Returns compact system overview counts (`departments`, `communities`, `users`, `venues`, `events` buckets, and `settings` campus hours) for `admin` and `principal` callers (`Cache-Control: private, no-store`).
- `GET /api/admin/events/summary`: Returns exact event bucket counts (`total`, `activePublished`, `upcoming`, `happening`, `archived`, `pending`, `needsReschedule`, `other`) using the shared archive rule (`completed`, `cancelled`, `rejected`, or `published` with `end_time <= NOW()`).
- `GET /api/admin/events`: Keyset cursor-paginated admin events list (`(start_time, id)` cursor). Supports `scope` (`active | archive | all`), `group` (`attention | upcoming`), `status` (`all | published | pending | rejected`), `category`, `search`, `sortDir` (`asc | desc`), `limit` (default `50`, max `100`), and `cursor` (`400` on malformed cursor). Returns `{ events, nextCursor, hasMore }`.
- `GET / PATCH /api/admin/settings`: Update `college_settings` (college name, `short_code` prefix, letterhead subtitle, logo URL, academic year start month, IANA-validated `timezone` — `400` on invalid values, and scheduling policy settings `allow_sundays`, `campus_open_time`, `campus_close_time`).
- `GET / POST /api/admin/departments` & `GET / PATCH / DELETE /api/admin/departments/[id]`: Manage departments (`CSE`, `ECE`, `EEE`, `AI`, `ME`, `CE`), assign `hod_user_id` & `acting_hod_user_id`, and emergency `is_acting_hod_active` toggle. `GET /api/admin/departments` includes grouped active `team_count` per department and supports opt-in cursor pagination (`limit` max `100`, `cursor`, `search` → `{ departments, nextCursor, hasMore }`); `GET /api/admin/departments/[id]` returns the department, active `teamMembers`, bounded `users` (limit 20 + `hasMoreUsers`), and recent `events` (limit 15).
- `GET / POST / DELETE /api/admin/departments/[id]/members`: List, add/reactivate (`coordinator` | `staff`), and remove `department_members` for that department (accessible to `admin`, `principal`, `vice_principal`, and the scoped `hod` / acting HOD). Only `coordinator` members (plus HOD/Acting HOD and executives) can propose or manage department events; `staff` members have read-only access in `/lead`.
- `GET / POST /api/admin/communities`, `GET / PATCH / DELETE /api/admin/communities/[id]`, & `POST / DELETE /api/admin/communities/[id]/members`: Manage Internal/External communities (`scope`, `code`) and link `lead` / `fic` users. `GET /api/admin/communities` supports opt-in cursor pagination (`limit` max `100`, `cursor`, `scope`, `search` → `{ communities, nextCursor, hasMore }`); `GET /api/admin/communities/[id]` returns the community along with bounded `members` (limit 30 + `hasMoreMembers`) and recent `events` (limit 15).
- `GET / POST / PATCH /api/admin/venues` & `PATCH / DELETE /api/admin/venues/[id]`: Campus venue CRUD.
- `GET / POST /api/admin/users` & `GET / PATCH / DELETE /api/admin/users/[id]`: Create and manage staff/lead/approver accounts (`role`, `department_id`, `designation`). `GET /api/admin/users` supports opt-in cursor pagination (`limit` max `100`, `cursor`, `role`, `search` → `{ users, nextCursor, hasMore }`).

---

## 8. Reports & Notifications

### 8.1 Reports & Closure (`/api/reports/*`, `/api/workspace/events/[id]/report`, `/api/verify/[...code]`)

*Scoped by role: P/VP (all campus), HOD (department events), FIC (assigned communities), Lead/Staff (own events).*

- `GET / POST /api/workspace/events/[id]/report`: Load or submit post-event NAAC/NBA closure report + confirmed mentors. Transitions `published` → `pending_report_verification` (or `completed` directly for college events closed by P/VP).
- `PATCH /api/fic/events/[id]/report/verify`: FIC report verification (`decision`: `verify` | `request_revision`, optional `remarks`).
- `PATCH /api/hod/events/[id]/report/verify`: HOD report verification (`decision`: `verify` | `request_revision`, optional `remarks`).
- `PATCH /api/principal/events/[id]/report/verify`: Executive report verification; marks event `completed`.
- `GET /api/reports/events/[id]`: Full dossier payload (metadata, mentors, estimated vs. actual funds, NAAC/NBA summary, chronological `event_approvals`, QR verify URL).
- `GET /api/reports/summary`: Consolidated register filtered by `academicYear`, `startDate`, `endDate`, `originType`, `communityScope`, `departmentId`, `status`, `search`; supports `?format=csv`.
- `GET /api/verify/[...code]`: Public unauthenticated QR verification endpoint returning reference metadata & approval trail (no funds, rejection notes, or personal contacts). Returns `400` on malformed percent-encoding.

### 8.2 Notifications (`/api/notifications/*`)

- `GET /api/notifications`: User's in-app notifications + unread badge count.
- `PATCH /api/notifications/[id]/read` & `POST /api/notifications/read-all`: Mark notifications read.

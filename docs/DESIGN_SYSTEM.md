# SaveSlot Design System & UI Specification

**System:** SaveSlot Design System (SDS)  
**Philosophy**: Minimalist SaaS • Quiet Precision • High-Craft Ergonomics (Linear / Apple / Raycast aesthetic)  
**Stack**: Next.js 16 (App Router), React 19, Tailwind CSS v4, Lucide Icons, date-fns  
**Version**: 2.2.0 *(Updated with Pure-White Cardless Workspace Architecture)*  
**Target Institution**: Albertian Institute of Science & Technology (AISAT)  

---

## 1. Design Philosophy: Quiet Precision

SaveSlot is built for campus event scheduling, administrative sanctioning, and student discovery. It rejects SaaS clichés (sparkles, neon glow rings, loud rainbow gradients, and fake metric widgets) in favor of **Quiet Precision**:

1. **Restraint over Decoration**: White, neutral zinc, and slate surfaces form a quiet canvas. Color is reserved strictly for meaningful semantic states (status, category classification, role authority, conflict warnings).
2. **Hairline Boundaries**: Spatial separation is achieved through razor-sharp hairline borders (`border-zinc-200/80` or `border-slate-200/80`) and subtle background elevations rather than heavy, muddy shadows.
3. **Tactile Feedback**: Every interactive surface yields physical feedback upon interaction: `active:scale-[0.98]`, subtle micro-transitions (`150ms ease`), and distinct active/focus rings.
4. **Frictionless Information Architecture**: Information density is balanced. On desktop, power-user density displays calendar overviews with quick-jump mini calendars. On mobile (< 768px), views gracefully adapt to full-width edge-to-edge lists with hairline dividers (`divide-y divide-zinc-100`) and thumb-friendly bottom sheets.
5. **Speed & Optimism**: Instant visual updates, optimistic toggles, and zero cumulative layout shift (CLS) using tabular numbers (`font-variant-numeric: tabular-nums`).

---

## 2. Design Tokens & Foundations

### 2.1 Surfaces & Canvas

| Surface Token | Light Theme Value | Usage |
| :--- | :--- | :--- |
| `surface-workspace` | `#FFFFFF` (`white`) | Primary pure-white canvas for `/admin`, `/principal`, cardless tables, and inline detail flows |
| `surface-canvas` | `#FAFAFA` (`zinc-50`) | Secondary canvas behind floating calendar grids / public notice board |
| `surface-active-tint` | `#EEF0FF` (`bg-[#eef0ff]`) | Active sidebar nav pill & selected inbox queue item (`text-indigo-600`) |
| `surface-muted` | `#F4F4F5` (`zinc-100`) | Input fields, inactive segmented containers, count pills |
| `surface-hover` | `#F4F4F5` / `zinc-50/80` | Row hover, secondary button hover, dropdown item hover |
| `surface-overlay` | `rgba(9, 9, 11, 0.45)` | Backdrop blur overlay for modals and sheets |

### 2.2 Typography System

The typography pairs **Inter** for clean readability and **JetBrains Mono** for fixed-width alignment of numbers, times, and capacity metrics.

- **Primary Font**: `Inter`, `-apple-system`, `BlinkMacSystemFont`, `Segoe UI`, `sans-serif`
  - Font features enabled: `"cv02", "cv03", "cv04", "cv11"`
  - Tabular numerals enabled: `font-variant-numeric: tabular-nums;`
- **Monospace Font**: `JetBrains Mono`, `ui-monospace`, `Menlo`, `monospace`

#### Typographic Scale

| Role | Class | Size / Line Height | Weight | Tracking | Usage |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Display Heading** | `text-2xl font-bold tracking-tight` | 24px / 32px | 700 | `-0.025em` | Page titles, hero banners |
| **Section Heading** | `text-lg font-semibold tracking-tight` | 18px / 26px | 600 | `-0.02em` | Card group titles, modal headers |
| **Subheading** | `text-sm font-semibold` | 14px / 20px | 600 | `-0.01em` | Table headers, tab titles, widget labels |
| **Body (Default)** | `text-sm font-normal` | 14px / 20px | 400 | `normal` | Descriptions, inputs, body text |
| **Body (Compact)** | `text-xs font-normal` | 12px / 16px | 400 | `normal` | Event chips, venue tags, metadata |
| **Caption / Badge** | `text-[11px] font-medium uppercase tracking-wider` | 11px / 14px | 500 | `0.05em` | Status labels, time stamps, category tags |
| **Mono Metrics** | `font-mono text-xs font-medium` | 12px / 16px | 500 | `normal` | Capacity utilization (e.g. `45/120 cap`), timestamps |

### 2.3 Semantic Color Tokens

SaveSlot employs a restrained monochrome base with purposeful semantic accents:

#### Role Brand Accents (`v1.0.0`)

- **Executive Principal / VP**: Subtle executive violet/purple (`text-purple-700 bg-purple-50 border-purple-200/80`)
- **HOD / Acting HOD**: Deep slate-teal (`text-teal-700 bg-teal-50 border-teal-200/80`)
- **Faculty-in-Charge (`fic`)**: Warm sky-blue (`text-sky-700 bg-sky-50 border-sky-200/80`)
- **Community Leads & Dept Coordinators / Staff**: Refined indigo (`text-indigo-700 bg-indigo-50 border-indigo-200/80`)
- **Campus Admin (IT / Ops)**: Warm institutional amber (`text-amber-700 bg-amber-50 border-amber-200/80`)

#### Event Origin Badges (`v1.0.0`)

- **College Event**: `bg-purple-50 text-purple-700 border-purple-200/80` (`College`)
- **Department Event**: `bg-teal-50 text-teal-700 border-teal-200/80` (`Dept • CSE`)
- **Community (Internal)**: `bg-indigo-50 text-indigo-700 border-indigo-200/80` (`College Community`)
- **Community (External)**: `bg-slate-100 text-slate-700 border-slate-300/80` (`External Community`)

#### Status & State Tokens (`v1.0.0`)

- **Published / Completed / Verified**: Emerald (`bg-emerald-50 text-emerald-700 border-emerald-200/80`)
- **Pending Stage 2 / Pending Executive / Pending Report Verify**: Amber (`bg-amber-50 text-amber-700 border-amber-200/80`)
- **Soft Reserved (Internal Only)**: Subtle dashed amber/slate pill (`border-dashed bg-amber-50/50 text-amber-700 border-amber-300`)
- **Rejected / Needs Reschedule / Overdue Report Block**: Rose / Crimson (`bg-rose-50 text-rose-700 border-rose-200/80`)
- **Draft / Cancelled / Withdrawn**: Neutral Slate/Zinc (`bg-zinc-100 text-zinc-600 border-zinc-200/80`)

### 2.4 Event Category Matrix

Desaturated, accessible, and high-readability category colors:

| Category | Text Token | Background Tint | Border Hairline | Indicator Dot |
| :--- | :--- | :--- | :--- | :--- |
| **Tech** | `text-blue-700` | `bg-blue-50/70` | `border-blue-200/70` | `bg-blue-500` |
| **Career** | `text-emerald-700` | `bg-emerald-50/70` | `border-emerald-200/70` | `bg-emerald-500` |
| **Arts** | `text-pink-700` | `bg-pink-50/70` | `border-pink-200/70` | `bg-pink-500` |
| **Social** | `text-purple-700` | `bg-purple-50/70` | `border-purple-200/70` | `bg-purple-500` |
| **Sports** | `text-orange-700` | `bg-orange-50/70` | `border-orange-200/70` | `bg-orange-500` |
| **Academic** | `text-indigo-700` | `bg-indigo-50/70` | `border-indigo-200/70` | `bg-indigo-500` |
| **Workshop** | `text-amber-700` | `bg-amber-50/70` | `border-amber-200/70` | `bg-amber-500` |

### 2.5 Hairlines, Shadows & Radii

- **Hairline Borders**: `1px solid rgba(228, 228, 231, 0.8)` (`border-zinc-200/80` or `border-slate-200/80`)
- **Corner Radii**:
  - `rounded-md`: 6px (Micro badges, tags, compact buttons)
  - `rounded-lg`: 8px (Form inputs, event chips, standard buttons)
  - `rounded-xl`: 12px (Cards, segmented containers, list rows)
  - `rounded-2xl`: 16px (Modals, bottom sheets, main panels)
  - `rounded-full`: 9999px (Pills, user avatars, indicator dots)
- **Diffuse Multi-Layer Shadows**:
  - `shadow-2xs`: `0 1px 2px 0 rgba(0, 0, 0, 0.03)`
  - `shadow-xs`: `0 1px 3px 0 rgba(0, 0, 0, 0.05), 0 1px 2px -1px rgba(0, 0, 0, 0.03)`
  - `shadow-sm`: `0 2px 6px -1px rgba(0, 0, 0, 0.06), 0 1px 4px -2px rgba(0, 0, 0, 0.04)`
  - `shadow-xl`: `0 20px 25px -5px rgba(0, 0, 0, 0.1), 0 8px 10px -6px rgba(0, 0, 0, 0.05)` (Modals)

### 2.6 Brand Mark & Visual Assets

- **Brand Mark & Moniker**: Clean typographic lockup pairing `SaveSlot` with the configurable campus moniker (e.g. `[AISAT]`).
- **Brand Identity Asset**: Visual sizing guide and proportions are cataloged in [`images/logo_guide.png`](./images/logo_guide.png).
- **Application Icon**: Master high-resolution app icon asset is maintained under [`images/icon.png`](./images/icon.png).

---

## 3. UI Component Primitives & Specifications

All components reside in `src/components/ui/` with strictly typed TypeScript interfaces.

### 3.1 Button (`src/components/ui/button.tsx`)

A unified, high-craft button supporting multiple visual variants, responsive sizing, and loading states:

- **Variants**:
  - `primary`: Sleek high-contrast solid (zinc-900 with white text, or deep brand indigo)
  - `secondary`: Clean white surface with hairline border (`bg-white border-zinc-200 text-zinc-800 hover:bg-zinc-50`)
  - `ghost`: Transparent with subtle hover wash (`hover:bg-zinc-100 text-zinc-600 hover:text-zinc-900`)
  - `danger`: Refined rose button for destructive actions
  - `outline`: Bordered with neutral styling
- **Sizes** (44px min touch target on mobile via `min-h-[44px]`):
  - `sm`: `min-h-[44px] sm:min-h-0 h-auto sm:h-8 px-2.5 py-2 sm:py-0 text-xs rounded-lg`
  - `md`: `min-h-[44px] sm:min-h-0 h-auto sm:h-9 px-3.5 py-2 sm:py-0 text-sm rounded-lg`
  - `lg`: `min-h-[44px] sm:min-h-0 h-auto sm:h-10 px-4 py-2 sm:py-0 text-sm rounded-xl`
  - `icon`: `min-h-[44px] min-w-[44px] sm:min-h-0 sm:min-w-0 h-11 w-11 sm:h-8 sm:w-8 p-0 rounded-lg flex items-center justify-center`
- **Feedback**: `active:scale-[0.98] transition-all duration-150`

### 3.2 Form Inputs (`src/components/ui/input.tsx`, `select.tsx`)

- Crisp, minimal input fields with hairline border `border-zinc-200/90` and clean background `bg-zinc-50/60` transitioning smoothly to `bg-white` on focus.
- Accessible focus ring: `focus:border-zinc-400 focus:ring-2 focus:ring-zinc-900/10 outline-none`.
- Integrated icon slots (left prefix or right suffix) for search, dates, and currency.

### 3.3 StatusBadge (`src/components/ui/status-badge.tsx`)

- Displays event approval, conflict detection, and notice lead-time statuses.
- Formats:
  - Standard pill (`px-2 py-0.5 text-xs rounded-full border font-medium`)
  - Dot pill (with a 6px status indicator circle)
  - Compact icon pill

### 3.4 Modal & Mobile Bottom Sheet (`src/components/ui/modal.tsx`)

- **Desktop (>= 768px)**:
  - Centered floating dialog with backdrop blur (`backdrop-blur-sm bg-zinc-950/45` / `surface-overlay`).
  - Subtle entrance animation: `animate-in fade-in zoom-in-95 duration-150`.
  - Accessible ESC listener, focus containment, and click-outside dismissal.
- **Mobile (< 768px)**:
  - Automatically elevates into an ergonomic bottom sheet.
  - Smooth bottom-up slide: `animate-in slide-in-from-bottom duration-200`.
  - Tactile grab handle at the top (`w-12 h-1 bg-zinc-300 rounded-full mx-auto my-2`).

### 3.5 SegmentedControl & Tabs (`src/components/ui/tabs.tsx`)

- Elevated segmented container: `p-1 rounded-xl bg-zinc-100/90 border border-zinc-200/80 flex items-center gap-1`.
- Active item: Crisp white background, subtle hairline shadow `shadow-xs`, semibold text `text-zinc-900`.
- Inactive item: Soft neutral text `text-zinc-600 hover:text-zinc-900 hover:bg-white/60`.

### 3.6 EmptyState (`src/components/ui/empty-state.tsx`)

- Calm, institutional empty state presentation:
  - Subtle icon contained within a soft rounded neutral container.
  - Concise heading and explanation.
  - Contextual call-to-action button.

---

## 4. Key Application Views & Screen Specifications

### 4.1 Header & Unified Divided Navigation Bar

The top application header (`src/components/layout/navbar.tsx`) provides contextual navigation without redundant tabs:

```
┌────────────────────────────────────────────────────────────────────────────────────────────────────────┐
│ [Logo] SaveSlot [AISAT]  │  October 2026 [<] [>] [Today]                                               │
│                                                                                                        │
│           ┌──────────────────────────────────────────────────────────────┐                             │
│           │ [📅 Month]  [📅 Week]  [⊞ Board]   │   [🎓 VP Desk]          │                             │
│           └──────────────────────────────────────────────────────────────┘                             │
│                                                                                                        │
│                                                      [User Name / Role]  [Avatar]  [Sign Out / Login]  │
└────────────────────────────────────────────────────────────────────────────────────────────────────────┘
```

#### Anatomy & Interactive States

1. **Container**: `flex items-center p-1 rounded-xl bg-zinc-100/90 border border-zinc-200/80 gap-1 text-xs shadow-2xs`.
2. **View Modes (`Month`, `Week`, `Board`)**:
   - **Active Tab**: `bg-white text-zinc-900 font-semibold shadow-xs rounded-lg px-2.5 lg:px-3 py-1.5`.
   - **Inactive Tab**: `text-zinc-600 hover:text-zinc-900 rounded-lg px-2.5 lg:px-3 py-1.5 transition-all`.
3. **Hairline Divider**:
   - `w-px h-4 bg-zinc-300/80 mx-1 shrink-0` (Rendered only when user has privileged workspace access).
4. **Role Workspace Shortcut (`VP Desk` / `HOD Desk` / `FIC Desk` / `Workspace` / `Admin Console`)**:
   - Embedded directly on the right side of the divider, alongside an in-app **Notification Bell** with unread count.
   - Text & icon inherit semantic role colorway (`text-purple-700` for VP/Principal, `text-teal-700` for HOD, `text-sky-700` for FIC, `text-indigo-700` for Staff/Leads, `text-amber-700` for Admin).
   - Hover state: `hover:bg-white/80 active:scale-[0.98]`.
5. **Contextual Route Transition**:
   - On `/`: Displays view modes + divider + role workspace link.
   - On `/principal`, `/hod`, `/fic`, `/lead`, `/staff`: Replaces calendar view modes with `[📅 Calendar]` + active workspace tabs (including `Reports` where permitted).

---

### 4.2 Left Filter Sidebar (`NoticeBoardClient`)

Fixed 256px utility column on desktop, converting to an edge-to-edge filter drawer on mobile:

1. **Primary Action**: Minimal high-contrast `+ Propose Event` (or `+ College Event` for P/VP) button for signed-in organizers.
2. **MiniCalendar**: Compact 7x6 month grid for rapid date jumping with today indicator and selected date pill.
3. **Instant Search Field**: Left-padded search icon, debounced query input, and instant clear `(X)` button.
4. **Origin & Department Filters (`v1.0.0`)**: Filter by Event Origin (`College`, `Department`, `Community - Internal`, `Community - External`) and Department (`CSE`, `ECE`, `EEE`, `AI`, `ME`, `CE`).
5. **Category Checklist**: Category row with colored indicator dot, category name, and count badges.
6. **Time Horizon Switcher**: Segmented grid buttons: `All Dates`, `Today`, `Next 7 Days`, `Weekend`.
7. **System Status Pill**: Bottom badge verifying clash-prevention engine is active (`SaveSlot™ System • Active`).

---

### 4.3 Month View Grid (`MonthView`)

- **Header**: 7-column day names (`Sunday` through `Saturday`) in uppercase/semibold typography.
- **Day Cells**:
  - Minimum height: `110px` on desktop.
  - Border: Hairline grid (`border-r border-b border-zinc-200/70`).
  - Adjacent month overflow dates: Dimmed neutral (`text-zinc-400 bg-zinc-50/40`).
  - Current day: Highlighted circular badge (`bg-indigo-600 text-white font-bold`).
- **Event Chips**:
  - Horizontal pill showing start time (e.g. `4:00 PM`) and truncated title.
  - Category-themed background and border.
  - Hover: Elevation shadow (`shadow-xs scale-[1.01]`).
  - Overflow: `+N more` button triggering a popover listing all events for the day.

---

### 4.4 Week View Grid (`WeekView`)

- **Header**: 7 columns mapped to active week dates with weekday abbreviation and day number.
- **Hourly Timeline**: Vertically scrollable timeline starting at 8:00 AM through 10:00 PM with 1-hour gridlines.
- **Event Blocks**:
  - Absolute positioning calculated based on `start_time` and `end_time` minutes.
  - Displays event title, venue name badge (`📍 Main Auditorium`), and category pill.

---

### 4.5 Board View (Kanban Swimlanes)

- **Columns**: 7 columns corresponding to event categories (`Tech`, `Arts`, `Sports`, `Career`, `Academic`, `Social`, `Workshop`).
- **Cards (`EventCard`)**:
  - Aspect ratio cover image (with fallback category graphic).
  - Organizer community pill with avatar/logo.
  - Title, date & time range, and venue badge with capacity warning.
  - Direct deep-link modal trigger on click.

---

### 4.6 Event Detail Modal (`EventDetailModal`)

Centrally focused dialog (`max-w-xl`, backdrop blur):

- **Hero Banner**: High-resolution event image with subtle gradient overlay, Origin badge (`College`, `Dept • CSE`, `College Community`, or `External Community`), and official Reference Number (if published).
- **Metadata Grid**:
  - Primary Host & Co-Hosts (with logos/codes).
  - Date & localized time formatted with `date-fns`.
  - Venue name, building, and physical address.
  - Category badge, Target Audience, and Public Resource Persons / Mentors (without private contacts).
  - Registration link button (`Register Now ↗`).
- **Export Actions**:
  - `Add to Google Calendar` button (opens direct calendar URL in new tab).
  - `Download .ics` button (triggers immediate download of RFC 5545 calendar file).

---

### 4.7 Approval & Admin Workspaces (`/principal`, `/admin`, `/hod`, `/fic`)

Executive and administrative consoles share a pure-white, cardless command-center architecture (`bg-white`) with collapsible navigation, single-row sticky toolbars, and edge-to-edge hairline tables:

1. **Collapsible Desktop Icon Rail (`AdminSidebar`, `PrincipalNavSidebar`)**:
   - **Desktop (`lg+`)**: Static full-height sidebar (`lg:h-full lg:overflow-y-auto border-r border-zinc-200/70 bg-white`), toggling between `w-60 xl:w-64` (expanded) and `w-16` (collapsed icon rail), persisted in `localStorage`.
   - **Inline Toggle**: Collapse button (`PanelLeftClose`) sits inline on the right of the first group header (`Directory` / `Approvals`) when expanded; expand button (`PanelLeftOpen`) centers at the top of the rail when collapsed.
   - **Accessible Names**: Collapsed desktop items retain screen-reader labels and counts via `hidden lg:inline lg:sr-only` / `lg:sr-only` plus hover `title` tooltips, while `< lg` mobile horizontal tabs preserve visible `shortLabel` text in their accessible name with an indigo bottom underline (`border-indigo-600 text-indigo-600`).
2. **Single-Row Sticky 2nd Navbar**:
   - `sticky top-0 z-30 border-b border-zinc-200/80 bg-white/95 backdrop-blur-md px-4 py-2.5 sm:px-6 sm:py-3` (shadow-free).
   - Left side: view title (`text-base font-bold text-zinc-900`) + live-region count pill (`role="status" aria-atomic="true"`), or `<nav aria-label="Breadcrumb">` on inline detail views.
   - Right side: `<Select>` filter(s), search input, and primary `indigo-600` CTA on a single responsive row (`flex-wrap sm:flex-nowrap`).
3. **Cardless Edge-to-Edge Tables & Unboxed Empty States**:
   - Omit outer `rounded-xl` / `rounded-2xl` card borders and `shadow-2xs` wrappers on desktop (`md+`) tables.
   - Sentence-case `thead` (`text-[11px] font-medium text-zinc-500 border-b border-zinc-200/80`), `divide-y divide-zinc-100` rows with `py-4` / `py-4.5` vertical breathing room, and balanced horizontal side padding (`first:pl-6 md:first:pl-10 lg:first:pl-12`, `last:pr-6 md:last:pr-10 lg:last:pr-12`).
   - Empty states render unboxed directly on `bg-white` (`py-16 px-6 text-center`), separating filtered/search empty states (with a `Clear filters` action) from zero-record states.
4. **Principal Review Inbox (`/principal`)**:
   - **Split Queue**: Pure-white left queue (`md:w-80 lg:w-92 border-r border-zinc-200/80`) with `bg-[#eef0ff]/55 border-l-2 border-indigo-600` selected state.
   - **Cardless Inspector**: Header + description separated by hairline `border-b`, 3-column spec grid (`Target Schedule`, `Venue & Capacity`, `Target Audience`), dynamic lead-notice pill (`< 7d` amber vs `>= 7d` emerald), inline conflict/clearance strip, poster preview, and `Approve & Publish` (`bg-indigo-600`) / `Decline with Note` (`border-rose-200`) actions.
5. **Cardless Flow Settings (`College Settings` & Detail Settings)**:
   - Two-column `max-w-6xl` / `max-w-5xl` section flow (`divide-y divide-zinc-200/70`) on `bg-white`, with a floating bottom `Reset` / `Save Settings` dock appearing only when dirty (`College Settings`).
6. **Role Approval Queues (`/hod`, `/fic`) & Audit History**:
   - Stage 2 queues retain lead-time badges, venue/audience conflict checks, and chronological audit trails (`Actor Name`, `Role / Acting HOD`, `Timestamp`, `Remarks`, `Override Flags`) with `Dossier` links (`/reports/events/[id]`).

---

### 4.8 Proposer Workspace Modal (`ProposeEventModal`)

Wizard for `lead` and `staff` proposers (plus P/VP College event creation):

1. **Overdue Report Gate Banner**: If any past event owned/coordinated by the user is missing a post-event closure report, displays a rose blocker banner listing overdue events with direct `Submit Closure Report` actions.
2. **Form Fields**: Origin (`Community` / `Department`), Primary Host + Co-Host multi-select, Title, Category, Venue picker, Start & End datetime pickers, Planned Mentors (`Internal`/`External`, Role, Organization), Estimated Budget & Funding Source, Description, Cover image.
3. **Live Conflict Checking**:
   - Debounced query to `/api/conflicts/check` covering both Soft (`pending_stage2`, `pending_executive`) and Hard (`published`) reservations.
4. **Conflict Resolution Banner**:
   - If a double-booking is detected:
     - Rose-bordered alert showing conflicting slot window (P/VP creating a `college` event can choose `Bump Conflicting Events`).
     - **Safe-Slot Recommendation Cards** (`Option A`: Same Venue Later Today, `Option B`: Alternative Active Venue, `Option C`: Next Available Day) with 1-click **"Apply Slot"**.

---

## 5. Mobile Ergonomics & Responsive Standards

- **Mobile First Breakpoint (< 768px)**:
  - Sticky header shrinks to 48px height with clean compact brand and menu toggles.
  - Floating sticky action bar at the bottom for quick filters and event creation.
  - Calendar converts into an edge-to-edge chronological feed with hairline separators (`divide-y divide-zinc-100`).
  - Minimum touch target: `44px × 44px`.
- **Tablet (768px - 1023px)**:
  - Center navigation condenses view switcher.
  - Collapsible sidebar.
- **Desktop (1024px+)**:
  - Full two-column command center with sticky 256px utility sidebar and fluid calendar canvas.

---

## 6. Micro-Interactions & Animation Specs

- **Modal Transitions**: `animate-in fade-in zoom-in-95 duration-150` with `backdrop-blur-sm bg-zinc-950/45`.
- **Drawer Slide-ins**: `animate-in slide-in-from-top-2 duration-150` (or `slide-in-from-bottom duration-200` for mobile bottom sheets).
- **Button Touch Feedback**: `transition-all duration-100 active:scale-[0.98]`.
- **List Item Hover**: `transition-colors duration-150 hover:bg-zinc-50`.
- **Focus States**: Accessible focus ring `focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-900/20 focus-visible:border-zinc-400`.

---

## 7. Accessibility & Performance Guardrails

- **Semantic Landmarks**: Strict `<header>`, `<nav aria-label="...">`, `<main>`, `<section>`, and `<footer>` elements.
- **ARIA Attributes**: `role="tablist"`, `role="tab"`, `aria-selected="true"`, `aria-expanded`, and descriptive `aria-label` tags on all icon-only buttons.
- **WCAG 2.1 AA Compliance**: All text pairings maintain a minimum contrast ratio of 4.5:1.
- **Keyboard Navigation**:
  - `Esc`: Closes any open modal or drawer.
  - `/`: Immediately focuses the calendar search input.
  - `Tab` / `Shift+Tab`: Predictable focus flow with accessible focus rings.
- **Performance Budget**:
  - Zero heavy unindexed database queries.
  - Sub-50ms render response using React 19 memoization (`useMemo`, `useCallback`).
  - Bundle size maintained strictly under control by utilizing built-in Tailwind CSS v4 and standard Lucide icons without bulky external UI libraries.

---

## 8. Print & Physical Filing Standards (`v1.0.0` A4 Dossiers)

- **Page Geometry**: `@page { size: A4 portrait; margin: 14mm; }` for Individual Event Dossiers (`/reports/events/[id]`) and `@page { size: A4 landscape; margin: 12mm; }` for Consolidated Registers (`/reports/summary`).
- **Print Isolation**: Navigation bars, sidebars, filter controls, and action buttons carry `print:hidden`. Printable tables use `break-inside-avoid` on audit rows and signature/QR footers.
- **Official Header & Footer**:
  - Top: AISAT Institutional Header + monospace Reference Number (`AISAT/2026-27/CSE/014`).
  - Bottom: *"Electronically Approved via SaveSlot — No Physical Signature Required"* alongside a high-contrast vector QR code pointing to `/verify/[code]`.

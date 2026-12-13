# SaveSlot — Campus Notice Board & Event Scheduling SaaS

A centralized, conflict-free event discovery and scheduling platform built specifically for college campuses. Ensures every student event receives a verified **"Safe Slot"** (free of venue double-bookings and split audience clashes) while enforcing a mandatory **7-day prior notice policy**.

---

## 📚 Project Documentation

Detailed design documents, specifications, and architecture are maintained in [`docs/`](./docs):

- **[Self-Hosting Guide (`docs/SELF_HOSTING.md`)](./docs/SELF_HOSTING.md)**: Step-by-step deployment guide for Vercel, Docker, environment variables, and database setup.
- **[System Architecture (`docs/ARCHITECTURE.md`)](./docs/ARCHITECTURE.md)**: Database schema, vertical-slice layout, deterministic conflict engine, and RBAC matrix.
- **[Product Specification (`docs/PRODUCT_SPEC.md`)](./docs/PRODUCT_SPEC.md)**: Product philosophy, user personas, approval workflows, and feature requirements.
- **[REST API Reference (`docs/API_REFERENCE.md`)](./docs/API_REFERENCE.md)**: Endpoint contracts, query parameters, payload schemas, and status codes.
- **[Database Migrations Guide (`docs/MIGRATIONS.md`)](./docs/MIGRATIONS.md)**: Versioned SQL migrations, ledger table architecture, and dev/prod workflows.
- **[Design System (`docs/DESIGN_SYSTEM.md`)](./docs/DESIGN_SYSTEM.md)**: Visual aesthetic, design tokens, typography (Inter + JetBrains Mono), and UI patterns.
- **[Changelog (`CHANGELOG.md`)](./CHANGELOG.md)**: Chronological record of features, fixes, and release milestones.
- **[Archived Planning Docs (`docs/archive/`)](./docs/archive)**: Historical v0.3.0→v1.0.0 design and migration planning docs.

---

## 👥 User Roles & Access

| Role | Access Level | Description |
| :--- | :--- | :--- |
| **Students** | Public (No login) | Browse the notice board, month/week calendar views, filter by host/category, and export to Google/Apple Calendar. |
| **Community Leads** | Authenticated (`/lead`) | Propose community events with real-time conflict warnings and file post-event closure reports. |
| **Staff** | Authenticated (`/staff`) | Propose department events (when assigned to a department team) and track event statuses. |
| **HOD / Acting HOD** | Authenticated (`/hod`) | Stage 2 sign-off for department and co-hosted events, plus department team management. |
| **Faculty in Charge (FIC)** | Authenticated (`/fic`) | Stage 2 sign-off for assigned student communities and closure report verification. |
| **Principal & Vice Principal** | Authenticated (`/principal`) | Executive approval, institutional College events, master calendar triage, and policy overrides. |
| **Campus Admin** | Authenticated (`/admin`) | Operations management: venues, user accounts, departments, communities, and scheduling policy settings. |

### Pre-seeded Demo Accounts

| Role | Email | Password | Assigned Scope |
| :--- | :--- | :--- | :--- |
| **College Principal** | `principal@aisat.ac.in` | `principal123` | Executive Authority |
| **Vice Principal** | `vp@aisat.ac.in` | `vp123` | Executive Authority |
| **Campus Admin** | `admin@aisat.ac.in` | `admin123` | Campus-Wide Operations |
| **HOD (CSE)** | `hod.cse@aisat.ac.in` | `hod123` | Computer Science & Engineering |
| **Faculty in Charge (IEEE)** | `fic.ieee@aisat.ac.in` | `fic123` | IEEE Student Branch |
| **Department Staff (CSE)** | `staff.cse@aisat.ac.in` | `staff123` | Computer Science & Engineering |
| **Coding Club Lead** | `lead.coding@aisat.ac.in` | `lead123` | Coding Club |
| **IEEE Lead** | `lead.ieee@aisat.ac.in` | `lead123` | IEEE Student Branch |
| **IEDC Lead** | `lead.iedc@aisat.ac.in` | `lead123` | Innovation & Entrepreneurship Cell |

---

## 🛠️ Tech Stack

- **Framework**: [Next.js 16](https://nextjs.org) (App Router, Turbopack)
- **Frontend**: [React 19](https://react.dev), [Tailwind CSS v4](https://tailwindcss.com)
- **Database & ORM**: PostgreSQL / [Supabase](https://supabase.com), [Drizzle ORM](https://orm.drizzle.team)
- **Testing**: [Vitest](https://vitest.dev) (unit & integration test suites)
- **Icons & Utilities**: `lucide-react`, `date-fns` v4, `clsx`, `tailwind-merge`, `zod`

---

## 🏛️ Institutional Configuration & White-Labeling

SaveSlot uses an environment-driven single-instance configuration model (`src/lib/config/campus.ts`). Deployments adapt to any college campus simply by supplying `.env` variables:

```env
# Institutional Identity (Required in production)
NEXT_PUBLIC_CAMPUS_NAME="Albertian Institute of Science and Technology"

# Smart Auto-Derivation (Optional overrides)
# NEXT_PUBLIC_CAMPUS_SHORT_NAME="AISAT"    # Auto-derived as acronym if omitted
# NEXT_PUBLIC_CAMPUS_SLUG="aisat"          # Auto-derived as slug if omitted
# NEXT_PUBLIC_CAMPUS_TIMEZONE="Asia/Kolkata" # Default: Asia/Kolkata
# NEXT_PUBLIC_CAMPUS_EMAIL_DOMAIN="aisat.ac.in" # Default: campus.edu
```

The configuration is validated at server boot time and dynamically injected across:

- Top navigation bar & layout headings
- Login, forgot-password, and reset-password portals
- Page `<title>` tags, meta descriptions, and OpenGraph cards
- Web app manifest (`site.webmanifest`) and SEO sitemaps
- iCalendar (`.ics`) file exports and Google Calendar event organizer attributes

---

## 🚀 Getting Started

### 1. Install Dependencies

```bash
pnpm install
```

### 2. Configure Environment

Copy `.env.example` to `.env` and configure your institutional identity and database credentials:

```bash
cp .env.example .env
```

SaveSlot supports a **Hybrid Database Configuration**:

- **Option 1 (Recommended)**: Provide a unified `DATABASE_URL` (standard for Supabase, Neon, and Drizzle Kit):

  ```env
  DATABASE_URL=postgresql://postgres.your-ref:your-password@aws-0-ap-south-1.pooler.supabase.com:6543/postgres?sslmode=require
  ```

- **Option 2 (Discrete Parameters)**: Provide individual `DB_*` variables (`DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASSWORD`, `DB_NAME`). Migration scripts, Drizzle Kit, and runtime connection pools automatically construct the connection URL with URL-encoded credentials when `DATABASE_URL` is omitted.

### 3. Run Database Migrations

```bash
# Check ledger status of applied and pending migrations
pnpm db:migrate:status

# Apply pending migrations safely
pnpm db:migrate
```

### 4. Seed Development Data (Optional)

```bash
pnpm db:seed
```

### 5. Run Development Server

```bash
pnpm dev
```

Open [http://localhost:3000](http://localhost:3000) to view the application.

---

## 🧪 Testing & Code Quality

SaveSlot maintains strict quality checks across TypeScript, ESLint, unit testing, and production builds:

```bash
# Run unit & integration tests
pnpm test

# Run tests in watch mode
pnpm test:watch

# TypeScript typechecking (0 errors)
pnpm typecheck

# ESLint analysis
pnpm lint

# Master validation pipeline (Migration check + Typecheck + Lint + Test + Build)
pnpm validate
```

---

## 🔒 Security & Concurrency Architecture

- **Atomic Auth Rate Limiting**: Distributed PostgreSQL rate-limiting table (`auth_rate_limits`) with atomic upserts (`.insert().onConflictDoUpdate()`) and rolling-window in-memory L1 cache to prevent race conditions during concurrent brute-force attacks (5 failed attempts -> 5-minute lockout).
- **Role & Department Scoping**: Server-side session and role checks enforce that Leads, Staff, HODs, and FICs can only act on their assigned communities or departments, returning `401` when signed out and `403` when unauthorized.
- **Open Redirect Protection**: Enforced strict origin resolution on login/callback redirects and canonical origin resolution on password-reset links.
- **Server-Side Conflict Guard**: Transactional 409 conflict detection enforcing the mandatory 7-day prior notice policy and double-booking prevention.
- **Defensive HTTP Headers**: Configured with OWASP recommendations (`X-XSS-Protection: 0`, `Strict-Transport-Security: max-age=31536000; includeSubDomains`).

---

## 📦 Production Build

```bash
# Verify production Turbopack build
pnpm build

# Start production server
pnpm start
```

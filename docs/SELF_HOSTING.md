# Self-Hosting SaveSlot

SaveSlot is designed as a single-college deployment: each institution runs its own instance backed by a PostgreSQL database (such as Supabase or Neon) and customizes its branding through environment variables.

---

## 1. Prerequisites

- **Node.js 22+** and **pnpm 10+** (or **Docker** with Docker Compose)
- A **PostgreSQL** database with **Supabase Auth** configured (`NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY`)

---

## 2. Environment Variables

Copy `.env.example` to `.env` and fill in your values:

```bash
cp .env.example .env
```

### Required

| Variable | Purpose |
| :--- | :--- |
| `NEXT_PUBLIC_SUPABASE_URL` | Your Supabase project URL |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Your Supabase public anon key |
| `SUPABASE_SERVICE_ROLE_KEY` | Server-only Supabase service role key required for Admin user creation, banning/deactivation, and deletion. Never expose to client bundles |
| `DATABASE_URL` | PostgreSQL connection string (or use discrete `DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASSWORD`, `DB_NAME`) |
| `NEXT_PUBLIC_CAMPUS_NAME` | Full college name shown in navigation, auth pages, and reports |
| `NEXT_PUBLIC_APP_URL` | Canonical public origin (e.g. `https://events.yourcollege.edu`). Required in production for password-reset links (returns `500` if unset), auth callbacks, and QR verification URLs |

### Recommended for Production

| Variable | Purpose |
| :--- | :--- |
| `NEXT_PUBLIC_ENABLE_DEMO_LOGINS` | Set to `false` in production to hide the quick demo login buttons on `/login` |
| `DB_POOL_MAX` | Connection pool size per instance (`2` for serverless like Vercel, `10` for long-running Node/Docker) |
| `DB_SSL_CA` | Optional PEM or base64-encoded CA certificate. When set, enforces strict TLS verification (`rejectUnauthorized: true`) and overrides conflicting SSL query params on `DATABASE_URL` |
| `DB_SSL_REJECT_UNAUTHORIZED` | Set to `false` for Supabase/managed poolers unless providing `DB_SSL_CA` or a runtime-trusted CA bundle |

### Optional Institutional Overrides

- `NEXT_PUBLIC_CAMPUS_SHORT_NAME` (auto-derived acronym from `NEXT_PUBLIC_CAMPUS_NAME` if omitted)
- `NEXT_PUBLIC_CAMPUS_SLUG` (auto-derived URL slug if omitted)
- `NEXT_PUBLIC_CAMPUS_TIMEZONE` (defaults to `Asia/Kolkata`)
- `NEXT_PUBLIC_CAMPUS_EMAIL_DOMAIN` (defaults to `campus.edu`)
- `NEXT_PUBLIC_SITE_URL` (deprecated fallback for auth callbacks; prefer `NEXT_PUBLIC_APP_URL`)

---

## 3. Database Setup & Migrations

Before starting the app for the first time, apply the SQL migrations in `migrations/`:

```bash
pnpm db:migrate:status
pnpm db:migrate
```

See [Database Migrations Guide](./MIGRATIONS.md) for details on the migration ledger and CI/CD automation.

---

## 4. Deploy Options

### Option A: Vercel (Recommended for Serverless)

1. Push your fork to GitHub and import the repository in Vercel.
2. Add the environment variables from Section 2 (keep `DB_POOL_MAX=2` and `NEXT_PUBLIC_ENABLE_DEMO_LOGINS=false`).
3. Ensure `migrations/` are applied to your production database (`pnpm db:migrate`).
4. Deploy — Vercel uses `pnpm build` automatically.

### Option B: Docker / Self-Hosted VPS

SaveSlot ships with a multi-stage `Dockerfile` and `docker-compose.yml` configured for Next.js `standalone` output (`DOCKER_BUILD=true`).

```bash
# Build and start the container on port 3000 (reads .env automatically)
docker compose up -d --build
```

Note: Because `NEXT_PUBLIC_*` variables are baked into the client bundle at build time, `docker-compose.yml` passes them as build arguments. Rebuild the image whenever you change `NEXT_PUBLIC_*` values.

---

## 5. Production Setup Checklist

1. **Environment variables**: Set `NEXT_PUBLIC_APP_URL` (exact `https://` origin), `NEXT_PUBLIC_ENABLE_DEMO_LOGINS=false`, `DB_POOL_MAX` (`2` for Vercel, `10` for Docker), and `DB_SSL_CA` if your database uses a private/custom CA.
2. **Supabase Auth URL config**: In Supabase Dashboard → Authentication → URL Configuration, set **Site URL** to `NEXT_PUBLIC_APP_URL` and add `<NEXT_PUBLIC_APP_URL>/auth/callback` to **Redirect URLs**.
3. **Database migrations**: Run `pnpm db:migrate:status` and `pnpm db:migrate` against production. **Never** run `scripts/seed.js` in production (it creates fixed demo passwords and blocks `NODE_ENV=production` / `VERCEL=1`).
4. **Password policy**: New and reset passwords require **10–128 characters**. Configure Supabase Auth's minimum password length to match (`10+`).
5. **Security headers & CSP**: Production responses include a baseline `Content-Security-Policy` header (without `'unsafe-eval'`). If you add external image/API hosts beyond `*.supabase.co` and `images.unsplash.com`, update `next.config.ts`.
6. **Verify after deploy**: Open `/`, `/login` (confirm demo buttons are hidden), `/forgot-password`, and `/verify/INVALID-CODE`, and check the browser console for zero CSP violations.

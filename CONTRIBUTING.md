# Contributing to SaveSlot

Thank you for your interest in contributing to SaveSlot! We welcome bug reports, feature enhancements, documentation improvements, and architectural suggestions.

---

## Code of Conduct

Please treat all members of the community with dignity, respect, and professionalism. We are dedicated to providing a welcoming, inclusive, and harassment-free environment for everyone.

---

## Getting Started

### Prerequisites

- **Node.js**: v22 or higher
- **pnpm**: v10 (`npm install -g pnpm`)
- **PostgreSQL**: PostgreSQL 15+ (or Supabase local/cloud project)

### Local Development Setup

1. **Fork and clone** the repository (add the original repo as `upstream`):

   ```bash
   git clone https://github.com/<your-username>/save-slot.git
   cd save-slot
   git remote add upstream https://github.com/builderclan/save-slot.git
   ```

2. **Install dependencies**:

   ```bash
   pnpm install
   ```

3. **Configure environment**:
   Copy `.env.example` to `.env` and fill in your Supabase & PostgreSQL credentials:

   ```bash
   cp .env.example .env
   ```

4. **Run database migrations**:

   ```bash
   pnpm db:migrate:status
   pnpm db:migrate
   ```

5. **Run the development server**:

   ```bash
   pnpm dev
   ```

   Open [http://localhost:3000](http://localhost:3000) to see the application.

---

## Coding Standards & Design Guidelines

- **Next.js 16 (App Router)**: Adhere to Turbopack conventions and Next.js 16 file-system routing. Notice that edge route proxies use `src/proxy.ts` (Next.js 16 convention replacing `middleware.ts`).
- **Styling**: Tailwind CSS v4. Avoid generic SaaS templates, neon pulses, rainbow gradients, and AI clichés. Maintain a quiet, high-craft Linear / Apple aesthetic.
- **Type Safety**: Write clean, strict TypeScript. Validate all API boundaries with **Zod 4**.
- **Database Safety**: Never run unbounded queries without limits. Use Drizzle ORM query builders via `src/lib/db.ts` (`withDbRetry`) so all queries are parameterized.
- **Concurrency**: Use explicit PostgreSQL row locks (`for("update")`) inside `db.transaction` when updating event approval states.

---

## Quality & Validation Pipeline

Before submitting a pull request, run the complete validation suite:

```bash
pnpm validate
```

This runs:

1. `pnpm db:migrate:check` (Migration ledger & filename validation)
2. `pnpm typecheck` (TypeScript strict mode)
3. `pnpm lint` (ESLint 10)
4. `pnpm test` (Vitest unit tests)
5. `pnpm build` (Production Turbopack build)

---

## Pull Request Guidelines

### Fork & Branch Workflow

All regular work (`feat`, `fix`, `refactor`, `docs`, `chore`) branches from **`develop`** and targets **`builderclan/save-slot:develop`** — never `main` (which is reserved for production releases).

1. **Keep your fork's `main` and `develop` clean:** Treat them strictly as mirrors of `upstream`. Do not commit or merge your own work into your fork's `develop`.
2. **Start every task on a fresh branch from `upstream/develop`:**

   ```bash
   git fetch upstream
   git switch develop
   git merge --ff-only upstream/develop
   git switch -c fix/issue-description
   ```

3. **Open the PR from your fork branch to OG `develop`:**
   - **base:** `builderclan/save-slot:develop`
   - **head:** `<your-username>/save-slot:fix/issue-description`
4. **Updating an open PR:** If your branch falls behind, sync from `upstream/develop` only — never merge `upstream/main` into your branch.
5. **After merge:** Delete the topic branch and start a fresh branch from the updated `upstream/develop` for any follow-up PR. Do not reuse a merged branch.

### Standards

1. **Branch Naming**:
   - `feat/your-feature-name`
   - `fix/issue-description`
   - `refactor/component-name`
   - `docs/short-description`
2. **Atomic Commits**: Keep changes logical, self-contained, and well-described using [Conventional Commits](https://www.conventionalcommits.org/) format (e.g. `feat(events): add recurring conflict checks`, `fix(auth): wrap user creation in transaction`).
3. **Tests**: Ensure any new business logic, API routes, or validation schemas are accompanied by unit tests under `__tests__/`.
4. **PR Template**: Complete every section of `.github/pull_request_template.md` (`## Problem`, `## Solution`, `## Type of Change`, `## Tests`, and checklist) when opening your pull request.
5. **How maintainers merge**: Topic PRs into `develop` are **squash-merged** (`develop` → `main` releases use a merge commit).

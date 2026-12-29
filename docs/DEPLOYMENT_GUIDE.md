# HOSTELOS — Deployment & Operations Guide

Target topology: **GitHub** (source, CI) → **Vercel** (Next.js hosting, preview
+ production) → **Neon Postgres** (database; server-side `pg` Pool + own auth +
RLS/SECURITY DEFINER RPCs). Demo mode (`NEXT_PUBLIC_DATA_BACKEND` unset) uses
browser `localStorage` and is always labelled `DEMO DATA`.

## 1. Prerequisites

- Node.js ≥ 22 (built/verified on Node 26), npm ≥ 10.
- GitHub repository with Actions enabled.
- Vercel account/project linked to the repository (Neon Postgres provisioned
  via Vercel Marketplace or any Postgres 17 with a `DATABASE_URL`).
- Docker locally (for the Postgres 17 SQL test runner), or `TEST_DATABASE_URL`
  pointing at a disposable Postgres database.

## 2. Environment variables

| Variable | Where | Required | Notes |
| --- | --- | --- | --- |
| `NEXT_PUBLIC_DATA_BACKEND` | Vercel (all envs), local `.env.local` | no (default `demo`) | `demo` or `neon` |
| `DATABASE_URL` | Vercel (all envs), local `.env.local` | when backend=neon | Neon pooled Postgres URL (server-only; Neon's `POSTGRES_*`/`PG*` vars are also accepted) |
| `INTEGRATION_API_KEYS` | Vercel (all envs), local `.env.local` | for `/api/v1/integration/*` | Server-only comma-separated `label=key` or raw keys, min 16 chars; unset → integration endpoints return `503 INTEGRATION_DISABLED` |
| `NEXT_PUBLIC_SITE_URL` | Vercel | recommended | Canonical URL for metadata |
| `SESSION_SECRET`, `NEON_AUTH_*` | — | reserved | Unused: own auth uses scrypt password hashes + `hostelos_session` cookie; `VITE_NEON_AUTH_URL` placeholder is unused |
| `VERCEL_TOKEN`, `VERCEL_ORG_ID`, `VERCEL_PROJECT_ID` | GitHub Actions secrets | optional CI deploy | Not needed if Vercel Git integration is used |

Copy `.env.example` → `.env.local` and set `NEXT_PUBLIC_DATA_BACKEND=neon` +
`DATABASE_URL` for local Neon mode. `.env*` files are git-ignored. Never place
database URLs or API keys in `NEXT_PUBLIC_*` variables.

## 3. Local development

```bash
npm ci
npm run dev          # http://localhost:3000 (demo backend by default)
npm run typecheck
npm run lint
npm test             # vitest unit tests
npm run build
npm run test:e2e     # Playwright (start dev/preview server automatically)
npm run test:sql     # spins postgres:17-alpine in Docker, runs migrations + supabase/tests
```

Demo accounts are listed on `/login` and in README. Demo mode needs no
environment variables and is always labelled `DEMO DATA`.

## 4. Database migrations (Supabase)

Migrations live in `supabase/migrations/` and are applied in filename order:

1. `0001_schema.sql` — types, tables, constraints, indexes.
2. `0002_functions.sql` — private helpers, triggers, security-definer RPCs.
3. `0003_rls.sql` — enables RLS and creates policies.

Applying to a hosted project:

```bash
supabase link --project-ref <project-ref>
supabase db push            # or: supabase migration up --linked
```

Rules:
- Migrations are append-only once merged to `main`; fix forward with a new
  numbered migration. Never edit a released migration.
- Production migrations happen only from `main` after preview/staging
  validation; database backups verified before applying destructive changes.
- Local validation: `npm run test:sql` (Docker `postgres:17-alpine`, auth
  shim) must pass in CI.

## 5. First production bootstrap (Supabase)

1. Create project (choose region per institution legal review), enable
   email/password auth, disable public sign-ups (invite/admin-only).
2. Apply migrations.
3. Insert institution, campus, departments, hostels, rooms and
   `system_settings` using the SQL editor or an admin script (not demo seed).
4. Create staff accounts via Supabase Auth admin API, insert matching
   `profiles` (role `super_admin`/`warden`) and warden assignments.
5. Students: create auth users + `profiles` + `students` (Phase 3 CSV import
   wizard) — never insert demo accounts into production.
6. Verify: anon key + RLS denies cross-tenant reads (run SQL tests against a
   staging project or use `supabase/tests` locally); set `NEXT_PUBLIC_DATA_BACKEND=supabase`
   in Vercel production environment.

## 5b. Current live deployment (2026-12-29)

- **Production URL:** https://hostelos-kappa.vercel.app
- **Vercel project:** `chavansrikars-projects/hostelos`
  (`prj_CrZmwf1Cr82ra4YA2XvEOjruilIo`, org `team_hUs9RAFo9j62iARCEDZUAr5V`),
  linked to GitHub `chavansrikar/hostelos`.
- **Mode:** live Neon backend (`NEXT_PUBLIC_DATA_BACKEND=neon` in Production,
  Preview and Development) with migrations `db/migrations/0001..0012` applied
  to Neon. Demo mode remains the default when the variable is unset.
- **Deploy command used:** snapshot copy excluding `node_modules`, `.next`,
  `.git`, `.env*` → `vercel --prod --yes`, after `npm run lint && npm run
  typecheck && npm test && npm run build` and `npm run test:sql`.
- **Verification:** `GET /api/health` → 200 `status: ok, backend: neon,
  backendReady: true, integrationApi: true`; `node scripts/smoke.mjs
  https://hostelos-kappa.vercel.app` → 34/34 checks pass; authenticated
  `/api/v1/integration/*` endpoints return 200 while unauthenticated calls
  return 401.
- **Integration API keys:** generate with `openssl rand -hex 24` and add
  `INTEGRATION_API_KEYS=<label>=<key>` (comma-separate multiple keys) in Vercel
  for Production, Preview and Development (`vercel env add INTEGRATION_API_KEYS
  production`, etc.), then redeploy. Rotate by replacing the env value and
  redeploying. Keys are never logged or exposed to the browser.
- **Database migrations:** `DATABASE_URL=... npm run db:migrate` applies new
  `db/migrations/*.sql` idempotently and records them in
  `public.schema_migrations`.

## 6. Vercel deployment

1. Import the GitHub repo into Vercel (framework preset: Next.js, Node 22+).
2. Production branch: `main`. Preview deployments for `develop` and feature
   PRs are automatic.
3. Set environment variables per environment (Production/Preview/Development:
   `NEXT_PUBLIC_DATA_BACKEND=neon`, Neon `DATABASE_URL`, `INTEGRATION_API_KEYS`).
4. Build command `npm run build`; install `npm ci`; output auto.
5. CLI alternative: `vercel link`, `vercel --prod` (with Vercel token env in
   CI). CI workflow `.github/workflows/ci.yml` runs gates; Vercel's Git
   integration handles deployments, or an optional deploy job can call
   `vercel pull && vercel build --prod && vercel deploy --prebuilt --prod`.
6. Verify after deploy: `GET /api/health` returns `200` `status: ok`; landing,
   `/login`, and the three demo role journeys work; no `SERVICE_ROLE` string in
   client bundles.

## 7. CI/CD pipeline (`.github/workflows/ci.yml`)

Jobs on push/PR:
1. `quality` — `npm ci`, `npm run lint`, `npm run typecheck`, `npm test`,
   `npm run build`.
2. `e2e` — Playwright Chromium against production build (`npm run test:e2e`),
   uploads traces/screenshots on failure.
3. `sql` — `postgres:17-alpine` service, apply migrations, run
   `supabase/tests/*.sql`, fail on any assertion.

Branch flow: `feature/*` → PR → preview deploy + CI → `develop` → integration
checks → PR to `main` → production. Branch protection on `main` requires PR +
passing checks (admins may bypass for emergency hotfixes; document in PR).

## 8. Rollback procedures

- **Frontend:** Vercel → Deployments → previous production deployment →
  "Promote to Production" (instant, immutable builds). Or `git revert` on
  `main` and redeploy.
- **Database:** migrations are additive/fix-forward. If a migration causes an
  incident: stop writes if needed (maintenance), restore from Supabase backup
  / PITR (paid plans) to a new project or point-in-time, repoint env vars, and
  record the incident. Never run destructive DDL without a verified backup.
- **Auth/config:** revert env var changes in Vercel + redeploy; rotate Supabase
  keys if compromise suspected.

## 9. Monitoring & operations

- Uptime check on `/api/health` (Vercel monitoring / external probe).
- Vercel runtime logs + Supabase logs; Phase 4 adds Sentry (client/server)
  with PII scrubbing.
- Overdue sweep: schedule `select public.sweep_overdue();` (Supabase pg_cron
  every 5 minutes) or call it lazily on dashboard load; document the cron in
  the project runbook.
- Backup verification: monthly restore drill to a scratch project (Phase 4).
- Key rotation: Supabase anon/service keys and Vercel tokens rotated on
  schedule or incident; update GitHub/Vercel secrets; redeploy.

## 10. Pre-launch checklist

- [ ] Institution privacy notice, consent and retention approved; translations
      professionally reviewed.
- [ ] Demo mode disabled in production env (`NEXT_PUBLIC_DATA_BACKEND=neon` + `DATABASE_URL`).
- [ ] No demo accounts/data in production database.
- [ ] RLS + SQL tests pass on Postgres 17 and staging.
- [ ] E2E, a11y, responsive matrix pass on the production build.
- [ ] Branch protection, CI checks and Vercel production env verified.
- [ ] Backups enabled; restore drill completed; rollback steps rehearsed.
- [ ] Support/training plan for wardens (tutorials, printed quick guide).

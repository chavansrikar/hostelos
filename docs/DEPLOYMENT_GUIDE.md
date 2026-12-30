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
| `DATABASE_URL_UNPOOLED` | local `.env.local`, migration runners | recommended for DDL | Direct (non-pooler) Neon endpoint; `scripts/db-migrate.sh` prefers it over `DATABASE_URL` and falls back to `TEST_DATABASE_URL` |
| `NEXT_PUBLIC_PWA_DEV` | local dev / E2E only | no | Set to `1` to register the service worker outside production builds (Playwright dev webServer sets it); leave unset in production |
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
npm run test:e2e     # Playwright E2E + axe + responsive in demo mode (auto-starts :3101)
npm run test:load    # HTTP load test (LOAD_PATH, LOAD_CONCURRENCY, LOAD_DURATION_SECONDS, ...)
npm run test:sql     # postgres:17-alpine in Docker (or TEST_DATABASE_URL), runs db/migrations + db/tests
```

Demo accounts are listed on `/login` and in README. Demo mode needs no
environment variables and is always labelled `DEMO DATA`. Playwright runs
against a demo-mode Next dev server on `127.0.0.1:3101` (hermetic, no DB);
set `E2E_BASE_URL` to target an already-running server instead. On machines
with a cached Playwright Chromium, `playwright.config.ts` discovers the
`chromium-*` executable automatically; CI runs
`npx playwright install --with-deps chromium` first.

## 4. Database migrations (Neon Postgres)

Migrations live in `db/migrations/` and are applied in filename order
(`0001_schema.sql` … `0018_issue_screenshots_followups.sql`).
`scripts/db-migrate.sh` applies pending files idempotently and records them in
`public.schema_migrations`. It prefers `DATABASE_URL_UNPOOLED` (direct
connection, more reliable for DDL) and falls back to `DATABASE_URL`:

```bash
DATABASE_URL=postgresql://... npm run db:migrate
# or, with .env.local loaded:
set -a && . ./.env.local && set +a && bash scripts/db-migrate.sh
```

Rules:
- Migrations are append-only once merged to `main`; fix forward with a new
  numbered migration. Never edit a released migration.
- Production migrations happen only from `main` after preview/staging
  validation; database backups/PITR verified before applying destructive
  changes.
- Local validation: `npm run test:sql` (Docker `postgres:17-alpine` with the
  auth shim, or an external `TEST_DATABASE_URL`) runs all migrations
  (`0001..0018`) and SQL assertions (`db/tests/00..17`) and must pass in CI.

## 5. First production bootstrap (Neon)

1. Provision Neon Postgres (Vercel Marketplace or Neon console; choose region
   per institution legal review) and set the pooled `DATABASE_URL` server-side
   in Vercel for Production, Preview and Development.
2. Apply migrations with `DATABASE_URL=... npm run db:migrate`.
3. Seed institution, campus, departments, hostels, rooms and
   `system_settings` using an admin script (not the demo seed for real data).
4. Create staff accounts with scrypt password hashes in `profiles`
   (`super_admin`, `warden`, `monitor`) and warden assignments. Sessions are
   issued by `/api/auth/login` via the `hostelos_session` cookie.
5. Add students (`profiles` + `students`) via admin tooling / CSV import
   (planned) — never insert real student data before privacy/consent approval.
   The current showcase deployment is intentionally seeded with the fictional
   ACE Engineering College dataset (130 students, 4 hostels, demo accounts with
   password `demo1234`); replace it before real institutional use.
6. Verify: SQL tests pass against a scratch Postgres 17, set
   `NEXT_PUBLIC_DATA_BACKEND=neon` in Vercel, then check `/api/health`
   (`backend: "neon"`, `backendReady: true`) and `scripts/smoke.mjs`.

## 5b. Current live deployment (2026-12-30)

- **Production URL:** https://hostelos-os.vercel.app (canonical;
  `NEXT_PUBLIC_SITE_URL=https://hostelos-os.vercel.app` set for
  production/preview/development). The legacy `https://hostelos-kappa.vercel.app`
  domain answers with a Vercel `308` redirect to the canonical URL.
  `hostelos.vercel.app` cannot be used — Vercel returns `409
  owned-on-other-team` because an unrelated HostelOS product owns it.
- **Vercel project:** `chavansrikars-projects/hostelos`
  (`prj_CrZmwf1Cr82ra4YA2XvEOjruilIo`, org `team_hUs9RAFo9j62iARCEDZUAr5V`),
  linked to GitHub `chavansrikar/hostelos`.
- **Mode:** live Neon backend (`NEXT_PUBLIC_DATA_BACKEND=neon` in Production,
  Preview and Development) with migrations `db/migrations/0001..0018` applied
  to Neon. Demo mode remains the default when the variable is unset.
- **PWA/serving:** `/manifest.webmanifest` (standalone, 192/512/maskable icons,
  `/report` + `/report/status` shortcuts), `/sw.js` served with
  `Cache-Control: no-cache, no-store, must-revalidate` and
  `Service-Worker-Allowed: /` (`next.config.ts` headers), `/offline.html`
  self-contained trilingual offline notice, `/icons/*`. The service worker
  never intercepts or caches `/api/*`, non-GET, cross-origin, range or `_rsc`
  requests. Production CSP/security headers (HSTS, `nosniff`,
  `X-Frame-Options: DENY`, Referrer-Policy, Permissions-Policy, COOP) are set
  in `next.config.ts`; `poweredByHeader: false`.
- **Deploy command used:** snapshot copy excluding `node_modules`, `.next`,
  `.git`, `.env*` → `vercel --prod --yes`, after `npm run lint && npm run
  typecheck && npm test && npm run build`, `npm run test:sql` and
  `npm run test:e2e`.
- **Verification:** `GET /api/health` → 200 `status: ok, backend: neon,
  backendReady: true, integrationApi: true`; `node scripts/smoke.mjs
  https://hostelos-os.vercel.app` → 39/39 checks pass (prior ACE release; current release count recorded in `PROJECT_STATUS.md`); authenticated
  `/api/v1/integration/*` endpoints return 200 while unauthenticated calls
  return 401. PWA assets checked directly: `/manifest.webmanifest`, `/sw.js`
  headers (`service-worker-allowed: /`, `cache-control: no-cache, no-store,
  must-revalidate`), `/offline.html`, `/icons/icon-192.png`.
- **Current release deploy (2026-12-30, group exits + issue screenshots/follow-ups + hardening + PWA):** recorded after live deployment in `PROJECT_STATUS.md` and `SESSION_HANDOFF.md` (see §5b verification below).
- **Prior release deploy (2026-12-30, commit `f963af5`, ACE campus portal):**
  deployment `dpl_CAUMUhw5yjWXBhzKrn6d3vYXV5CQ`
  (`hostelos-bpg4h9so6-chavansrikars-projects.vercel.app`), aliased to
  https://hostelos-os.vercel.app; `/api/health` 200 `version:"0.2.0"
  backend:"neon" backendReady:true integrationApi:true`; `scripts/smoke.mjs`
  **39/39 PASS** (owner + monitor module routes/watchtower/patterns, full
  student→warden request lifecycle, public report/feedback/updates); live Neon
  migrations `0013`–`0015` applied before deploy.
- **Latest hardening redeploy (2026-12-29, commit `2eb2aa8`):** deployment
  `hostelos-51y3eycha-...` ready; `scripts/smoke.mjs` 34/34 PASS; live UI
  overflow 8/8 (public 360px, owner 390px); integration API health/summary 200
  (130 students, 4 hostels, 80 requests, 3 overdue), no auth 401, `limit=0`
  422 `VALIDATION`. Vercel env already includes `INTEGRATION_API_KEYS`.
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

Jobs on push (`main`, `develop`, `feature/**`) and PRs to `main`/`develop`:
1. `quality` — Node 22, `npm ci`, `npm run lint`, `npm run typecheck`,
   `npm test` (vitest **241/241**), `npm run build` in Neon mode (no DB env
   required at build time).
2. `sql` — `postgres:17-alpine` service with a health check, PostgreSQL client
   installed, `npm run test:sql` using `TEST_DATABASE_URL` (**36/36** assertions
   covering migrations `0001..0018` + SQL tests `00..17`).
3. `e2e` — `npx playwright install --with-deps chromium`, then
   `npx playwright test` against the demo-mode dev server on `:3101` (which
   sets `NEXT_PUBLIC_PWA_DEV=1`; **45** tests: public feedback, owner updates,
   owner triage, authz guards, group exits, issue screenshots/follow-ups, PWA,
   security headers/offline sync, responsive matrix, axe WCAG 2.1 A/AA
   serious/critical gate). Uploads `test-results/` on failure and requests
   `CI=true` (1 worker, 1 retry).

Load testing is run on demand: `LOAD_PATH=/api/health LOAD_CONCURRENCY=5
LOAD_DURATION_SECONDS=10 npm run test:load -- http://localhost:3100`
(thresholds: p95 ≤ `LOAD_MAX_P95_MS` default 5000ms, error rate ≤
`LOAD_MAX_ERROR_RATE` default 0.05; optional `LOAD_API_KEY` for integration
endpoints).

Verified on GitHub Actions run [52477054873](https://github.com/chavansrikar/hostelos/actions/runs/52477054873)
(commit `2eb2aa8`): quality 1m06s, SQL 27s, E2E 3m43s — all green (only a
Node 20 actions deprecation annotation).

Branch flow: `feature/*` → PR → preview deploy + CI → `develop` → integration
checks → PR to `main` → production. Branch protection on `main` requires PR +
passing checks (admins may bypass for emergency hotfixes; document in PR).

## 8. Rollback procedures

- **Frontend:** Vercel → Deployments → previous production deployment →
  "Promote to Production" (instant, immutable builds). Or `git revert` on
  `main` and redeploy.
- **Database:** migrations are additive/fix-forward. If a migration causes an
  incident: stop writes if needed, restore from Neon branch/backup or PITR to a
  new branch/endpoint, repoint `DATABASE_URL`, and record the incident. Never
  run destructive DDL without a verified backup.
- **Auth/config:** revert env var changes in Vercel + redeploy; rotate Neon
  credentials or `INTEGRATION_API_KEYS` if compromise suspected.

## 9. Monitoring & operations

- Uptime check on `/api/health` (Vercel monitoring / external probe).
- Vercel runtime logs + Neon logs/insights; Phase 4 adds Sentry (client/server)
  with PII scrubbing.
- Overdue sweep: schedule `select public.sweep_overdue();` (Neon `pg_cron`
  every 5 minutes or a Vercel Cron route) or call it lazily on dashboard load;
  document the cron in the project runbook.
- Backup verification: monthly restore drill to a scratch Neon branch (Phase 4).
- Key rotation: Neon `DATABASE_URL`, `INTEGRATION_API_KEYS` and Vercel/GitHub
  tokens rotated on schedule or incident; update env/secrets; redeploy.

## 10. Pre-launch checklist

- [ ] Institution privacy notice, consent and retention approved; translations
      professionally reviewed.
- [x] Demo mode disabled in production env (`NEXT_PUBLIC_DATA_BACKEND=neon` + `DATABASE_URL`).
- [ ] No demo accounts/data in production database (currently showcase seed; replace before real use).
- [ ] RLS + SQL tests pass on Postgres 17 and staging.
- [ ] E2E, a11y, responsive matrix pass on the production build.
- [ ] Branch protection, CI checks and Vercel production env verified.
- [ ] Backups enabled; restore drill completed; rollback steps rehearsed.
- [ ] Support/training plan for wardens (tutorials, printed quick guide).

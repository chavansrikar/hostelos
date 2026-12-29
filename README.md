# HOSTELOS — Smart Hostel Operations Management System

> **Demo data notice:** The default build runs on a deterministic, clearly
> labelled **DEMO** data backend (browser `localStorage`). Nothing shown in
> demo mode is live institutional information.

**Live deployment:** **https://hostelos-kappa.vercel.app** — running the
**Neon Postgres live backend** (`NEXT_PUBLIC_DATA_BACKEND=neon`, own auth,
RLS + SECURITY DEFINER RPCs). Issue/suggestion/feedback reporting, owner
triage, the website updates changelog, and the read-only integration API are
live. Demo mode (`NEXT_PUBLIC_DATA_BACKEND` unset) keeps state per browser in
`localStorage` and is always labelled `DEMO DATA`; use the demo accounts on
`/login` to explore any role.

HOSTELOS gives a college three purpose-built experiences on one secure
platform:

- **Owner Console** — institutional KPIs, live movement, hostel/student/warden
  administration, analytics, reports, corrections and an append-only audit log.
- **Warden Easy Mode** (default) + Advanced Mode — four giant actions in
  Telugu / English / Hindi, optional voice guidance, illustrated tutorials, and
  one-tap **Approve**, **Confirm Student Went Outside**, **Confirm Student
  Returned**.
- **Student App** — mobile-native exit requests (voice-to-text, reason
  categories, optional photo evidence), live status tracking, return
  confirmation and personal history.

The core workflow treats **permission**, **physical departure** and **physical
return** as separate, attributed, append-only events — with a state machine
enforced in TypeScript and mirrored in PostgreSQL RPCs + Row Level Security.

## Quick start

```bash
npm ci
npm run dev          # http://localhost:3000 (demo backend)
```

```bash
npm run typecheck    # tsc --noEmit
npm run lint         # eslint
npm test             # vitest unit tests
npm run build        # production build
npm run test:e2e     # Playwright E2E + axe + responsive (demo mode, starts :3101)
npm run test:load    # HTTP load test (set LOAD_PATH, LOAD_CONCURRENCY, ...)
npm run test:sql     # Postgres 17 (Docker or TEST_DATABASE_URL) migrations + RLS/RPC tests
npm run verify       # lint + typecheck + unit + build + sql
node scripts/smoke.mjs http://localhost:3100                  # browser smoke, local
node scripts/smoke.mjs https://hostelos-kappa.vercel.app     # browser smoke, live
```

## Demo accounts

Open `/login` and use a one-tap demo card (or the listed email with the demo
password `demo1234`; demo mode accepts the demo accounts only).

| Role | Email | Notes |
| --- | --- | --- |
| Owner (Super Admin) | `owner@hostelos.demo` | Dr. Rajeshwari Prasad — full institutional console |
| Warden — Kaveri Boys Hostel | `warden@hostelos.demo` | Lakshmi Devi — Easy Mode default, Telugu |
| Warden — Godavari Boys Hostel | `warden2@hostelos.demo` | Srinivas Rao — tests hostel isolation |
| Student — Kaveri (A-204) | `student@hostelos.demo` | Arjun Reddy, CSE 3rd year |
| Student — Godavari | `student2@hostelos.demo` | Rohit Sharma, ECE 2nd year |

## What is implemented

See `docs/FEATURE_REGISTRY.md` (statuses + evidence) and
`docs/PROJECT_STATUS.md` for the current, verified state of the build.
Highlights:

- Full exit request lifecycle: `DRAFT → PENDING → NEEDS_CLARIFICATION ↔
  PENDING → APPROVED → EXIT_VERIFIED → RETURN_PENDING → RETURNED`, plus
  `REJECTED`, `CANCELLED`, `OVERDUE`.
- Warden Easy Mode (four large actions, no tables, ≥64px targets, large text,
  high contrast, reduced motion, audio feedback, read-aloud, tutorials,
  voice assistant with confirmation gate) and Advanced Mode.
- Student mobile app with category chips, voice-to-text, optional camera
  evidence preview, live tracker, return confirmation, history, alerts.
- Owner console with KPIs, charts, hostel/student/warden management, movement
  monitor, analytics, reports with CSV + print PDF, corrections, audit log,
  settings.
- Live issue reporting, suggestions & feedback (`/report`, `/feedback`, owner
  triage inbox `/owner/issues`) and a public website updates changelog
  (`/updates`) managed by the owner at `/owner/updates`.
- i18n: English, Telugu, Hindi (engineering translations — institutional
  review pending before production).
- Neon Postgres backend: `db/migrations/0001..0012` (schema, RPCs, RLS,
  append-only audit, issues/feedback, site updates, integration API) with SQL
  tests (`db/tests/`) and own scrypt auth + `hostelos_session` cookie.
- Read-only Integration API (`/api/v1/integration/*`) for ERP/SIS clients.
- Automated verification: vitest unit tests (131), SQL tests (24/24), Playwright
  E2E + axe + responsive matrix (21), HTTP load test, live smoke (34/34).

## Architecture at a glance

- **Next.js 16 App Router**, React 19, TypeScript strict, Tailwind CSS v4,
  Radix primitives, Lucide icons, Recharts, Motion.
- `src/lib/domain/` — pure domain: state machine, policies, zod validation,
  timezone, analytics, CSV.
- `src/lib/data/` — deterministic demo seed + pure command reducers + store.
- `src/lib/db/` — Neon Postgres pg Pool, session context, HTTP helpers.
- `src/lib/issues/` — issue/suggestion/feedback + website updates types,
  zod schemas and demo localStorage store.
- `src/app/api/` — `/api/health`, `/api/auth/*`, `/api/state`, `/api/command`,
  `/api/issues` (report/triage), `/api/updates` (public changelog + owner manager),
  `/api/v1/integration/*` (read-only ERP/SIS exports, API-key auth).
- `db/migrations/` — SQL schema, RPCs, RLS, audit (source of truth for Neon);
  `db/tests/` — SQL assertions.
- `tests/e2e/` — Playwright end-to-end, accessibility (axe) and responsive
  suite; `.github/workflows/ci.yml` — quality, SQL and E2E CI jobs.
- `src/i18n/` — typed en/te/hi dictionaries.
- Detailed docs: `docs/SYSTEM_ARCHITECTURE.md`, `docs/DATABASE_SCHEMA.md`,
  `docs/API_DOCUMENTATION.md`, `docs/AUTHORIZATION_MATRIX.md`,
  `docs/SECURITY_POLICY.md`, `docs/DEPLOYMENT_GUIDE.md`.

## Documentation index (`docs/`)

`PRODUCT_VISION.md` · `PRODUCT_REQUIREMENTS.md` · `FEATURE_REGISTRY.md` ·
`FEATURE_ROADMAP.md` · `USER_PERSONAS.md` · `USER_JOURNEYS.md` ·
`ACCESSIBILITY_GUIDELINES.md` · `DESIGN_SYSTEM.md` · `SYSTEM_ARCHITECTURE.md` ·
`DATABASE_SCHEMA.md` · `API_DOCUMENTATION.md` · `AUTHORIZATION_MATRIX.md` ·
`SECURITY_POLICY.md` · `PRIVACY_POLICY_DRAFT.md` · `DATA_RETENTION_POLICY.md` ·
`DEPLOYMENT_GUIDE.md` · `TESTING_STRATEGY.md` · `TEST_CASES.md` ·
`RELEASE_NOTES.md` · `DECISIONS.md` · `KNOWN_ISSUES.md` · `PROJECT_STATUS.md` ·
`SESSION_HANDOFF.md`

Contributor/AI-agent contract: **`AGENTS.md`**.

## Environment variables

Copy `.env.example` to `.env.local` for Neon mode (demo mode needs no env):

| Variable | Default | Purpose |
| --- | --- | --- |
| `NEXT_PUBLIC_DATA_BACKEND` | `demo` | `demo` (browser localStorage, labelled `DEMO DATA`) or `neon` (live Neon Postgres via server API) |
| `DATABASE_URL` | — | Neon pooled Postgres connection string (server-only; also accepts Neon's `PG*`/`POSTGRES_*` Vercel vars) |
| `SESSION_SECRET` / `NEON_AUTH_*` | — | Reserved; own auth uses `hostelos_session` cookie + scrypt password hashes. `NEON_AUTH_*` placeholders are unused |
| `INTEGRATION_API_KEYS` | — | Server-only API keys for `/api/v1/integration/*` (comma-separated `label=key` or raw, min 16 chars) |
| `NEXT_PUBLIC_SITE_URL` | `http://localhost:3000` | Canonical URL |

Never put a database URL or secrets in `NEXT_PUBLIC_*` or commit `.env*` files.
For Neon mode run `npm run db:migrate` (or `bash scripts/db-migrate.sh`) with
`DATABASE_URL` set; migrations live in `db/migrations/` and SQL tests in
`db/tests/` (`npm run test:sql`).

## Branching & contribution

`main` (production) ← `develop` (integration) ← `feature/*` branches. See
`AGENTS.md` for commit conventions, session-start checklist, testing gates and
the handoff format (`docs/SESSION_HANDOFF.md`). Every new AI session must start
by reading `AGENTS.md` and `docs/SESSION_HANDOFF.md`.

## License

Proprietary — © 2026. Demo identities, institutions and data are fictional.

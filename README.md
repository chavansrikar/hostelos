# HOSTELOS — Smart Hostel Operations Management System

> **Demo data notice:** The default build runs on a deterministic, clearly
> labelled **DEMO** data backend (browser `localStorage`). Nothing shown in
> demo mode is live institutional information.

**Live deployment:** **https://hostelos-os.vercel.app** — running the
**Neon Postgres live backend** (`NEXT_PUBLIC_DATA_BACKEND=neon`, own auth,
RLS + SECURITY DEFINER RPCs). Issue/suggestion/feedback reporting (with
annotated screenshots and a public `/report/status` tracker + post-resolution
follow-ups), owner triage, the website updates changelog, group exit requests,
the installable PWA, the read-only integration API and hardened API/DB path
(timeouts/retries, distributed rate limits, CSP/security headers) are live.
Demo mode (`NEXT_PUBLIC_DATA_BACKEND` unset) keeps state per browser in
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
node scripts/smoke.mjs https://hostelos-os.vercel.app     # browser smoke, live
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
| Student — Kaveri (group exit mate) | `student4@hostelos.demo` | Kiran Kumar, stu-131 — demo `DEMO_DB_VERSION=4` |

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
- Group exit requests: one lead requests for up to 5 companions (max 6 incl.
  lead), same hostel, active, no other active participation; single lifecycle
  and warden action; members read/notified; lead-only mutations.
- Live issue reporting, suggestions & feedback (`/report`, `/feedback`, owner
  triage inbox `/owner/issues`) with an optional annotated screenshot
  (arrow/pin/circle/comment), public status tracker (`/report/status`),
  post-resolution reporter follow-ups (feedback/suggestion) and owner
  screenshot deletion after resolution; public website updates changelog
  (`/updates`) managed at `/owner/updates`.
- Installable PWA: manifest, install button (Chromium prompt / iOS hint),
  service worker caching static assets + trilingual offline notice only
  (never `/api/*`); PWA icons, favicon and the offline notice share the
  blue hostel-building brand mark.
- Production hardening: pooled DB timeouts/retries, health timeout → `503`, 429
  + `Retry-After` distributed rate limits (migration `0017`), NeonStore
  timeout/retry/online sync, strict CSP/security headers.
- Plain ACE campus UI (2026-12-31, D-038): quiet cream/white surfaces, solid ACE-blue buttons, 1px bordered cards, plain labels, no decorative ornaments or hover effects; mobile-safe shells verified at 320/360/390/820/1280px. Landing cleanup (D-040): the Warden preview card and all four preview tiles are removed (single-column hero), and the official ACE college logo (`public/ace-logo.svg`) sits in the header next to the HOSTELOS logo under the gold ACE notice strip. D-041 replaced the door glyph with a blue hostel-building logo mark (also used for PWA icons, favicon and offline notice) and trimmed the landing to a clear professional overview: hero, compact demo card with the single `DEMO DATA` pill, three role cards, ACE campus details and footer (removed feature pillars, duplicate CTAs, repeated notice and footer pill).
- i18n: English, Telugu, Hindi — **1921 keys each** (engineering translations;
  institutional review pending before production).
- Neon Postgres backend: `db/migrations/0001..0018` (schema, RPCs, RLS,
  append-only audit, issues/feedback, site updates, integration API, modules,
  group exits, rate limits, issue screenshots/follow-ups) with SQL tests
  (`db/tests/`) and own scrypt auth + `hostelos_session` cookie.
- Read-only Integration API (`/api/v1/integration/*`) for ERP/SIS clients.
- Automated verification: vitest unit tests (**241/241**), SQL tests
  (**36/36**), Playwright E2E + axe + responsive matrix (**49/49**), HTTP load
  test, live smoke.

## Architecture at a glance

- **Next.js 16 App Router**, React 19, TypeScript strict, Tailwind CSS v4,
  Radix primitives, Lucide icons, Recharts, Motion.
- `src/lib/domain/` — pure domain: state machine, policies, zod validation,
  timezone, analytics, CSV.
- `src/lib/data/` — deterministic demo seed + pure command reducers + store.
- `src/lib/db/` — Neon Postgres pg Pool, session context, HTTP helpers.
- `src/lib/issues/` — issue/suggestion/feedback + website updates types,
  zod schemas, screenshot/annotation helpers (`screenshot.ts`), presentation
  helpers and demo localStorage store.
- `src/lib/domain/group.ts` + `src/lib/rate-limit.ts` — group companion rules
  and distributed/memory rate limiter.
- `src/app/api/` — `/api/health`, `/api/auth/*`, `/api/state`, `/api/command`,
  `/api/exit-requests/mates`, `/api/issues` (report/triage),
  `/api/issues/status` (public status + follow-up), `/api/issues/screenshot`
  (owner delete after resolution), `/api/updates` (public changelog + owner
  manager), `/api/v1/integration/*` (read-only ERP/SIS exports, API-key auth).
- `db/migrations/` — SQL schema, RPCs, RLS, audit (source of truth for Neon);
  `db/tests/` — SQL assertions.
- `public/` — PWA assets (`manifest.webmanifest` generated by
  `src/app/manifest.ts`, `sw.js`, `offline.html`, `icons/*`).
- `tests/e2e/` — Playwright end-to-end, accessibility (axe), PWA, security and
  responsive suite; `.github/workflows/ci.yml` — quality, SQL and E2E CI jobs.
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
| `DATABASE_URL_UNPOOLED` | — | Direct Neon connection preferred by `scripts/db-migrate.sh` for DDL (falls back to `DATABASE_URL`) |
| `NEXT_PUBLIC_PWA_DEV` | — | Dev/test only: set `1` to register the service worker outside production builds (Playwright webServer sets it) |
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

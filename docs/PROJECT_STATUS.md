# HOSTELOS — Project Status

> Status is updated at the end of every working session. Evidence lives in
> `FEATURE_REGISTRY.md` and `SESSION_HANDOFF.md`. Last update: 2026-12-29
> (v2 live feedback/suggestions + website updates; read-only Integration API;
> Neon live backend).

## Current phase

**Production-capable app live on Vercel with Neon Postgres backend.** Owner,
Warden Easy + Advanced, Student, and read-only Monitor experiences are complete.
Live issue reporting, suggestions & feedback, owner triage inbox, a public
website updates changelog, and the read-only integration API are implemented
end-to-end with RLS + SECURITY DEFINER RPCs. Remaining backlog: Playwright
E2E/axe/CI, notification channel adapters.

## Live deployment

- **Production URL:** https://hostelos-kappa.vercel.app
- **Project:** `chavansrikars-projects/hostelos` (`prj_CrZmwf1Cr82ra4YA2XvEOjruilIo`), connected to GitHub `chavansrikar/hostelos`.
- **Backend on live:** `neon` (Neon Postgres via `NEXT_PUBLIC_DATA_BACKEND=neon`; Vercel env for production/preview/development). Demo mode remains the default when the variable is unset and is always labelled `DEMO DATA`.
- **Health:** `GET /api/health` → `200` `{"status":"ok","service":"hostelos","version":"0.2.0","backend":"neon","backendReady":true,"database":"configured","demoData":true,"integrationApi":true,...}`.
- **Public live pages:** `/report` (unified issue/suggestion/feedback form), `/feedback` (suggestions & feedback), `/updates` (Website updates / What's new), plus role consoles.
- **Owner inbox:** `/owner/issues` (status + kind filters, triage note, audit); **owner updates manager:** `/owner/updates` (draft/published, kind, linked report, delete) — published entries appear on `/updates`.
- **Integration API:** `/api/v1/integration/{health,students,requests,summary}` — API-key auth (`INTEGRATION_API_KEYS`, Bearer or `x-api-key`), read-only, service-role-only RPCs (`0012_integration_api.sql`).

## Snapshot

| Area | State | Evidence |
| --- | --- | --- |
| Phase 0 blueprint (docs/, AGENTS.md) | Complete (Neon-era docs sync in progress) | 23 docs + AGENTS.md committed |
| App scaffold (Next.js 16, React 19, TS strict, Tailwind v4) | Complete | `NEXT_PUBLIC_DATA_BACKEND=neon npm run build` PASS |
| Domain layer + unit tests | Complete | `npx vitest run` **131/131 PASS** (10 files) |
| Demo seed + command layer + store + queries | Complete | `src/lib/data/*` |
| Neon Postgres backend + own auth | Live | `db/migrations/0001..0012` applied to Neon; own scrypt auth + `hostelos_session` cookie; pg Pool `src/lib/db/client.ts` |
| RLS + SECURITY DEFINER RPCs + SQL tests | Complete | `npm run test:sql` **24/24 PASS** (Docker Postgres 17; 0011+0012 applied to Neon) |
| Warden Easy Mode / Advanced Mode | Complete | 6 easy + 5 advanced routes + detail |
| Student mobile app | Complete | 8 routes + lifecycle |
| Owner console | Complete | 11 routes + 2 detail routes incl. `/owner/issues`, `/owner/updates` |
| Issue reporting (anon + signed in) | Complete (v1 live) | `/report` → `POST /api/issues` → `submit_issue_report`; `/owner/issues` triage |
| Suggestions & feedback | Complete (v2 live) | kind-aware form + `/feedback`; `issue_reports.kind`, categories per kind; owner kind filter |
| Website updates changelog | Complete (v2 live) | `site_updates` + `/owner/updates` + public `/updates`; audit `site_update.save|delete` |
| Profile photos (all roles) + monitor role + repeat-exit intelligence | Complete | `0009_profile_avatar.sql`, `0008_monitor_role.sql`, `0007_correction_keys.sql` |
| Integration API `/api/v1/integration/*` | Complete (v1; docs + key config pending deploy) | `src/lib/integration/*` + routes + `0012_integration_api.sql`; vitest 9/9; SQL 11 PASS; local Neon E2E health/students/requests/summary 200, no auth 401, bad limit 422 |
| Playwright E2E + axe + responsive (`tests/e2e`) | Pending | `scripts/smoke.mjs` covers pages + lifecycle + public v2 pages |
| CI workflow (`.github/workflows/ci.yml`) | Pending | — |
| Vercel production deployment | **Live (Neon backend)** | https://hostelos-kappa.vercel.app |

## Checks run (2026-12-29)

- `npm run lint` — PASS (0 errors, 0 warnings).
- `npx tsc --noEmit` — PASS.
- `npx vitest run` — PASS 131/131 (10 files; adds `src/lib/integration/__tests__/integration.test.ts` 9/9).
- `npm run test:sql` — PASS 24/24 (Docker `postgres:17-alpine`; adds `0012_integration_api.sql` + `11_integration_api.sql`).
- `NEXT_PUBLIC_DATA_BACKEND=neon npm run build` — PASS.
- `node scripts/smoke.mjs http://localhost:3100` — PASS 34/34 (local Neon-backed production build).
- Local Neon integration API verification: `/api/health` `integrationApi:true`; no auth 401; Bearer health 200; students 200 (`total:130`); requests `state=pending` 200; summary 200 (ACE Engineering College, 130 students, 4 hostels, 80 requests, 3 overdue); `limit=0` 422 VALIDATION.

## Risks / watch items

- Neon queries are remote (us-east-1) and add latency (~seconds per cold request); `net.setDefaultAutoSelectFamilyAttemptTimeout(3000)` in `src/lib/db/client.ts` mitigates connect stalls.
- Demo mode remains browser `localStorage` and labelled `DEMO DATA`; Neon mode requires `NEXT_PUBLIC_DATA_BACKEND=neon` + database env vars.
- Integration API keys are static env values; rate limit is per warm instance (in-memory), not a distributed quota.
- Telugu/Hindi translations are engineering drafts pending native review (KI-002).
- Real email/SMS/push credentials absent — documented seams/no-op adapters.
- Playwright E2E suite, axe checks, load test, and GitHub Actions CI are still pending.

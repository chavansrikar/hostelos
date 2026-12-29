# HOSTELOS — Project Status

> Status is updated at the end of every working session. Evidence lives in
> `FEATURE_REGISTRY.md` and `SESSION_HANDOFF.md`. Last update: 2026-12-29
> (complete Telugu/Hindi localization + Indic typography/overflow fixes:
> 1556 keys per language, domain localization API, localized errors, Card
> `min-w-0` overflow fix; NEXUS redesign + E2E/axe/CI/load test intact).

## Current phase

**Production-capable app live on Vercel with Neon Postgres backend.** Owner,
Warden Easy + Advanced, Student, and read-only Monitor experiences are complete.
Live issue reporting, suggestions & feedback, owner triage inbox, a public
website updates changelog, and the read-only integration API are implemented
end-to-end with RLS + SECURITY DEFINER RPCs. Automated verification now spans
unit tests (145), SQL/RLS tests (24/24), Playwright E2E + axe + responsive +
localization (25/25), a dependency-free load test, live smoke (34/34) and a
GitHub Actions workflow. The UI now follows the **HOSTELOS // NEXUS** design
direction (`docs/DESIGN_SYSTEM.md`, D-026): deep-space `.hos-cosmos` public/auth
pages, obsidian `.hos-rail` app navigation, glass top bars, gradient CTAs, a
dark `.hos-command` live-operations deck on the owner overview with compact
porcelain KPIs, tone-glowing Easy Mode and student cards, and full high-contrast
resets. Telugu/Hindi localization is complete across all 1556 keys (incl.
owner/report/domain/validation copy) with Indic typography and overflow fixes
(D-027; native review still tracked in KI-002). Remaining backlog: notification
channel adapters, native translation review, real institution
onboarding/seed replacement.

## Live deployment

- **Production URL:** https://hostelos-kappa.vercel.app
- **Latest deploy:** commit `2138897` (2026-12-29) — complete Telugu/Hindi localization + Indic typography/overflow fixes; Vercel deployment `hostelos-ew6p57e46-...` (`dpl_GisVKsjfHoPuFAyY6ERdUf4RYW8u`) ready and aliased to https://hostelos-kappa.vercel.app.
- **Previous deploy:** commit `741df79` (2026-12-29) — HOSTELOS // NEXUS visual redesign; deployment `hostelos-nvefa0da3-...` (`dpl_2fajg8EnEBPBnD6CgYmBsRZqtztf`).
- **Project:** `chavansrikars-projects/hostelos` (`prj_CrZmwf1Cr82ra4YA2XvEOjruilIo`), connected to GitHub `chavansrikar/hostelos`.
- **Backend on live:** `neon` (Neon Postgres via `NEXT_PUBLIC_DATA_BACKEND=neon`; Vercel env for production/preview/development). Demo mode remains the default when the variable is unset and is always labelled `DEMO DATA`.
- **Health:** `GET /api/health` → `200` `{"status":"ok","service":"hostelos","version":"0.2.0","backend":"neon","backendReady":true,"database":"configured","demoData":true,"integrationApi":true,...}`.
- **Public live pages:** `/report` (unified issue/suggestion/feedback form), `/feedback` (suggestions & feedback), `/updates` (Website updates / What's new), plus role consoles.
- **Owner inbox:** `/owner/issues` (status + kind filters, triage note, audit); **owner updates manager:** `/owner/updates` (draft/published, kind, linked report, delete) — published entries appear on `/updates`.
- **Integration API:** `/api/v1/integration/{health,students,requests,summary}` — API-key auth (`INTEGRATION_API_KEYS`, Bearer or `x-api-key`), read-only, service-role-only RPCs (`0012_integration_api.sql`); live and verified 2026-12-29.

## Snapshot

| Area | State | Evidence |
| --- | --- | --- |
| Phase 0 blueprint (docs/, AGENTS.md) | Complete (Neon-era docs sync ongoing) | 23 docs + AGENTS.md committed |
| App scaffold (Next.js 16, React 19, TS strict, Tailwind v4) | Complete | Neon-mode `npm run build` PASS without DB env (CI-equivalent) |
| Domain layer + unit tests | Complete | `npx vitest run` **145/145 PASS** (11 files) |
| Demo seed + command layer + store + queries | Complete | `src/lib/data/*` |
| Neon Postgres backend + own auth | Live | `db/migrations/0001..0012` applied to Neon; own scrypt auth + `hostelos_session` cookie; pg Pool `src/lib/db/client.ts` |
| RLS + SECURITY DEFINER RPCs + SQL tests | Complete | `npm run test:sql` **24/24 PASS** (Docker Postgres 17; also CI Postgres 17 config) |
| Warden Easy Mode / Advanced Mode | Complete | 6 easy + 5 advanced routes + detail |
| Student mobile app | Complete | 8 routes + lifecycle |
| Owner console | Complete | 11 routes + 2 detail routes incl. `/owner/issues`, `/owner/updates` |
| Issue reporting (anon + signed in) | Complete (live) | `/report` → `POST /api/issues` → `submit_issue_report`; `/owner/issues` triage |
| Suggestions & feedback | Complete (live) | kind-aware form + `/feedback`; `issue_reports.kind`, categories per kind; owner kind filter |
| Website updates changelog | Complete (live) | `site_updates` + `/owner/updates` + public `/updates`; audit `site_update.save|delete` |
| Profile photos (all roles) + monitor role + repeat-exit intelligence | Complete | `0009_profile_avatar.sql`, `0008_monitor_role.sql`, `0007_correction_keys.sql` |
| Integration API `/api/v1/integration/*` | **Live** | `src/lib/integration/*` + routes + `0012_integration_api.sql`; vitest 9/9; SQL 11 PASS; live 2026-12-29: health 200, students 200 (`total:130`), requests 200, summary 200 (130 students / 4 hostels / 80 requests / 3 overdue), no auth 401, `limit=0` 422, wrong key 401 |
| HOSTELOS // NEXUS redesign | Complete (tested) | `src/app/globals.css` tokens/scopes/helpers; `Space_Grotesk` + `JetBrains_Mono` in `src/app/layout.tsx`; landing/login/report/feedback/updates, shell rail, owner command deck, warden/student/UI primitives refreshed; docs/DESIGN_SYSTEM.md + D-026; 19 after screenshots + 5 HC screenshots (`/tmp/opencode/shots-after`, `/tmp/opencode/shots-hc`); overflow 0 at desktop/mobile/tablet; HC 0 overflow on 5 pages; localization pass added 49/49 visual audit overflow 0 (`/tmp/opencode/lang-audit.mjs`, `/tmp/opencode/shots/`) |
| Telugu/Hindi localization + Indic typography | **DEPLOYED** | `en`/`te`/`hi` 1556 keys each; domain localization API + localized validation/login errors (`src/i18n/index.ts`, `src/lib/domain/*`); Noto stacks, te 1.75/hi 1.7 line-height, letter-spacing normal, Card `min-w-0` (`src/app/globals.css`, `src/components/ui/card.tsx`); coverage/placeholder + domain localization tests + `tests/e2e/localization.spec.ts`; 49/49 visual audit overflow 0 (`/tmp/opencode/lang-audit.mjs`, `/tmp/opencode/shots/`); live 2026-12-29 commit `2138897`: smoke **34/34**, 20/20 live Indic checks overflow 0 + 0 errors (`/tmp/opencode/lang-audit-live.mjs`, `/tmp/opencode/shots-live-i18n/`); docs/ACCESSIBILITY_GUIDELINES.md §3 + D-027 |
| Playwright E2E + axe + responsive + localization (`tests/e2e`) | Complete | `npx playwright test` **25/25 PASS** (axe 6/6, responsive 5/5, localization 4/4, public feedback 3/3, owner updates 2/2, owner issues 1/1, authz 4/4); demo-mode server `127.0.0.1:3101`; re-run green after localization changes |
| Load test (`scripts/load-test.mjs`) | Complete | `npm run test:load` local PASS: `GET /api/health` (Neon server), concurrency 5, 2s, 33 requests, 0 errors, p50 296ms, p95 498ms |
| CI workflow (`.github/workflows/ci.yml`) | **Complete (green on GitHub)** | GitHub Actions run [52477054873](https://github.com/chavansrikar/hostelos/actions/runs/52477054873) on commit `2eb2aa8`: `quality` PASS (1m06s), `sql` PASS (27s), `e2e` PASS (3m43s) |
| Vercel production deployment | **Live (Neon backend)** | https://hostelos-kappa.vercel.app |

## Checks run (2026-12-29, final session gates)

- `npm run lint` — PASS (0 errors, 0 warnings).
- `npx tsc --noEmit` — PASS.
- `npx vitest run` — PASS 145/145 (11 files).
- `npm run test:sql` — PASS 24/24 (Docker `postgres:17-alpine`; migrations `0001..0012` + tests `00..11`).
- `NEXT_PUBLIC_DATA_BACKEND=neon npm run build` with no DB/env vars — PASS (CI-equivalent).
- `npx playwright test` — PASS 25/25 (demo mode, 1.6 min; re-run green after localization changes, incl. localization spec 4/4).
- NEXUS visual QA — 19 screenshots captured (`/tmp/opencode/shots-after/`); landing overflow 0 at 1440/820/390; high-contrast check (`/tmp/opencode/high-contrast-check.mjs`) `data-high-contrast="true"`, 0 horizontal overflow and 0 page errors on `/owner/issues`, `/owner`, `/updates`, `/report`, `/` with screenshots in `/tmp/opencode/shots-hc/`.
- `LOAD_DURATION_SECONDS=2 LOAD_CONCURRENCY=5 node scripts/load-test.mjs http://localhost:3100` — PASS (warm run: 33 requests, 0 errors, p50 295.8ms, p95 498.4ms; cold run p95 2251.7ms, 12 requests due to remote Neon `select 1` in `/api/health`).
- Live integration API verification: `/api/health` `integrationApi:true`; no auth 401 `NOT_AUTHENTICATED`; Bearer health 200 `keyLabel:"ace"`; `x-api-key` students 200 `total:130`; requests `state=pending` 200 `total:6`; summary 200 (ACE, 130 students, 4 hostels, 80 requests, 3 overdue); `limit=0` 422 `VALIDATION`; wrong key 401.
- GitHub Actions CI run `52477054873` (commit `2eb2aa8`) — **ALL GREEN**: quality 1m06s, SQL Postgres 17 27s, Playwright E2E + axe 3m43s.
- Deployed commit `2eb2aa8` to Vercel production (deployment `hostelos-51y3eycha-...` ready).
- Post-deploy live verification (localization, commit `2138897`, 2026-12-29): `/api/health` 200 `backend:"neon" backendReady:true integrationApi:true`; live JS bundle includes new te/hi strings; `node scripts/smoke.mjs https://hostelos-kappa.vercel.app` **34/34 PASS** (`/tmp/opencode/smoke-i18n.log`); live Indic audit `/tmp/opencode/lang-audit-live.mjs` **20/20 checks, 0 overflow, 0 page/console errors** — landing te/hi, login hi, owner te (overview/analytics/reports/audit at 1280 + overview/analytics 390), owner hi, warden te + warden2 hi; screenshots `/tmp/opencode/shots-live-i18n/`.
- Post-deploy live verification (NEXUS, commit `741df79`, 2026-12-29): `/api/health` 200 `backend:"neon" backendReady:true integrationApi:true`; `node scripts/smoke.mjs https://hostelos-kappa.vercel.app` **34/34 PASS** (`/tmp/opencode/smoke-nexus.log`); live UI check **13/13 pages overflow 0** with 0 page/console errors — public `/`, `/login`, `/report`, `/feedback`, `/updates` at 360px; owner `/owner` at 1440/390 (`commandDeck=1`, `compactKpis=11`), `/owner/issues`, `/owner/updates` at 390px; warden `/warden` at 820/360; student `/student` at 360 — screenshots `/tmp/opencode/shots-live/`; integration API no auth 401, Bearer health 200 `keyLabel:"ace"`, summary 200 (130 students, 4 hostels, 82 requests, 8 overdue).
- Earlier post-deploy live verification (commit `2eb2aa8`): `/api/health` 200; smoke **34/34**; live UI overflow **8/8**; integration API health/summary 200, no auth 401, `limit=0` 422.
- GitHub Actions run [52495688026](https://github.com/chavansrikar/hostelos/actions/runs/52495688026) on `741df79` — **all green** (quality, SQL, Playwright E2E + axe).

## Risks / watch items

- Neon queries are remote (us-east-1) and add latency (~250–300ms warm for `/api/health`; seconds on cold requests); `net.setDefaultAutoSelectFamilyAttemptTimeout(3000)` in `src/lib/db/client.ts` mitigates connect stalls.
- Demo mode remains browser `localStorage` and labelled `DEMO DATA`; Neon mode requires `NEXT_PUBLIC_DATA_BACKEND=neon` + database env vars.
- Integration API keys are static env values; rate limit is per warm instance (in-memory), not a distributed quota.
- Live database currently contains the fictional ACE Engineering College showcase seed (130 students/4 hostels) and demo accounts; replace before real institutional use.
- Telugu/Hindi translations cover all 1556 keys but remain engineering drafts pending native review (KI-002).
- Real email/SMS/push credentials absent — documented seams/no-op adapters.

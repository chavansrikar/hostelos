# HOSTELOS — Project Status

> Status is updated at the end of every working session. Evidence lives in
> `FEATURE_REGISTRY.md` and `SESSION_HANDOFF.md`. Last update: 2026-12-30
> (ACE campus portal: correction field, ACE campus theme, productive-time
> patterns + watchtower, assistant monitor semi-admin + staff/warden generation,
> unified Canteen/Print/Management modules; 1846 keys per language).

## Current phase

**Production-capable app live on Vercel with Neon Postgres backend.** Owner,
Warden Easy + Advanced, Student, and Assistant Monitor (semi-admin) experiences
are complete. Live issue reporting (with optional clear-correction field),
suggestions & feedback, owner triage inbox, a public website updates changelog,
and the read-only integration API are implemented end-to-end with RLS +
SECURITY DEFINER RPCs. The ACE Engineering College portal theme (ACE blue,
orange, cream/white surfaces, charcoal bars; day default + persisted night mode)
is the default visual system. Owner/monitor dashboards now include aggregate-only
productive-time patterns and a per-hostel factual watchtower digest. The
owner can create assistant monitors who can create hostels, assign or generate
wardens and staff, and run the new unified Canteen and Print/Xerox modules
(`/modules`, `/modules/canteen`, `/modules/print`, `/modules/management`).
Automated verification spans unit tests (185), SQL/RLS tests (30/30), Playwright
E2E + axe + responsive + localization + modules (38/38), a dependency-free load
test, live smoke and a GitHub Actions workflow. Remaining backlog: notification
channel adapters, native translation review, real institution onboarding/seed
replacement.

## Live deployment

- **Production URL:** https://hostelos-os.vercel.app (canonical; `NEXT_PUBLIC_SITE_URL` set, legacy `https://hostelos-kappa.vercel.app` 308-redirects here; bare `hostelos.vercel.app` is owned by an unrelated HostelOS project — Vercel `409 owned-on-other-team`).
- **Latest deploy:** commit `f963af5` (2026-12-30) — ACE campus portal release (correction field, ACE campus theme, productive-time patterns + watchtower, assistant monitor semi-admin + wardens/staff, unified Canteen/Print/Management modules); Vercel deployment `dpl_CAUMUhw5yjWXBhzKrn6d3vYXV5CQ` (`hostelos-bpg4h9so6-chavansrikars-projects.vercel.app`), aliased to https://hostelos-os.vercel.app. Live smoke **39/39 PASS**; `/api/health` 200 `backend:"neon" backendReady:true integrationApi:true`.
- **Previous deploy:** commit `2138897` (2026-12-29) — complete Telugu/Hindi localization + Indic typography/overflow fixes; deployment `hostelos-ew6p57e46-...` (`dpl_GisVKsjfHoPuFAyY6ERdUf4RYW8u`). Earlier: `741df79` (NEXUS redesign, `dpl_2fajg8EnEBPBnD6CgYmBsRZqtztf`).
- **Project:** `chavansrikars-projects/hostelos` (`prj_CrZmwf1Cr82ra4YA2XvEOjruilIo`), connected to GitHub `chavansrikar/hostelos`.
- **Backend on live:** `neon` (Neon Postgres via `NEXT_PUBLIC_DATA_BACKEND=neon`; Vercel env for production/preview/development). Demo mode remains the default when the variable is unset and is always labelled `DEMO DATA`.
- **Health:** `GET /api/health` → `200` `{"status":"ok","service":"hostelos","version":"0.2.0","backend":"neon","backendReady":true,"database":"configured","demoData":true,"integrationApi":true,...}`.
- **Public live pages:** `/report` (unified issue/suggestion/feedback form incl. optional correction), `/feedback`, `/updates`, plus role consoles.
- **Owner inbox:** `/owner/issues` (status + kind filters, triage note, correction shown, audit); **owner updates manager:** `/owner/updates`; **unified modules:** `/modules` hub + `/modules/canteen`, `/modules/print`, `/modules/management` (owner/monitor).
- **Integration API:** `/api/v1/integration/{health,students,requests,summary}` — API-key auth (`INTEGRATION_API_KEYS`, Bearer or `x-api-key`), read-only, service-role-only RPCs (`0012_integration_api.sql`); live and verified 2026-12-29.

## Snapshot

| Area | State | Evidence |
| --- | --- | --- |
| Phase 0 blueprint (docs/, AGENTS.md) | Complete (Neon-era docs sync ongoing) | 23 docs + AGENTS.md committed |
| App scaffold (Next.js 16, React 19, TS strict, Tailwind v4) | Complete | Neon-mode `npm run build` PASS with DB env blanked |
| Domain layer + unit tests | Complete | `npx vitest run` **185/185 PASS** (14 files) |
| Demo seed + command layer + store + queries | Complete | `src/lib/data/*`; `DEMO_DB_VERSION = 3` (staff, canteen menu/orders, print jobs) |
| Neon Postgres backend + own auth | Live | `db/migrations/0001..0015` applied to Neon (0013–0015 applied 2026-12-30); own scrypt auth + `hostelos_session` cookie; pg Pool `src/lib/db/client.ts` |
| RLS + SECURITY DEFINER RPCs + SQL tests | Complete | `npm run test:sql` **30/30 PASS** (Docker Postgres 17; migrations 0001–0015, tests 00–14) |
| Warden Easy Mode / Advanced Mode | Complete | 6 easy + 5 advanced routes + detail; module shortcuts (`warden-modules`) |
| Student mobile app | Complete | 8 routes + lifecycle; module shortcuts (`home-modules`) |
| Owner console | Complete | 11 routes + 2 detail routes incl. `/owner/issues`, `/owner/updates`, watchtower + patterns on `/owner` |
| Assistant Monitor (semi-admin) | **Live** | `/monitor` with watchtower/patterns + `/modules/*` manager access; owner-only monitor management on `/modules/management`; no `/owner`, `/warden`, `/student` links; migration `0014` applied |
| Issue reporting (anon + signed in) + optional correction | **Live** | `issue_reports.correction` (`0013`), `POST /api/issues`, `/owner/issues`; SQL 12 PASS; vitest + Playwright |
| Suggestions & feedback | Complete (live) | kind-aware form + `/feedback`; `issue_reports.kind`, categories per kind; owner kind filter |
| Website updates changelog | Complete (live) | `site_updates` + `/owner/updates` + public `/updates`; audit `site_update.save|delete` |
| ACE campus theme + real campus details | **Live** | `src/app/globals.css` tokens, `theme.tsx`, `ace-campus.tsx`, inline bootstrap in `layout.tsx`; day default + persisted night (`hostelos.theme.v1`); `tests/e2e/theme.spec.ts` PASS; axe + 360px overflow PASS |
| Productive-time patterns + watchtower | **Live** | `src/lib/domain/patterns.ts`, `src/components/shared/operations-intel.tsx`; aggregate-only, no names/rankings; integrated on `/owner`, `/monitor`, `/modules/management`; vitest `patterns.test.ts` + Playwright `modules.spec.ts` PASS |
| Unified modules: Canteen, Print/Xerox, Management | **Live** | `src/app/modules/*`; migrations `0015`; `manager_*`/`canteen_*`/`print_*` RPCs; RLS; Playwright `modules.spec.ts` 9/9 PASS; SQL 14 PASS; vitest PASS |
| Profile photos (all roles) + monitor role + repeat-exit intelligence | Complete | `0009_profile_avatar.sql`, `0008_monitor_role.sql`, `0007_correction_keys.sql` |
| Integration API `/api/v1/integration/*` | **Live** | `src/lib/integration/*` + routes + `0012_integration_api.sql`; vitest 9/9; SQL 11 PASS; live 2026-12-29: health 200, students 200 (`total:130`), requests 200, summary 200, no auth 401, `limit=0` 422, wrong key 401 |
| HOSTELOS // NEXUS structure + ACE theme | Complete (tested) | NEXUS rail/topbar/command deck/typography structure retained; ACE palette + real campus details default; `docs/DESIGN_SYSTEM.md`; D-026/D-029 |
| Telugu/Hindi localization + Indic typography | **Live**; 1846 keys each | `en`/`te`/`hi` **1846 keys** each; coverage/placeholder guards; new modules/management/canteen/print/watchtower/patterns copy in te/hi; Playwright te/hi module pages + 360px PASS |
| Playwright E2E + axe + responsive + localization + modules | Complete | `npx playwright test` **38/38 PASS** (incl. `modules.spec.ts` 9/9, `theme.spec.ts`, axe, responsive, localization 4/4, public feedback 3/3, owner updates 2/2, owner issues 1/1, authz 4/4); demo-mode server `127.0.0.1:3101` |
| Load test (`scripts/load-test.mjs`) | Complete | `npm run test:load` local PASS: `GET /api/health` (Neon server), concurrency 5, 2s, 33 requests, 0 errors, p50 296ms, p95 498ms |
| CI workflow (`.github/workflows/ci.yml`) | **Complete (green on GitHub)** | Last recorded run [52477054873](https://github.com/chavansrikar/hostelos/actions/runs/52477054873) on commit `2eb2aa8`: quality PASS, sql PASS, e2e PASS; ACE release `f963af5` pushed 2026-12-30 (CI run queued) |
| Vercel production deployment | **Live (Neon backend)** | https://hostelos-os.vercel.app — commit `f963af5` (2026-12-30), `dpl_CAUMUhw5yjWXBhzKrn6d3vYXV5CQ`; live smoke **39/39 PASS** |

## Checks run (2026-12-30, ACE campus portal session)

- `npm run lint` — PASS (0 errors, 0 warnings).
- `npx tsc --noEmit` — PASS.
- `npx vitest run` — PASS **185/185** (14 files; includes `patterns.test.ts`, `modules.test.ts`, `modules-commands.test.ts`, i18n 1846-key coverage/placeholder guards).
- `npm run test:sql` — PASS **30/30** (Docker `postgres:17-alpine`; migrations `0001..0015`, tests `00..14`, incl. `12_correction_field.sql`, `13_assistant_monitor.sql`, `14_modules.sql`).
- `NEXT_PUBLIC_DATA_BACKEND=neon npm run build` with DB env vars blanked — PASS.
- `npx playwright test` — PASS **38/38** (demo mode, ~1.8 min; incl. `tests/e2e/modules.spec.ts` 9/9, `tests/e2e/theme.spec.ts`).
- Live Neon migrations applied via `scripts/db-migrate.sh`: `0013_correction_field.sql`, `0014_assistant_monitor.sql`, `0015_modules.sql`; verified `schema_migrations` rows, 12 default `canteen_menu_items`, and all `manager_*`/`canteen_*`/`print_*`/`admin_create_monitor`/`admin_set_monitor_status` functions.
- 360px overflow audit during development: fixed `ModulesMemberShell` header by hiding logo + sync indicator below `sm` and right-aligning the cluster (`ms-auto`), 315px cluster fits 360px.
- Axe WCAG 2.1 A/AA serious/critical gate: zero on `/modules`, `/modules/canteen`, `/modules/print`, `/modules/management` (owner + monitor).
- Post-deploy live verification (2026-12-30, commit `f963af5`, deployment `dpl_CAUMUhw5yjWXBhzKrn6d3vYXV5CQ`):
  - `GET https://hostelos-os.vercel.app/api/health` → 200 `status:"ok"`, `version:"0.2.0"`, `backend:"neon"`, `backendReady:true`, `integrationApi:true`.
  - `SMOKE_BASE_URL=https://hostelos-os.vercel.app NODE_OPTIONS=--dns-result-order=ipv4first node scripts/smoke.mjs` → **39/39 checks passed** (health, landing demo pill, public report/feedback/updates, all owner pages incl. `/modules*` + watchtower/patterns, monitor watchtower/patterns/module manager panels, student request lifecycle, warden easy/advanced + return verification, student history, sign out, no console/page errors).

## Risks / watch items

- Neon queries are remote (us-east-1) and add latency (~250–300ms warm for `/api/health`; seconds on cold requests); `net.setDefaultAutoSelectFamilyAttemptTimeout(3000)` in `src/lib/db/client.ts` mitigates connect stalls.
- Demo mode remains browser `localStorage` and labelled `DEMO DATA`; Neon mode requires `NEXT_PUBLIC_DATA_BACKEND=neon` + database env vars.
- Integration API keys are static env values; rate limit is per warm instance (in-memory), not a distributed quota.
- Live database contains the fictional ACE Engineering College showcase seed (130 students/4 hostels) and demo accounts, plus the 12 default canteen menu items inserted by migration 0015; real onboarding tooling/privacy approval pending before real student data.
- Telugu/Hindi translations cover all 1846 keys but remain engineering drafts pending native review (KI-002).
- Real email/SMS/push credentials absent — documented seams/no-op adapters.
- Live Neon has no seeded staff/canteen-orders/print-jobs rows beyond the default menu; managers can add them live. The `SNAPSHOT_SQL` depends on tables from migrations 0014/0015, which are already applied to live Neon.

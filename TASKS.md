# HOSTELOS — Build Tasks (working ledger)

> Working ledger for the current build session (short-lived; durable state lives in `docs/`).
> Note: `/shared/LEDGER.md` does not exist in this environment; this file is the project-level ledger.

## Doing
- Commit/deploy Integration API; set Vercel `INTEGRATION_API_KEYS`; verify live.

## Next
- [ ] Playwright E2E (`tests/e2e`) + axe + responsive matrix + `playwright.config.ts`.
- [ ] Load test script + `.github/workflows/ci.yml` quality/e2e/sql jobs.
- [ ] Native review of te/hi translations (KI-002); real notification channel adapters (email/SMS/push seams documented).
- [ ] Supabase adapter F-056 — superseded by Neon (own auth + Neon Postgres); no Supabase project was ever provisioned. Remove/retire stale Supabase docs.

## Done — Integration API `/api/v1/integration/*` (2026-12-29)
- [x] Migration `db/migrations/0012_integration_api.sql`: service_role-only SECURITY DEFINER RPCs `integration_students`, `integration_requests`, `integration_summary` (whitelisted fields, validation, pagination 1..500); applied to Neon (`pg_proc` confirmed).
- [x] SQL test `db/tests/11_integration_api.sql` + `scripts/test-sql.sh` (0012 + test 11) → `npm run test:sql` **24/24 PASS**.
- [x] `src/lib/db/client.ts` `withServiceRoleContext`; `src/lib/integration/{keys,rate-limit,validation,http}.ts`; routes `src/app/api/v1/integration/{health,students,requests,summary}/route.ts`; `/api/health` uses `hasIntegrationKeys()`.
- [x] Unit tests `src/lib/integration/__tests__/integration.test.ts` 9/9; full `npx vitest run` **131/131 PASS** (10 files); `npx tsc --noEmit` clean; `npm run lint` clean.
- [x] Local Neon-backed prod server (`PORT=3100`, test key): health `integrationApi:true`; no auth 401; Bearer health 200; students 200 (`total:130`, first `23CIVIL153`); requests `state=pending` 200; summary 200 (ACE Engineering College, 130 students, 4 hostels, 80 requests, 3 overdue); `limit=0` 422 VALIDATION.
- [x] Docs synced: API_DOCUMENTATION §9, DATABASE_SCHEMA §8, AUTHORIZATION_MATRIX §8, DECISIONS D-024, FEATURE_REGISTRY F-065, DEPLOYMENT_GUIDE, README, `.env.example`, PROJECT_STATUS, SESSION_HANDOFF, RELEASE_NOTES, KNOWN_ISSUES.

## Done — v2 production deploy + live verification (2026-12-29)
- [x] Deployed v2 snapshot to Vercel production → https://hostelos-kappa.vercel.app (commit on `feature/production-intelligence`).
- [x] Live `/api/health` → `backend:"neon"`, `backendReady:true`, version 0.2.0; live `/report` `/feedback` `/updates` `/owner/issues` `/owner/updates` all 200.
- [x] Live v2 API E2E on Neon: anon suggestion 201 (`HOS-DA5C8E7C`), anon feedback 201 (`HOS-76ADBC31`), owner `GET /api/issues?kind=feedback` 200 only feedback, owner draft update 201 with linked report + `publishedAt:null`, public `/api/updates` count 0 (draft hidden), owner publish 200 with `publishedAt`, public list includes published update, owner DELETE 200; temp issue + update rows cleaned from Neon.
- [x] Live smoke `node scripts/smoke.mjs https://hostelos-kappa.vercel.app` → **34/34 PASS** (backend ready, all public v2 pages, owner pages incl. `/owner/issues` + `/owner/updates`, monitor, full request lifecycle, no page/console errors).
- [x] Final local gates: `npm run lint` clean, `npx tsc --noEmit` clean, `npx vitest run` 122/122 PASS; `npm run test:sql` 22/22 PASS.

## Done — Neon live backend + issue triage + v1 production deploy (2026-12-28/29)
- [x] Neon Postgres wired as live backend: pg Pool (`src/lib/db/client.ts`), own scrypt auth + `hostelos_session` cookie, `/api/auth/login|logout`, `/api/state`, `/api/command`; RLS + SECURITY DEFINER RPCs (`db/migrations/0001..0010`).
- [x] Live issue reporting: anyone (anon or signed in) submits via `/report` → `POST /api/issues` → `submit_issue_report`; owner inbox `/owner/issues` → `GET/PATCH /api/issues` triage with status + note + audit (`issue_report.update`); GitHub Issues link.
- [x] Profile photo upload (all roles, `0009_profile_avatar.sql`), monitor role read-only (`0008_monitor_role.sql`), repeat-exit + home-visit intelligence.
- [x] v1 live deploy to https://hostelos-kappa.vercel.app with `NEXT_PUBLIC_DATA_BACKEND=neon`; live E2E verified login, anon issue submit, owner list, triage 200.
- [x] Base commit `cae149d` on `feature/production-intelligence`.

## Done — v2 feedback/suggestions + website updates (2026-12-29)
- [x] Migration `0011_feedback_updates.sql`: `issue_reports.kind` (`issue|suggestion|feedback`) + expanded categories with kind validation; 8-arg `submit_issue_report`; 2-arg `owner_list_issue_reports(p_status,p_kind)`; `site_updates` table + `list_published_site_updates`, `owner_list_site_updates`, `owner_save_site_update`, `owner_delete_site_update` (audited `site_update.save|delete`).
- [x] Applied 0011 to Neon (`schema_migrations` row present; new RPC signatures confirmed via `pg_proc`).
- [x] SQL test `db/tests/10_feedback_updates.sql` + `09_issue_reports.sql` signature sync + `scripts/test-sql.sh` → `npm run test:sql` **22/22 PASS**.
- [x] Shared types/validation/demo store/API: `src/lib/issues/{types,validation,demo-store}.ts`, `/api/issues` (kind-aware, 2-arg list), `/api/updates` (public GET, owner `scope=owner` GET, POST, DELETE); vitest `src/lib/issues/__tests__/issues.test.ts` 11/11; full `npx vitest run` **122/122 PASS**.
- [x] UI: unified `/report` form with kind selector (`kind-issue/suggestion/feedback`) and kind-specific categories; new public `/feedback` page; new public `/updates` "Website updates / What's new" page (`updates-list.tsx`); owner `/owner/updates` manager (draft/publish, kind, linked report, edit/delete) + nav entry (Megaphone); owner `/owner/issues` kind filter + kind badges + link to updates.
- [x] Entry points: landing footer (`/feedback`, `/updates`), login links, user menu links; i18n en/te/hi keys for all feedback/update UI + `nav.updates`.
- [x] Error boundaries `src/app/error.tsx` + `src/app/global-error.tsx` with prefilled report link.
- [x] `npx tsc --noEmit` clean, `npm run lint` clean, `NEXT_PUBLIC_DATA_BACKEND=neon npm run build` PASS.
- [x] Local prod server (`NEXT_PUBLIC_DATA_BACKEND=neon PORT=3100`) API verification: anon suggestion 201, mismatched category 422 VALIDATION, signed-in feedback 201 with reporter profile, owner kind-filtered list 200, anon update save 401, owner draft/publish 201/200 with `publishedAt` + linked `issueReference`, public list hides drafts/shows published, student owner-scope 403, owner delete 200; temp rows cleaned from Neon.
- [x] Local smoke `node scripts/smoke.mjs http://localhost:3100` → **34/34 PASS** (includes `/report`, `/feedback`, `/updates`, `/owner/issues`, `/owner/updates`).
- [x] Docs synced (PROJECT_STATUS, SESSION_HANDOFF, RELEASE_NOTES, KNOWN_ISSUES, DECISIONS D-022/D-023, FEATURE_REGISTRY, API_DOCUMENTATION, README).

## Done — earlier phases (history)
- [x] Phase 0 docs (23 docs + AGENTS.md) — committed on `develop`/`main`
- [x] Domain phase 2/3: geofence, emergency lifecycle, expanded reasons, settings, responsibilities, date ranges, owner intelligence, range analytics, 9 report kinds, PDF; commits `fc28263`, `37b9fc8`, `671ae93`.
- [x] SQL backend phase 2/3: migrations 0001–0011, SQL tests 01–10; verified via Docker Postgres 17.
- [x] Full UI (Owner console, Warden Easy + Advanced, Student app), providers/hooks/UI primitives, i18n en/te/hi.
- [x] Vercel production deployment live — project `chavansrikars-projects/hostelos`, URL https://hostelos-kappa.vercel.app.

## Blockers
- Real email/SMS/push credentials absent → documented seams / no-op adapters.
- `NEON_AUTH_*` env values are placeholders ("provisioning") and unused (own auth).
- Integration API not yet deployed to Vercel production (code+docs done, key wiring pending).
- Playwright E2E/axe suite, load test, CI workflow still pending.

## Files changed (v2)
- `db/migrations/0011_feedback_updates.sql`, `db/tests/{09_issue_reports,10_feedback_updates}.sql`, `scripts/test-sql.sh`, `scripts/smoke.mjs`
- `src/lib/issues/{types,validation,demo-store}.ts`, `src/lib/issues/__tests__/issues.test.ts`, `src/app/api/issues/route.ts`, `src/app/api/updates/route.ts`
- `src/components/shared/{report-form,updates-list,user-menu,shell}.tsx`, `src/app/{feedback,updates,owner/updates,owner/issues,login,page}.tsx` (+ new pages), `src/app/{error,global-error}.tsx`, `src/i18n/{en,te,hi}.ts`
- Docs + `TASKS.md`

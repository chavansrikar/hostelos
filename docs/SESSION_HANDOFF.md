# Development Session Handoff

> Last updated: 2026-12-28 (end of Phase 1 build + first live Vercel deploy).

## Project State
HOSTELOS web app is built, lint/typecheck/unit/build/SQL gates pass, and it is
**live on Vercel in demo backend mode** at https://hostelos-kappa.vercel.app.
All three role experiences (Owner, Warden Easy + Advanced, Student) work and
are verified by a 30-step live smoke script including the full request
lifecycle. The SQL backend (schema, RLS, RPCs, append-only triggers) is tested
locally on Postgres 17 Docker. **The Supabase client adapter (F-056) is not
written yet**, so production multi-user persistence is the next task.

## Current Branch
`feature/app-foundation` (merged to `develop`, then `main` after verification).

## Last Commit
See `git log -1` — `feat(app): build HOSTELOS web app …` plus docs/deploy sync commit.

## Live Deployment
- URL: https://hostelos-kappa.vercel.app
- Vercel project: `chavansrikars-projects/hostelos` (`prj_CrZmwf1Cr82ra4YA2XvEOjruilIo`, `team_hUs9RAFo9j62iARCEDZUAr5V`), GitHub-connected to `chavansrikar/hostelos`.
- Backend: `demo` (default, no env vars required). `/api/health` = 200 ok.
- Verification: `node scripts/smoke.mjs https://hostelos-kappa.vercel.app` → 30/30 PASS.

## Completed
- Domain layer (`src/lib/domain/*`), demo seed, command reducer, store, queries; vitest 78/78.
- i18n typed dictionaries en/te/hi (786 keys, critical-key parity test), deterministic voice intent parser + speech helpers.
- UI primitives (`src/components/ui/*`), shared components (`src/components/shared/*`), Providers (prefs, toasts, live regions, overdue sweep), landing + login, role guards.
- Warden Easy Mode: `/warden`, `/warden/going-out`, `/coming-back`, `/outside`, `/assistant`, `/settings`; Advanced Mode: `/overview`, `/requests`, `/students`, `/students/[id]`, `/reports`, `/notifications`.
- Student app: `/student`, `/new` (draft/edit/resubmit/voice/photo/emergency), `/requests/[id]`, `/history`, `/notifications`, `/profile`, `/help`.
- Owner console: `/owner`, `/hostels` (+`[id]`), `/students` (+`[id]`), `/wardens`, `/movement`, `/analytics` (Recharts + table alternatives), `/reports` (CSV + print), `/corrections`, `/audit`, `/settings`.
- Supabase SQL backend: `supabase/migrations/000{1,2,3}_*.sql`, `supabase/tests/*.sql`, `scripts/test-sql.sh` — `npm run test:sql` 10/10 PASS.
- Live smoke script `scripts/smoke.mjs` (role pages + full lifecycle) — 30/30 PASS local build and live URL.
- Vercel production deployment live (demo backend); docs synced (PROJECT_STATUS, FEATURE_REGISTRY, SESSION_HANDOFF, RELEASE_NOTES, KNOWN_ISSUES, README, DECISIONS D-021).

## In Progress
Nothing partially implemented — tree is clean and buildable.

## Pending (in order)
1. **F-056 Supabase adapter** (`src/lib/supabase/client.ts`, auth, query loaders, RPC command dispatch) and boot it from `Providers`/`store` when `NEXT_PUBLIC_DATA_BACKEND=supabase`; remove demo-only assumptions in Supabase mode; verify against a hosted Supabase project (needs credentials — BLOCKED for live testing, code can be written now).
2. Playwright E2E suite in `tests/e2e` (golden lifecycle, clarify/reject/cancel, authz/RLS UI guards, voice fallback, preferences, owner admin CRUD, reports CSV, corrections, responsive matrix 320–1440, axe). Add `playwright.config.ts` (webServer on :3100; chromium executable fallback or `npx playwright install chromium`).
3. `.github/workflows/ci.yml` with `quality` (npm ci, lint, typecheck, test, build), `e2e`, `sql` (postgres:17-alpine service) jobs; branch protection.
4. Production Supabase project bootstrap (migrations, real institution/hostels/wardens/students), set Vercel env `NEXT_PUBLIC_DATA_BACKEND=supabase` + URL/anon key, redeploy, verify health + smoke.
5. Native review of te/hi translations (KI-002); real-device camera/voice checks (KI-003/KI-007).

## Files Modified (latest commit)
- `src/**`, `public/**`, `supabase/**`, `scripts/**`, config files, `.gitignore` (`.env*`), `TASKS.md`, `docs/{PROJECT_STATUS,FEATURE_REGISTRY,SESSION_HANDOFF,RELEASE_NOTES,KNOWN_ISSUES,DECISIONS,DEPLOYMENT_GUIDE}.md`, `README.md`.

## Database Changes
- `supabase/migrations/0001_schema.sql`, `0002_functions.sql`, `0003_rls.sql` (local Docker verified; **not yet applied to any hosted Supabase project**).

## Tests Run
- `npm run lint` PASS · `npx tsc --noEmit` PASS · `npx vitest run` 78/78 PASS · `npm run build` PASS (33 routes) · `npm run test:sql` 10/10 PASS · `node scripts/smoke.mjs http://localhost:3100` 30/30 PASS · `node scripts/smoke.mjs https://hostelos-kappa.vercel.app` 30/30 PASS.

## Known Issues
- KI-001 hosted Supabase credentials absent; KI-002 translations unreviewed; KI-003 browser voice support varies; KI-004/KI-010 live deployment runs demo localStorage backend (not a shared database); KI-007 camera device untested; Playwright E2E/axe/CI pending.

## Next Exact Task
Implement the Supabase adapter (F-056): `src/lib/supabase/` browser client (`@supabase/ssr`/`supabase-js`), session → profile mapping, role-scoped data loaders matching `src/lib/data/queries.ts` view shapes, and RPC-backed command dispatch mirroring `Command` in `commands.ts`; wire `Providers`/store to select backend via `NEXT_PUBLIC_DATA_BACKEND`. Then add Playwright E2E + CI workflow.

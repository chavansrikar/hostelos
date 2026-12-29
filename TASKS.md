# HOSTELOS — Build Tasks (working ledger)

> Working ledger for the current build session (short-lived; durable state lives in `docs/`).
> Note: `/shared/LEDGER.md` does not exist in this environment; this file is the project-level ledger.

## Doing
- Neon live backend wiring: snapshot mapping + `commands-server.ts` + `/api/{auth/login,auth/logout,state,command}` + client NeonStore/Providers/login wiring

## Next
- [x] SQL migration `0006_rpc_parity.sql` — `npm run test:sql` 14/14 PASS (2026-12-28); applied to Neon (`schema_migrations` 0006 row; `save_exit_draft` 8 args, `resubmit_exit_request` 10 args verified)
- [ ] Snapshot correction patch snake↔camel mapping + `0007_correction_keys.sql` (accept camel/snake input, backfill stored keys)
- [ ] `src/lib/db/commands-server.ts`: execute every Command variant via SECURITY DEFINER RPCs inside `withUserContext`, zod validation, clientIds injection
- [ ] API routes `/api/auth/login`, `/api/auth/logout`, `/api/state`, `/api/command`; extend `/api/health`
- [ ] Client Neon mode: UUID `newId`, `configuredBackend() === "neon"`, NeonStore optimistic queue + clientIds + reconcile, Providers async auth, login page demo buttons via email/password, sweep in Neon
- [ ] Local prod build + smoke (geofence grant added to smoke script) + psql verification of persisted rows/RLS
- [ ] Set Vercel env `NEXT_PUBLIC_DATA_BACKEND=neon`, deploy, live verify; docs sync; commit/merge
- [ ] Integration API `/api/v1/integration/*` + `src/lib/integration/*` + docs + tests (after live DB verified)
- [ ] E2E Playwright + smoke updates + load test script + CI workflow
- [ ] Supabase adapter F-056 — superseded by Neon (own auth + Neon Postgres); no Supabase project was ever provisioned

## Done (new this session)
- [x] Domain/data phase 2: geofence, emergency lifecycle, expanded reasons, settings, responsibilities; 95/95 vitest, tsc + lint clean — commit `fc28263`
- [x] Domain phase 3: date ranges, owner intelligence, range analytics, 9 report kinds, PDF; 109/109 vitest, tsc + lint clean — commit `37b9fc8` + lint cleanup `671ae93`
- [x] SQL backend phase 2: `0004_geofence_emergency.sql` + `supabase/tests/07_geofence_emergency.sql` (DB-19..DB-24: geofence validation/confirm/verify/manual/gps_only/legacy, academic subcategories, emergency report/ack/resolve/escalation/legacy shim, responsibilities, settings, reminders, grants/RLS); `npm run test:sql` = 12/12 PASS; domain verifyReturn legacy parity fix (`!config` → legacy for any verified state)

## Done
- [x] Phase 0 docs (23 docs + AGENTS.md) — committed on `develop`/`main`
- [x] Scaffold config + npm install — `package.json`, `next.config.ts`, `tsconfig.json`
- [x] Domain layer — `src/lib/domain/*.ts`, `src/lib/data/seed.ts`; unit tests WF/AU/AN pass
- [x] Command layer + store + queries — `src/lib/data/{commands,store,queries}.ts`; CM-01..24 pass
- [x] Voice assistant + speech helpers + tests — `src/lib/voice/{assistant,speech}.ts`; VOI-01..06 + degradation pass; fixed boolean `hasConfirmWord` bug; `npx vitest run` = 73/73 pass, `npx tsc --noEmit` clean (2026-12-28)
- [x] Supabase SQL backend — `supabase/migrations/000{1,2,3}_*.sql`, `supabase/tests/00..06_*.sql`, `scripts/test-sql.sh`; covers DB-01..DB-18; `npm run test:sql` (Docker `postgres:17-alpine`) = 10/10 steps PASS, 0 failed (2026-12-28)

- [x] Lint/typecheck/build green — `npm run lint` 0 errors 0 warnings, `npx tsc --noEmit` clean, `npm run build` 33 routes, `npx vitest run` 78/78 (2026-12-28)
- [x] Full UI (Owner console 10 pages + detail routes, Warden Easy 6 pages + Advanced 5 pages + detail, Student app 8 pages), providers/hooks/UI primitives, i18n en/te/hi
- [x] Local production smoke — `node scripts/smoke.mjs http://localhost:3100` = 30/30 PASS: all role pages + full lifecycle (submit → approve → verify exit → confirm return → verify return → history), 0 console/page errors (2026-12-28)

- [x] Vercel production deployment live — project `chavansrikars-projects/hostelos`, URL https://hostelos-kappa.vercel.app, `/api/health` 200 ok (demo backend), GitHub repo connected; live smoke `node scripts/smoke.mjs https://hostelos-kappa.vercel.app` = 30/30 PASS (2026-12-28)
- [x] Docs synced for live deploy — PROJECT_STATUS, FEATURE_REGISTRY, SESSION_HANDOFF, RELEASE_NOTES, KNOWN_ISSUES (KI-010/011), DECISIONS D-021, README, DEPLOYMENT_GUIDE §5b, TASKS.md

## Blockers
- Hosted Supabase credentials absent → SQL verified locally on Postgres 17 Docker (KI-001); live Vercel URL runs demo backend until F-056 + Supabase env vars (KI-010).

## Files changed (this branch)
- `src/**`, `public/**`, `supabase/**`, `scripts/**`, scaffold config files, `TASKS.md`.

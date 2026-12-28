# HOSTELOS — Build Tasks (working ledger)

> Working ledger for the current build session (short-lived; durable state lives in `docs/`).
> Note: `/shared/LEDGER.md` does not exist in this environment; this file is the project-level ledger.

## Doing
- Commit app build and deploy to Vercel production (`feature/app-foundation`)

## Next
- [ ] Vercel production deploy + live smoke (`scripts/smoke.mjs`)
- [ ] Supabase adapter (SQL backend complete — unblocked)
- [ ] Playwright E2E + axe + responsive (`tests/e2e`)
- [ ] GitHub Actions CI (`quality`, `e2e`, `sql`)
- [ ] Docs sync (registry/status/handoff/release notes)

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

## Blockers
- Hosted Supabase credentials absent → SQL verified locally on Postgres 17 Docker (KI-001).

## Files changed (this branch)
- `src/**`, `public/**`, `supabase/**`, `scripts/**`, scaffold config files, `TASKS.md`.

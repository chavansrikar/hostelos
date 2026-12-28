# HOSTELOS — Project Status

> Status is updated at the end of every working session. Evidence lives in
> `FEATURE_REGISTRY.md` and `SESSION_HANDOFF.md`. Last update: 2026-12-28
> (Phase 1 prototype deployed live in demo mode; Phase 2 SQL backend tested locally).

## Current phase

**Phase 1 — interactive prototype (live, demo backend)** with the Phase 0
blueprint complete and Phase 2 SQL backend (schema/RLS/RPCs/tests) tested
locally on Postgres 17. The Supabase client adapter (F-056) is the next
priority for production-mode multi-user persistence.

## Live deployment

- **Production URL:** https://hostelos-kappa.vercel.app
- **Project:** `chavansrikars-projects/hostelos` (`prj_CrZmwf1Cr82ra4YA2XvEOjruilIo`), connected to GitHub `chavansrikar/hostelos`.
- **Backend on live:** `demo` (browser `localStorage`, visibly labelled `DEMO DATA`; no server-side persistence yet).
- **Health:** `GET /api/health` → `200` `{"status":"ok","service":"hostelos","backend":"demo","backendReady":true}`.
- **Live verification (2026-12-28):** `node scripts/smoke.mjs https://hostelos-kappa.vercel.app` → **30/30 PASS** — landing, owner console (all 10 pages + hostel detail + overdue filter), student submit, warden approve + verify exit, Easy + Advanced pages, student confirm return, warden verify return, student history RETURNED, sign-out, 0 page/console errors.

## Snapshot

| Area | State | Evidence |
| --- | --- | --- |
| Phase 0 blueprint (docs/, AGENTS.md) | Complete | 23 docs + AGENTS.md committed |
| App scaffold (Next.js 16.5.3, React 19.3, TS 5.9, Tailwind v4) | Complete | `npm run build` 33 routes |
| Domain layer + unit tests | Complete | `npx vitest run` 78/78 (6 files) |
| Demo seed + command layer + store + queries | Complete | `src/lib/data/*`; unit tests CM/WF/AU/AN/VOI |
| i18n en/te/hi + preferences + accessibility + voice | Complete (translations flagged KI-002) | `src/i18n/*`, `src/lib/voice/*`, `src/components/providers.tsx` |
| Auth shell + landing + login + role guards | Complete (demo accounts) | `/`, `/login`, `RoleGuard` |
| Warden Easy Mode / Advanced Mode | Complete | 6 easy + 5 advanced routes, detail route; live smoke PASS |
| Student mobile app | Complete | 8 routes; live lifecycle smoke PASS |
| Owner console | Complete | 10 routes + 2 detail routes; live smoke PASS |
| Voice assistant + tutorials | Complete (browser API dependent, KI-003/KI-007) | `src/lib/voice/assistant.ts` tests; tutorial dialogs |
| Supabase migrations + RLS + RPCs + SQL tests | Complete, tested locally on Docker Postgres 17 | `npm run test:sql` 10/10 PASS (2026-12-28) |
| Supabase client adapter (F-056) | **Not started — next priority** | `src/lib/supabase/*` absent |
| Playwright E2E + axe + responsive (`tests/e2e`) | Pending (smoke script covers lifecycle + pages only) | `scripts/smoke.mjs` 30/30 live |
| CI workflow (`.github/workflows/ci.yml`) | Pending | — |
| Vercel production deployment | **Live (demo backend)** | https://hostelos-kappa.vercel.app, 30/30 smoke |

## Checks run (2026-12-28)

- `npm run lint` — PASS (0 errors, 0 warnings).
- `npx tsc --noEmit` — PASS.
- `npx vitest run` — PASS 78/78 (6 files).
- `npm run build` — PASS, 33 routes.
- `npm run test:sql` — PASS 10/10 (Docker `postgres:17-alpine`).
- `node scripts/smoke.mjs http://localhost:3100` — PASS 30/30 (production build).
- `node scripts/smoke.mjs https://hostelos-kappa.vercel.app` — PASS 30/30 (live).

## Risks / watch items

- **Live deployment is demo mode**: data lives in each visitor's browser
  `localStorage`; it is not a shared multi-user database. Real institutional
  use needs F-056 (Supabase adapter) + a hosted Supabase project
  (`NEXT_PUBLIC_DATA_BACKEND=supabase`), see KI-001/KI-004/KI-010.
- No hosted Supabase credentials in this environment → SQL verified on
  Postgres 17 with auth shim only.
- Telugu/Hindi translations are engineering drafts pending native review (KI-002).
- Playwright E2E suite, axe checks, and GitHub Actions CI are still pending.

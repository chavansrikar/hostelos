# HOSTELOS — Project Status

> Status is updated at the end of every working session. Evidence lives in
> `FEATURE_REGISTRY.md` and `SESSION_HANDOFF.md`. Last update: 2026-12-28
> (Phase 1 development in progress).

## Current phase

**Phase 1 — interactive prototype (in progress)** on top of the completed
Phase 0 blueprint. Phase 2 backend artefacts (SQL schema/RLS/RPCs, SQL tests,
adapter) are being built in parallel.

## Snapshot

| Area | State |
| --- | --- |
| Phase 0 blueprint (docs/, AGENTS.md) | Complete — all 23 docs + AGENTS.md drafted |
| App scaffold (Next.js 16, TS, Tailwind v4) | Pending |
| Domain layer + unit tests | Pending |
| Demo seed + command layer | Pending |
| Auth shell + i18n + preferences | Pending |
| Warden Easy Mode / Advanced Mode | Pending |
| Student mobile app | Pending |
| Owner console | Pending |
| Voice assistant + tutorials | Pending |
| Supabase migrations + RLS + SQL tests | Pending |
| Playwright E2E + a11y + responsive | Pending |
| CI workflow + GitHub + Vercel | Pending |

## Risks / watch items

- No hosted Supabase credentials in this environment → SQL verified on
  Postgres 17 with auth shim; live Supabase integration remains pending (D-013).
- Session token/time budget: build in small verified commits per AGENTS.md §10.
- Telugu/Hindi translations are engineering drafts pending native review.

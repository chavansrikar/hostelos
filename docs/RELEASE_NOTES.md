# HOSTELOS — Release Notes

## 0.1.0 — 2026-12-28 (first live deployment, demo backend)

**Live:** https://hostelos-kappa.vercel.app (Vercel production; `DEMO DATA` backend).

### Added
- Phase 0 blueprint: full documentation set (`docs/`), `AGENTS.md`, `.env.example`, `.gitignore`.
- Complete Next.js 16 web app with three role experiences on one codebase:
  - **Owner console** — overview KPIs + alerts, hostels (+ detail buildings/floors/rooms), students (+ detail, room assignment), wardens (assignments, training, deactivate, reset), read-only movement monitoring, analytics (Recharts with accessible table alternatives), reports (daily/weekly/monthly, CSV, print), correction review (audited overlay), audit log + sign-in history, institution/policy/holiday/announcement settings.
  - **Warden** — Easy Mode default (four large actions, no tables, big targets, voice guidance + audio feedback, tutorials, read-aloud) and Advanced Mode (tables, filters, detail, reports, notifications); deterministic voice assistant with interpretation + explicit confirmation; en/te/hi.
  - **Student mobile app** — submit request with reason categories, quick return presets, voice-to-text, optional camera evidence (no face recognition), drafts, clarification resubmit, tracking, cancel, return confirmation, correction requests, history, notifications, emergency report, help.
- Domain layer: canonical workflow state machine, RBAC policies, zod validation, timezone helpers (UTC storage, Asia/Kolkata display), analytics, reports, CSV; 78 vitest unit tests.
- Demo backend: deterministic relative-to-now seed, localStorage persistence, full command reducer (requests, movements, corrections, emergency, admin), audit + append-only movement events.
- Supabase SQL backend: schema, security-definer RPCs, deny-by-default RLS, append-only triggers, concurrency/version guards; SQL test suite (`npm run test:sql` 10/10 on Postgres 17 Docker).
- `/api/health`, PWA manifest, `scripts/smoke.mjs` lifecycle smoke (30/30 PASS on live URL).

### Known limitations at this release
- Live Vercel deployment uses the **demo** backend: data stays in each visitor's browser (`localStorage`) and is labelled `DEMO DATA`. Multi-user production persistence requires the Supabase adapter (F-056) and a hosted Supabase project.
- Telugu/Hindi translations are engineering drafts pending native review.
- Playwright E2E suite, axe checks and GitHub Actions CI are pending; `scripts/smoke.mjs` is the current automated browser verification.

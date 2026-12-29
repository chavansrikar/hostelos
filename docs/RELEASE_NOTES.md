# HOSTELOS — Release Notes

## 0.2.0 — 2026-12-29 (Neon live backend, issue reporting, feedback & website updates)

**Live:** https://hostelos-kappa.vercel.app (Vercel production; `NEXT_PUBLIC_DATA_BACKEND=neon`).

### Added
- **Neon Postgres live backend** with own auth (scrypt password hashing, `hostelos_session` cookie, lockout) and pg Pool (`withServiceDb` / `withUserContext` / `withSessionContext`). Migrations `0001..0011` applied to Neon; RLS enabled and RPC-only access.
- **Live issue reporting:** anyone (anonymous or signed in) can report bugs/errors/data/access/performance issues from `/report`; owner-only inbox `/owner/issues` with status (`open/triaged/resolved/closed`) + resolution note; triage audited (`issue_report.update`); public GitHub Issues link (`https://github.com/chavansrikar/hostelos/issues`).
- **Suggestions & feedback (v2):** unified report form supports kinds `issue | suggestion | feedback` with kind-specific categories; public `/feedback` page; owner inbox kind filter + kind badges; `issue_reports.kind` + 8-arg `submit_issue_report` + 2-arg `owner_list_issue_reports`.
- **Website updates / What's new (v2):** owner `/owner/updates` manager (draft/published, kind `fix|improvement|new`, optional linked report, publish/unpublish, edit, delete; audited `site_update.save` / `site_update.delete`) publishing to public `/updates`; new `site_updates` table + RPCs.
- **Profile photo upload** for all roles (`0009_profile_avatar.sql`); **Monitor (semi-admin) role** read-only across hostels except own profile photo (`0008_monitor_role.sql`); repeat-exit + home-visit intelligence.
- **Error boundaries:** `src/app/error.tsx` and `src/app/global-error.tsx` with retry + prefilled report link.
- **Read-only Integration API:** `/api/v1/integration/{health,students,requests,summary}` for ERP/SIS clients. API-key auth from server-only `INTEGRATION_API_KEYS` (`Authorization: Bearer` or `x-api-key`, SHA-256 constant-time compare, min 16 chars, 120 req/min per key label); errors `401 NOT_AUTHENTICATED`, `503 INTEGRATION_DISABLED` / `SERVICE_UNAVAILABLE`, `422 VALIDATION`, `429 RATE_LIMITED`. Backed by service-role-only SECURITY DEFINER RPCs in migration `0012_integration_api.sql` (`integration_students`, `integration_requests`, `integration_summary`) run via `withServiceRoleContext`. `/api/health` reports `integrationApi`.
- **API endpoints:** `/api/issues` (GET/POST/PATCH), `/api/updates` (GET public/owner, POST owner, DELETE owner), `/api/v1/integration/*` (GET), `/api/auth/login`, `/api/auth/logout`, `/api/state`, `/api/command`, `/api/health`.
- SQL tests extended to migration `0012` + `10_feedback_updates.sql` + `11_integration_api.sql` (**24/24 PASS**); unit tests **131/131 PASS** (10 files); smoke script extended for `/report`, `/feedback`, `/updates`, `/owner/issues`, `/owner/updates` (**34/34 PASS** local).

### Known limitations at this release
- Playwright E2E/axe suite, load test and GitHub Actions CI are still pending. Integration API rate limit is per warm server instance (in-memory).
- Neon latency on remote queries; real email/SMS/push credentials absent (no-op seams).
- Telugu/Hindi translations are engineering drafts pending native review.

---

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

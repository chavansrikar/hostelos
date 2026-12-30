# HOSTELOS — Feature Roadmap & Dependency Graph

## Phase map

| Phase | Theme | Exit criteria |
| --- | --- | --- |
| **0** | Discovery & blueprint | This documentation set complete; decisions logged; dependency graph agreed. |
| **1** | Interactive prototype | Three experiences navigable end-to-end with realistic, labelled demo data; every primary nav item works; responsive; complete workflow simulation. |
| **2** | Real backend integration | Supabase Auth, PostgreSQL schema, RLS, RPCs, append-only events/audit; adapter replacing demo services; SQL tests pass on Postgres 17. |
| **3** | Accessibility & intelligence | Telugu/Hindi voice guidance, STT/TTS, voice-assisted navigation, guided tutorials, preferences, richer notifications, realtime, advanced analytics. |
| **4** | Production hardening | Security/authorization/RLS tests, backups, error monitoring, performance/load, device/browser matrix, a11y audit, privacy review, deployment validation, recovery drills. |

## Dependency graph

```
                         ┌──────────────────────────────┐
                         │ Domain model: state machine  │
                         │ + policies + validation      │
                         └──────────────┬───────────────┘
                                        │
        ┌───────────────────────────────┼────────────────────────────────┐
        ▼                               ▼                                ▼
┌────────────────┐             ┌──────────────────┐             ┌──────────────────┐
│ Demo seed +    │             │ Auth + role      │             │ i18n + design    │
│ command layer  │             │ routing          │             │ system + prefs   │
└───────┬────────┘             └────────┬─────────┘             └────────┬─────────┘
        │                               │                                │
        ├───────────────┬───────────────┼───────────────┬───────────────┤
        ▼               ▼               ▼               ▼               ▼
┌──────────────┐ ┌─────────────┐ ┌─────────────┐ ┌─────────────┐ ┌──────────────┐
│ Student app  │ │ Warden Easy │ │ Warden Adv. │ │ Owner       │ │ Voice +      │
│ (request,    │ │ Mode (approve│ │ (tables,    │ │ console     │ │ tutorials    │
│ tracking,    │ │ /verify)    │ │ reports)    │ │ (KPIs,      │ │ (optional,   │
│ return)      │ │             │ │             │ │ analytics,  │ │ constrained) │
└──────┬───────┘ └──────┬──────┘ └──────┬──────┘ │ audit)      │ └──────┬───────┘
       │                │               │        └──────┬──────┘        │
       └────────────────┴───────────────┴───────────────┴───────────────┘
                                        │
                         ┌──────────────▼───────────────┐
                         │ Notifications + audit logs   │
                         │ (cross-cutting)              │
                         └──────────────┬───────────────┘
                                        │
                         ┌──────────────▼───────────────┐
                         │ Supabase migrations: schema, │
                         │ RLS, RPCs, triggers, tests   │
                         └──────────────┬───────────────┘
                                        │
                         ┌──────────────▼───────────────┐
                         │ CI/CD → Preview → Production │
                         └──────────────────────────────┘
```

### Ordered backlog (what must precede what)

1. **Foundations** — design tokens, i18n, preferences, auth shell, domain
   state machine + policies + validators (all later work depends on these).
2. **Demo data + command layer** — seed, commands, notifications, audit.
3. **Warden Easy Mode + exit/return workflow UI** — highest user value; needs
   1–2; unlock physical verification events.
4. **Student application** — needs 1–3 (student creates what warden acts on).
5. **Owner console** — needs 2–4 for real data, plus analytics/report helpers.
6. **Voice assistant + tutorials + accessibility polish** — builds on 3 and i18n.
7. **Supabase migrations + RLS + RPCs + SQL tests** — can proceed in parallel
   with 3–5 once domain rules are fixed (2).
8. **Supabase adapter + auth switch** — needs 7 and existing service boundary.
9. **E2E, a11y, responsive matrix, CI, deploy** — continuous from step 3.

## Phase 1 scope (this repository build)

- Three complete experiences (Owner console, Warden Easy + Advanced, Student
  mobile), full exit/return workflow, voice input + guidance, photo evidence
  (opt-in, in-memory), onboarding tutorial, language switching (en/te/hi),
  accessibility preferences, notifications, audit log, corrections, analytics,
  reports with CSV + print/PDF, hostel/student/warden management, settings.

## Phase 2 scope

- Complete SQL migrations, RLS policies for every table, security-definer RPCs
  for every workflow command, append-only triggers, partial unique indexes,
  SQL test suite executed on Postgres 17, Neon server route handlers + own
  auth (the planned Supabase browser adapter was never built; live backend is
  Neon Postgres), deployment guide. Migrations `0001..0018` are applied to
  live Neon and verified by SQL tests `00..17` (36/36 pass) plus live smoke.

## Phase 3 backlog (priority order)

1. Supabase Storage for optional evidence photos (private bucket, signed URLs,
   MIME/size validation, retention job).
2. Supabase Realtime channels replacing polling for dashboards and alerts.
3. Scheduled overdue sweep + reminders (pg_cron / Vercel cron).
4. Email/SMS/WhatsApp/web-push notification adapters behind a provider-neutral
   outbox table (with per-institution consent and DLT compliance for SMS in
   India).
5. Announcements, complaints, maintenance, visitor register UIs on existing
   schema.
6. Event-based (non-student group) exits and policy-gated recurring permissions. *Student group exit requests (lead + up to 5 companions, one lifecycle) are implemented in F-096 / D-033.*
7. CSV student import wizard (validated, dry-run, audit).
8. Advanced analytics (occupancy trend materialisation, export jobs).
9. Issue screenshot object storage + automatic retention policy (current inline Postgres storage is documented in KI-014).
10. Web push notification channel for the installable PWA (service worker is live; push adapter has no credentials).
11. **Student points/stars (future, not implemented — F-101 / D-037):** any gamification requires explicit product opt-in plus privacy/ethics review to avoid punitive scoring or surveillance pressure; no code, tables or fields exist in this release.

## Phase 4 backlog

- Load tests (k6), OWASP ZAP baseline, dependency audit, RLS negative-test
  expansion, penetration test with an external vendor, backup/restore drill,
  Sentry or equivalent error monitoring, status page, on-call runbook.
- Native shells (React Native/Expo or Capacitor) reusing the same API/RPC
  contract; institutional SSO; ERP/SIS and RFID adapters; multi-institution
  tenancy.
- Distributed rate limiting for `/api/v1/integration/*` (currently per-instance
  in-memory) and optional Redis/edge limiter if DB-backed limiter becomes a
  bottleneck.
- Native device QA for PWA install/offline on physical iOS/Android devices
  (Chromium flows verified in E2E), and web push adapter.

Shipped ahead of this backlog (2026-12-30, D-033..D-036): group exit requests
(F-096), production hardening incl. distributed rate limiting/CSP/health
timeout (F-097), annotated issue screenshots + public status tracker +
post-resolution follow-ups + owner screenshot deletion (F-098), installable
PWA with offline notice (F-099).

## Technical risks & mitigations

| Risk | Impact | Mitigation |
| --- | --- | --- |
| Web Speech API unavailable (Firefox, some WebViews) | Voice features not usable | Everything has typed/touch fallback; capability notice shown; vendor STT deferred to Phase 3 as optional server-side adapter with consent. |
| Telugu/Hindi TTS voice missing on device | No spoken guidance | Detect voices; show "voice not available on this device"; text stays primary. |
| Translations not professionally reviewed | Institutional/legal risk | All strings centralised; flagged for review (O-10); critical notices not auto-translated. |
| RLS policy gaps | Cross-hostel/student data leak | Deny-by-default RLS; security-definer RPCs; SQL negative tests; service-role key never client-side. |
| Clock/timezone drift | Wrong overdue classification | UTC storage, `Asia/Kolkata` display; inject `now`; server-side sweep authoritative. |
| Client demo localStorage tampering | Demo-only oddities | Demo is explicitly non-production; production uses RLS. DB version bump resets stale state. |
| Concurrent double-tap on approve/verify | Duplicate events | Version + state guards, `SELECT … FOR UPDATE`, idempotent rejection. |
| Low-end Android performance | Poor warden experience | Minimal animations, no heavy charts on warden Easy Mode, reduced-motion support. |
| Supabase project unavailable in build environment | Backend not live-tested | SQL verified on Postgres 17 with auth shim; deployment guide + env switch; demo mode remains default. |
| Vercel/serverless timeouts for reports | Failed exports | Reports computed client/server-side from indexed queries; CSV client-side; PDF via print view. |

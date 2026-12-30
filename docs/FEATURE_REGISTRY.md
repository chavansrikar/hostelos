# HOSTELOS — Feature Registry

> Single source of truth for every feature. Status changes require evidence
> (file path + test/command). Allowed statuses: `PLANNED`, `DESIGNED`,
> `IN_PROGRESS`, `IMPLEMENTED`, `TESTED`, `DEPLOYED`, `BLOCKED`, `DEPRECATED`.
>
> **Status legend**
> - `IMPLEMENTED` — working in the app, covered by at least typecheck/build/unit surface.
> - `TESTED` — automated test(s) exercise acceptance criteria and pass (evidence listed).
> - `DEPLOYED` — verified live URL for that feature (production/preview).
> - `BLOCKED` — cannot proceed without external input/credentials.
>
> Last full reconciliation: 2026-12-30 — see `docs/PROJECT_STATUS.md`.
>
> **Live deployment note:** `https://hostelos-kappa.vercel.app` runs the
> **Neon Postgres live backend** (`NEXT_PUBLIC_DATA_BACKEND=neon`, own scrypt
> auth + `hostelos_session` cookie, RLS + SECURITY DEFINER RPCs, migrations
> `db/migrations/0001..0015` applied to Neon). Demo mode remains the default
> when the variable is unset and is visibly labelled `DEMO DATA`. The Supabase
> adapter (F-056) was superseded by Neon + own auth; Supabase docs are stale.
> `DEPLOYED` below means verified on the live URL (smoke + live API checks).

## Essential MVP — core workflow

| ID | Feature | Users | Status | DB / API | Security | Accessibility | Evidence |
| --- | --- | --- | --- | --- | --- | --- | --- |
| F-001 | Exit request creation (destination, category, reason, expected return, notes, emergency flag, optional photo) | Student | DEPLOYED | exit_requests; submit_exit_request | Student self only; validation; one active request | 16px inputs, labelled, error summary, voice/manual input | `scripts/smoke.mjs` 30/30 @ https://hostelos-kappa.vercel.app (2026-12-28, demo backend); vitest 78/78 |
| F-002 | Draft save & submit / clarification resubmit | Student | DEPLOYED | resubmit_exit_request; DRAFT | Version check | Autosave indicator | `scripts/smoke.mjs` 30/30 @ https://hostelos-kappa.vercel.app (2026-12-28, demo backend); vitest 78/78 |
| F-003 | Request tracking timeline (state, timestamps in IST, warden note) | Student, Warden | DEPLOYED | exit_requests + audit | Owner/assigned warden only | Text status not colour-only | `scripts/smoke.mjs` 30/30 @ https://hostelos-kappa.vercel.app (2026-12-28, demo backend); vitest 78/78 |
| F-004 | Cancel request before physical exit | Student | DEPLOYED | cancel_exit_request | Owner; state guard | Confirm dialog | `scripts/smoke.mjs` 30/30 @ https://hostelos-kappa.vercel.app (2026-12-28, demo backend); vitest 78/78 |
| F-005 | Duplicate active request prevention | Student | DEPLOYED | partial unique index | Domain + DB | Inline explanation | `scripts/smoke.mjs` 30/30 @ https://hostelos-kappa.vercel.app (2026-12-28, demo backend); vitest 78/78 |
| F-006 | Warden approve / reject / request clarification | Warden | DEPLOYED | decide_exit_request | Assigned hostel only; version lock; audit | Easy Mode big buttons + confirm | `scripts/smoke.mjs` 30/30 @ https://hostelos-kappa.vercel.app (2026-12-28, demo backend); vitest 78/78 |
| F-007 | Physical departure verification ("Confirm Student Went Outside") | Warden | DEPLOYED | verify_exit + EXIT_VERIFIED event | Assigned hostel; idempotent | Easy Mode primary action | `scripts/smoke.mjs` 30/30 @ https://hostelos-kappa.vercel.app (2026-12-28, demo backend); vitest 78/78 |
| F-008 | Student return confirmation ("I have returned") | Student | DEPLOYED | confirm_return + RETURN_CONFIRMED event | Owner; EXIT_VERIFIED/OVERDUE only | Primary button on home | `scripts/smoke.mjs` 30/30 @ https://hostelos-kappa.vercel.app (2026-12-28, demo backend); vitest 78/78 |
| F-009 | Physical return verification ("Confirm Student Returned") | Warden | DEPLOYED | verify_return + RETURN_VERIFIED event | Assigned hostel; handles early/late | Easy Mode primary action | `scripts/smoke.mjs` 30/30 @ https://hostelos-kappa.vercel.app (2026-12-28, demo backend); vitest 78/78 |
| F-010 | Overdue detection & sweep (idempotent) | System, Warden, Owner | DEPLOYED | OVERDUE + OVERDUE_FLAGGED event; sweep_overdue | System actor; versioned | Late badge icon+text | `scripts/smoke.mjs` 30/30 @ https://hostelos-kappa.vercel.app (2026-12-28, demo backend); vitest 78/78 |
| F-011 | State machine enforcement & concurrency version checks | All | DEPLOYED | workflow.ts + SQL RPC guards | Reject invalid transitions; FOR UPDATE | Clear conflict message | `scripts/smoke.mjs` 30/30 @ https://hostelos-kappa.vercel.app (2026-12-28, demo backend); vitest 78/78 |
| F-012 | Notifications (in-app): submit, decision, clarification, departure, return confirmed, returned, overdue | All | DEPLOYED | notifications table + RLS | Recipient-scoped read/mark-read | Alerts list with unread badge | `scripts/smoke.mjs` 30/30 @ https://hostelos-kappa.vercel.app (2026-12-28, demo backend); vitest 78/78 |
| F-013 | Audit log (append-only) for every action | Owner | DEPLOYED | administrative_audit_logs + triggers | Insert-only via definer; SELECT super_admin | Accessible table + filter | `scripts/smoke.mjs` 30/30 @ https://hostelos-kappa.vercel.app (2026-12-28, demo backend); vitest 78/78 |
| F-014 | Movement events (append-only) | Owner, Warden, Student | DEPLOYED | movement_events; trigger blocks UPDATE/DELETE | Append-only | History timeline | `scripts/smoke.mjs` 30/30 @ https://hostelos-kappa.vercel.app (2026-12-28, demo backend); vitest 78/78 |

## Warden experience

| ID | Feature | Users | Status | DB / API | Security | Accessibility | Evidence |
| --- | --- | --- | --- | --- | --- | --- | --- |
| F-020 | Warden Easy Mode home (4 large actions, counts, language pill) | Warden | DEPLOYED | app route /warden | Warden session; assigned hostels | ≥64px targets, ≥20px labels, AA contrast, icons+text | `scripts/smoke.mjs` 30/30 @ https://hostelos-kappa.vercel.app (2026-12-28, demo backend); vitest 78/78 |
| F-021 | Going Out screen: pending approvals + ready-to-leave verification | Warden | DEPLOYED | /warden/going-out | Assigned hostels | Cards, no tables, read-aloud | `scripts/smoke.mjs` 30/30 @ https://hostelos-kappa.vercel.app (2026-12-28, demo backend); vitest 78/78 |
| F-022 | Coming Back screen: return confirmations + outside students + overdue first | Warden | DEPLOYED | /warden/coming-back | Assigned hostels | Overdue icon+label, large buttons | `scripts/smoke.mjs` 30/30 @ https://hostelos-kappa.vercel.app (2026-12-28, demo backend); vitest 78/78 |
| F-023 | Currently Outside list with search + expected return + overdue | Warden | DEPLOYED | /warden/outside | Assigned hostels | Large search field | `scripts/smoke.mjs` 30/30 @ https://hostelos-kappa.vercel.app (2026-12-28, demo backend); vitest 78/78 |
| F-024 | Warden Advanced Mode (overview, requests table, outside, students, reports, notifications, help) | Warden | DEPLOYED | /warden/overview, /requests, /students, /reports, /notifications | Assigned hostels | Tables with captions, keyboard | `scripts/smoke.mjs` 30/30 @ https://hostelos-kappa.vercel.app (2026-12-28, demo backend); vitest 78/78 |
| F-025 | Warden settings: Easy/Advanced mode, language, large text, high contrast, reduced motion, voice guidance, audio feedback | Warden, Student, Owner | DEPLOYED | user_preferences | Own profile only | Toggles ≥44px, persists | `scripts/smoke.mjs` 30/30 @ https://hostelos-kappa.vercel.app (2026-12-28, demo backend); vitest 78/78 |
| F-026 | Student search + profile + movement history (warden-scoped) | Warden | DEPLOYED | /warden/students/[id] | Assigned hostels only | Readable profile cards | `scripts/smoke.mjs` 30/30 @ https://hostelos-kappa.vercel.app (2026-12-28, demo backend); vitest 78/78 |
| F-027 | Daily report + CSV export (warden) | Warden | DEPLOYED | /warden/reports | Assigned hostels | Text summary + download | `scripts/smoke.mjs` 30/30 @ https://hostelos-kappa.vercel.app (2026-12-28, demo backend); vitest 78/78 |
| F-028 | Illustrated onboarding tutorial + replay + contextual help | Warden | DEPLOYED | tutorialsSeen preference | — | Step dialogs, audio, replay, no motion dependency | `scripts/smoke.mjs` 30/30 @ https://hostelos-kappa.vercel.app (2026-12-28, demo backend); vitest 78/78 |

## Student application

| ID | Feature | Users | Status | DB / API | Security | Accessibility | Evidence |
| --- | --- | --- | --- | --- | --- | --- | --- |
| F-030 | Mobile student shell with bottom navigation + safe areas | Student | DEPLOYED | /student/* | Student session | 44px targets, 16px inputs | `scripts/smoke.mjs` 30/30 @ https://hostelos-kappa.vercel.app (2026-12-28, demo backend); vitest 78/78 |
| F-031 | Student home: live status card, active request tracker, primary Request Exit | Student | DEPLOYED | /student | Own data | Text status + icon | `scripts/smoke.mjs` 30/30 @ https://hostelos-kappa.vercel.app (2026-12-28, demo backend); vitest 78/78 |
| F-032 | New request form with reason category chips, quick return presets | Student | DEPLOYED | /student/new | Own data; validation | Labelled fields, inline errors | `scripts/smoke.mjs` 30/30 @ https://hostelos-kappa.vercel.app (2026-12-28, demo backend); vitest 78/78 |
| F-033 | Voice-to-text input for request fields (Web Speech API, te/en/hi) with graceful fallback | Student | IMPLEMENTED | browser API only | No audio upload/retention | Microphone toggle + editable transcript + notice | `src/components/shared/voice-input-button.tsx`; browser Speech API only; fallback notice; manual/device verification pending (KI-003) |
| F-034 | Optional camera photo evidence with preview/retake/skip | Student | IMPLEMENTED | browser getUserMedia; production private bucket | Explicit permission; no face recognition | Non-biometric alternative | `src/components/shared/photo-capture.tsx` (getUserMedia, preview/retake/skip, in-memory in demo); fake-camera E2E pending (KI-007) |
| F-035 | Request detail: timeline, warden notes, cancel/resubmit/confirm return, read-only history | Student | DEPLOYED | /student/requests/[id] | Own requests only | Timeline semantics | `scripts/smoke.mjs` 30/30 @ https://hostelos-kappa.vercel.app (2026-12-28, demo backend); vitest 78/78 |
| F-036 | Personal movement history with filter | Student | DEPLOYED | /student/history | Own records | Read-only cards | `scripts/smoke.mjs` 30/30 @ https://hostelos-kappa.vercel.app (2026-12-28, demo backend); vitest 78/78 |
| F-037 | Notifications list + unread badge + mark read | All | DEPLOYED | /student/notifications | Own notifications | aria-live unread count | `scripts/smoke.mjs` 30/30 @ https://hostelos-kappa.vercel.app (2026-12-28, demo backend); vitest 78/78 |
| F-038 | Student profile, hostel/room info, preferences, help, sign out | Student | DEPLOYED | /student/profile | Own data | — | `scripts/smoke.mjs` 30/30 @ https://hostelos-kappa.vercel.app (2026-12-28, demo backend); vitest 78/78 |
| F-039 | Emergency help report (notifies wardens; no location tracking) | Student | DEPLOYED | notification + audit | Own; no tracking | Confirm step | `scripts/smoke.mjs` 30/30 @ https://hostelos-kappa.vercel.app (2026-12-28, demo backend); vitest 78/78 |

## Owner console

| ID | Feature | Users | Status | DB / API | Security | Accessibility | Evidence |
| --- | --- | --- | --- | --- | --- | --- | --- |
| F-040 | Owner dashboard KPI strip + alerts + hostel-wise activity + activity timeline | Owner | DEPLOYED | /owner | Super admin | Text + charts with table alternatives | `scripts/smoke.mjs` 30/30 @ https://hostelos-kappa.vercel.app (2026-12-28, demo backend); vitest 78/78 |
| F-041 | Hostel management (create/edit, capacity, type, archive; buildings/floors/rooms view; warden assignment) | Owner | DEPLOYED | /owner/hostels, /owner/hostels/[id] | Super admin; audited | Dialogs keyboard operable | `scripts/smoke.mjs` 30/30 @ https://hostelos-kappa.vercel.app (2026-12-28, demo backend); vitest 78/78 |
| F-042 | Student directory + profile + movement history + room assignment + correction request | Owner | DEPLOYED | /owner/students, /owner/students/[id] | Super admin; guardian data restricted | Filters labelled | `scripts/smoke.mjs` 30/30 @ https://hostelos-kappa.vercel.app (2026-12-28, demo backend); vitest 78/78 |
| F-043 | Warden management (create, assign hostels, activate/deactivate, reset access, training, workload) | Owner | DEPLOYED | /owner/wardens | Super admin; audited | — | `scripts/smoke.mjs` 30/30 @ https://hostelos-kappa.vercel.app (2026-12-28, demo backend); vitest 78/78 |
| F-044 | Movement monitoring (live outside, active, expected, overdue, history, timeline) | Owner | DEPLOYED | /owner/movement | Read-only | Filters + table | `scripts/smoke.mjs` 30/30 @ https://hostelos-kappa.vercel.app (2026-12-28, demo backend); vitest 78/78 |
| F-045 | Analytics (trends, hostel & department comparison, reasons, approval metrics, late returns) | Owner, Warden (own hostel) | DEPLOYED | /owner/analytics | Super admin | Accessible chart summaries | `scripts/smoke.mjs` 30/30 @ https://hostelos-kappa.vercel.app (2026-12-28, demo backend); vitest 78/78 |
| F-046 | Reports (daily/weekly/monthly) + CSV export + print/PDF view | Owner, Warden | DEPLOYED | /owner/reports | Super admin | Print stylesheet | `scripts/smoke.mjs` 30/30 @ https://hostelos-kappa.vercel.app (2026-12-28, demo backend); vitest 78/78 |
| F-047 | Correction request review (approve/reject with note; audited overlay) | Owner | DEPLOYED | /owner/corrections | Super admin; cannot alter events | — | `scripts/smoke.mjs` 30/30 @ https://hostelos-kappa.vercel.app (2026-12-28, demo backend); vitest 78/78 |
| F-048 | Audit log viewer + login history | Owner | DEPLOYED | /owner/audit | Read-only super admin | Filter + table | `scripts/smoke.mjs` 30/30 @ https://hostelos-kappa.vercel.app (2026-12-28, demo backend); vitest 78/78 |
| F-049 | Institutional settings (academic year, departments, holidays, return policy, notification rules, retention) | Owner | DEPLOYED | /owner/settings | Super admin; audited | — | `scripts/smoke.mjs` 30/30 @ https://hostelos-kappa.vercel.app (2026-12-28, demo backend); vitest 78/78 |

## Platform, security, accessibility, DevOps

| ID | Feature | Users | Status | DB / API | Security | Accessibility | Evidence |
| --- | --- | --- | --- | --- | --- | --- | --- |
| F-050 | Demo data backend (deterministic seed, localStorage, visible DEMO banner) | Demo | DEPLOYED | lib/data | Clearly labelled; no live claims | Banner readable | `scripts/smoke.mjs` 30/30 @ https://hostelos-kappa.vercel.app (2026-12-28, demo backend); vitest 78/78 |
| F-051 | Authentication & role-based routing (demo quick sign-in; Supabase Auth adapter) | All | DEPLOYED | /login | Role guards; session persistence | Labelled form, keyboard | `scripts/smoke.mjs` 30/30 @ https://hostelos-kappa.vercel.app (2026-12-28, demo backend); vitest 78/78 |
| F-052 | Multilingual interface en/te/hi with per-user persistence — complete 1846-key coverage incl. domain/report/validation/modules/management copy, Indic typography, localized dates/durations/alerts/insights | All | DEPLOYED | i18n dictionaries, domain localization helpers | — | lang attr, prominent selector; te 1.75/hi 1.7 line-height, letter-spacing normal, 0 overflow 360–1280px | `npm run lint` clean · `npx tsc --noEmit` clean · vitest **145/145** (incl. coverage/placeholder guards + 7 domain localization tests) · Playwright **25/25** (localization 4/4) · 49/49 local visual audit overflow 0 (`/tmp/opencode/lang-audit.mjs`, `/tmp/opencode/shots/`) · live 2026-12-29 commit `2138897`: smoke **34/34**, 20/20 live Indic checks overflow 0 + 0 errors (`/tmp/opencode/lang-audit-live.mjs`, `/tmp/opencode/shots-live-i18n/`) — docs/ACCESSIBILITY_GUIDELINES.md §3 + D-027 |
| F-053 | Warden voice assistant (deterministic intents, interpreted command display, confirmation gate, TTS) | Warden | TESTED | /warden/assistant | No write access; confirm required | Typed fallback, live region | `src/lib/voice/assistant.ts` deterministic intents + confirmation gate; vitest VOI-01..06 PASS; live page smoke PASS |
| F-054 | Design system — **HOSTELOS // NEXUS** (structure) + ACE campus theme (see F-092) (deep-space `.hos-cosmos` public scope, obsidian `.hos-rail` app chrome, command-deck owner overview, porcelain `compact` KPIs, Space Grotesk/JetBrains Mono, en/hi/te fonts, light/high-contrast resets, reduced motion) | All | DEPLOYED | globals.css, layout.tsx, components/ui, shared/{logo,shell,report-form,updates-list} | — | AA contrast, axe 6/6, 0 overflow 360–1280px + HC 5 pages | `npm run lint` clean · `npx tsc --noEmit` clean · vitest **145/145** · Playwright **25/25** (axe 6/6, responsive 5/5, localization 4/4) · SQL 24/24 · Neon-mode build without DB env PASS · 19 after screenshots + 5 HC screenshots with 0 overflow (`/tmp/opencode/shots-after`, `/tmp/opencode/shots-hc`) · Indic typography/overflow pass 49/49 (`/tmp/opencode/lang-audit.mjs`, `/tmp/opencode/shots/`) · live 2026-12-29 commit `741df79`: smoke **34/34**, 13 live pages overflow 0 + 0 page/console errors (`/tmp/opencode/shots-live`), health neon/ready, integration health 200; live 2026-12-29 commit `2138897`: smoke **34/34**, 20/20 Indic checks overflow 0 (`/tmp/opencode/shots-live-i18n`) — docs/DESIGN_SYSTEM.md + D-026/D-027 |
| F-055 | SQL backend: schema, RLS policies, security-definer RPCs, append-only audit/triggers, SQL test suite | Platform | DEPRECATED | db/migrations, db/tests | Core isolation guarantees | n/a | Superseded Supabase draft (`supabase/` removed); source of truth is `db/migrations/0001..0015` + `db/tests/00..14`; `npm run test:sql` **30/30 PASS** (Docker postgres:17-alpine / CI Postgres 17) |
| F-056 | Supabase adapter (auth + queries + RPC-based commands) behind backend switch | Platform | DEPRECATED | — | — | n/a | Superseded by Neon + own auth (D-022, F-060); no Supabase project was provisioned |
| F-057 | Automated tests: unit (vitest), E2E (Playwright), responsive matrix, a11y (axe), SQL, load test | DevOps | TESTED | tests/e2e, playwright.config.ts, db/tests, scripts | Demo-mode E2E isolated from live data | axe WCAG 2.1 A/AA serious/critical gate; 360–1280px overflow matrix | vitest **185/185** (14 files); SQL **30/30**; Playwright **38/38 PASS** (incl. modules 9/9, theme, axe, responsive, localization, public feedback, owner updates, owner issues, authz); `scripts/smoke.mjs` live 34/34 (pre-ACE release); load test PASS (local `/api/health`, 5 conc, 2s, 33 req, 0 err, p95 498ms) |
| F-058 | CI/CD GitHub Actions (quality, e2e, sql) + Vercel deployment | DevOps | TESTED | .github/workflows/ci.yml | Secrets in GitHub/Vercel only; no DB needed for quality/e2e | axe gate in e2e | GitHub Actions run [52477054873](https://github.com/chavansrikar/hostelos/actions/runs/52477054873) on commit `2eb2aa8` **all green**: quality 1m06s, SQL 27s, E2E 3m43s; Vercel live deployed `2eb2aa8` (smoke 34/34, UI overflow 8/8, integration API 200/401/422) |
| F-059 | Health endpoint `/api/health` + metadata/PWA manifest | DevOps | DEPLOYED | src/app/api/health | No sensitive info; reports `integrationApi` presence only | — | Live https://hostelos-kappa.vercel.app `/api/health` 200 `backend:"neon" backendReady:true integrationApi:true` (2026-12-29); `smoke.mjs` 34/34 |
| F-060 | Project documentation set (23 docs) + AGENTS.md + handoff | Team | IMPLEMENTED | docs/ | — | — | 23 docs + AGENTS.md + TASKS.md; status/handoff synced 2026-12-28 |

| F-091 | Optional clear-correction field on `/report` & `/feedback` (≤2000 chars) → `issue_reports.correction`, owner inbox display, i18n en/te/hi | All + Owner | TESTED | report-form.tsx, /api/issues, migration 0013 | Optional; validated boundary; owner-only read in inbox | Labelled textarea + hint, inline errors | SQL `12_correction_field.sql` PASS (SQL 30/30); vitest `issues.test.ts` PASS (185/185); Playwright `owner-issues.spec.ts` + `public-feedback.spec.ts` PASS (38/38) |
| F-092 | ACE Engineering College campus portal theme: ACE blue `#0a47a9`, orange `#f06135`, cream/white surfaces, charcoal bars, gold strip; light default + persisted night mode (`data-theme`, `hostelos.theme.v1`); real campus details & official link | All | TESTED | globals.css, layout.tsx, theme.tsx, ace-campus.tsx, login/page.tsx | No secrets; official link uses `rel="noopener noreferrer"` | AA contrast, persisted theme, axe serious/critical zero, reduced motion, 360–1280px overflow | Playwright `theme.spec.ts` PASS (theme default light, real campus details, night-mode persistence); full E2E 38/38; axe + responsive gates clean; Neon-mode build PASS |
| F-093 | Owner/monitor productive-time patterns (aggregate completed-trip minutes in academic hours 08:00–18:00 local; hourly/weekday/reason/peak-window/trend insights) + per-hostel factual watchtower digest (aggregate counts only, sorted critical→attention→steady) | Owner, Monitor | TESTED | `src/lib/domain/patterns.ts`, `shared/operations-intel.tsx`, /owner, /monitor, /modules/management | Aggregate counts only — no student names, rankings, surveillance, accusations or punitive scores | Cards + text levels, disclaimers, no colour-only meaning | vitest `patterns.test.ts` PASS (185/185 total); Playwright `modules.spec.ts` watchtower/patterns checks PASS (38/38) |
| F-094 | Assistant monitor (semi-admin): owner-only monitor create/toggle; monitor + owner create hostels, generate/assign wardens, generate/add/update/assign staff; staff table + RPCs; owner-only powers unchanged | Owner, Monitor | TESTED | migration 0014, `admin_*`/`manager_*` RPCs, `/modules/management`, commands.ts | Owner-only: monitor.create/status, students, settings, correction review; manager: hostel/warden/staff/modules; RLS + RPC authority | Labelled forms, accessible staff toggle name, forbidden state for non-managers | SQL `13_assistant_monitor.sql` PASS (SQL 30/30); vitest `modules-commands.test.ts` PASS; Playwright `modules.spec.ts` owner/monitor management lifecycles PASS |
| F-095 | Unified campus modules hub + Canteen (menu, pre-order cart, counter queue) + Print/Xerox (live estimate, submit, queue) + Management for all roles via shell tabs | All (order/print) + Owner/Monitor (manage) | TESTED | migrations 0015 (`canteen_menu_items`, `canteen_orders`, `print_jobs`), `/modules/*`, `domain/modules.ts`, commands.ts | Any active user orders/prints; managers advance/cancel; owner/manager cancel own; server-computed totals; hostelId derived; audited | Module tabs, labelled controls, axe on owner+monitor module pages, te/hi + 360px no overflow | SQL `14_modules.sql` PASS (30/30); vitest `modules-commands.test.ts` + `modules.test.ts` PASS (185/185); Playwright `modules.spec.ts` 9/9 (38/38 total); Neon-mode build PASS |

## Planned / designed — not in MVP UI (see FEATURE_ROADMAP)

| ID | Feature | Phase | Status |
| --- | --- | --- | --- |
| F-070 | Visitor register & guest entry requests | 3 | PLANNED |
| F-071 | Parent/guardian visit records | 3 | PLANNED |
| F-072 | Hostel announcements management UI (schema present) | 3 | DESIGNED |
| F-073 | Complaint management & helpdesk | 3 | PLANNED |
| F-074 | Maintenance requests | 3 | PLANNED |
| F-075 | Lost & found | 4 | PLANNED |
| F-076 | Group / event-based exit requests | 3 | PLANNED |
| F-077 | Recurring scheduled permissions (policy-gated) | 4 | PLANNED |
| F-078 | Automated expected-return reminders & escalation rules | 3 | PLANNED |
| F-079 | CSV student import wizard | 3 | DESIGNED |
| F-080 | Notification channels: email, SMS, WhatsApp, web push | 4 | PLANNED |
| F-081 | Recurring weekly/monthly report scheduler | 4 | PLANNED |
| F-082 | Supabase Storage private bucket for optional evidence photos | 3 | DESIGNED |
| F-083 | Realtime channels (Supabase Realtime) for live dashboards | 3 | DESIGNED |
| F-084 | ERP / SIS integration (student sync) | 4 | PLANNED |
| F-085 | RFID / access-control device integration | 4 | PLANNED |
| F-086 | Biometrics integration (only after separate legal/privacy/security review) | 5 | BLOCKED (policy) |
| F-087 | Native Android / iOS applications | 4 | PLANNED |
| F-088 | Institutional SSO / identity providers (SAML/OIDC) | 4 | PLANNED |
| F-089 | Multi-institution tenancy | 4 | PLANNED |
| F-090 | Scheduled overdue sweep via pg_cron / Vercel cron | 3 | DESIGNED |

| F-060 | Neon Postgres live backend + own auth (scrypt, session cookie, login lockout) + `/api/{auth/login,auth/logout,state,command}` | Platform | DEPLOYED | src/lib/db, src/app/api, db/migrations | DB credentials server-side only; RLS+RPC authority | n/a | `/api/health` backend neon live; `npm run test:sql` 22/22; live login/state/command via smoke 34/34 |
| F-061 | Live issue reporting + owner triage inbox (anon or signed in, status + note, audit, GitHub Issues link) | All | DEPLOYED | /report, /owner/issues, /api/issues, db/migrations/0010 | Rate-limited; validation in SQL + zod; owner-only RPC | `kind-*`, form labels, testids | vitest 122/122; SQL 09/10 PASS; live v1/v2 API verified (201 submit, 200 list, 422 mismatch) |
| F-062 | Suggestions & feedback (`kind = suggestion|feedback`, kind-specific categories, public `/feedback`) | All | DEPLOYED | /feedback, report-form.tsx, db/migrations/0011 | Validation per kind in SQL + zod | Kind segmented control + hints | `issues.test.ts` 11/11; SQL `10_feedback_updates.sql` PASS; live suggestion/feedback 201 + owner kind filter 200 |
| F-063 | Website updates changelog: owner `/owner/updates` (draft/publish, kind, linked report, delete; audited) + public `/updates` | Owner + public | DEPLOYED | /owner/updates, /updates, updates-list.tsx, /api/updates, db/migrations/0011 | Owner RPC checks super_admin; public sees published only | Public list cards, empty/error states | SQL 10 PASS; live draft hidden publicly, publish visible, delete works; local smoke 34/34 |
| F-064 | Profile photo upload (all roles) + read-only Monitor role + repeat-exit/home-visit intelligence | All | DEPLOYED | /profile pages, db/migrations/0008, 0009 | Own-photo RPC; monitor read-only | — | SQL 08/09 PASS; smoke monitor + profile checks PASS |
| F-065 | Read-only Integration API `/api/v1/integration/{health,students,requests,summary}` with API keys, per-key rate limit, service_role RPCs (migration 0012) | Integrations | DEPLOYED | src/app/api/v1/integration, src/lib/integration, db/migrations/0012 | API-key auth (SHA-256 constant-time), service_role-only SECURITY DEFINER RPCs, read-only exports | API key via Bearer/x-api-key; `X-Integration-Api-Version: 1` | vitest `integration.test.ts` 9/9 (full 131/131); SQL `11_integration_api.sql` (24/24); live 2026-12-29: health 200 keyLabel ace, students 200 total 130, requests `state=pending` 200 total 6, summary 200 (ACE, 130 students, 4 hostels, 80 requests, 3 overdue), no auth 401, `limit=0` 422 VALIDATION, wrong key 401 |
| F-066 | Playwright E2E + axe accessibility + responsive overflow + localization regression (demo mode, Chromium fallback, CI-safe) | QA / DevOps | TESTED | tests/e2e, playwright.config.ts | Hermetic demo mode; no live writes | axe WCAG 2.1 A/AA serious/critical gate on public + owner pages; 360/390/820/1280px viewports; te/hi typography + overflow checks | `npx playwright test` **38/38 PASS** (2026-12-30, incl. `modules.spec.ts` 9/9, `theme.spec.ts`, `localization.spec.ts` 4/4; axe, responsive 5/5) covering public feedback/suggestions, owner updates lifecycle, owner triage kind filters, route guards, Indic typography/overflow, localized validation/login, responsive overflow, ACE theme, watchtower/patterns, management, canteen, print, module axe/360px; fixed header wrapping, owner insight card overflow, notice bell + user-menu label-in-name, triage dialog close, Card min-w-0 te analytics overflow, module shell 360px header |
| F-067 | Dependency-free HTTP load test CLI + GitHub Actions CI workflow (quality, sql, e2e) | QA / DevOps | TESTED | scripts/load-test.mjs, .github/workflows/ci.yml | Server-only env in CI; no secrets in workflow | — | `npm run test:load` local PASS (`/api/health`, c=5, 2s, warm 33 req, 0 errors, p50 295.8ms, p95 498.4ms); CI run 52477054873 (commit `2eb2aa8`) green: quality (lint/tsc/vitest 131/build Neon no DB), sql (postgres:17-alpine + TEST_DATABASE_URL, 24/24), e2e (Playwright install + 21 tests) |

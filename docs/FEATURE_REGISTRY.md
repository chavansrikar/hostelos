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
> Last full reconciliation: see `docs/PROJECT_STATUS.md`.

## Essential MVP — core workflow

| ID | Feature | Users | Status | DB / API | Security | Accessibility | Evidence |
| --- | --- | --- | --- | --- | --- | --- | --- |
| F-001 | Exit request creation (destination, category, reason, expected return, notes, emergency flag, optional photo) | Student | PLANNED | exit_requests; submit_exit_request | Student self only; validation; one active request | 16px inputs, labelled, error summary, voice/manual input | — |
| F-002 | Draft save & submit / clarification resubmit | Student | PLANNED | resubmit_exit_request; DRAFT | Version check | Autosave indicator | — |
| F-003 | Request tracking timeline (state, timestamps in IST, warden note) | Student, Warden | PLANNED | exit_requests + audit | Owner/assigned warden only | Text status not colour-only | — |
| F-004 | Cancel request before physical exit | Student | PLANNED | cancel_exit_request | Owner; state guard | Confirm dialog | — |
| F-005 | Duplicate active request prevention | Student | PLANNED | partial unique index | Domain + DB | Inline explanation | — |
| F-006 | Warden approve / reject / request clarification | Warden | PLANNED | decide_exit_request | Assigned hostel only; version lock; audit | Easy Mode big buttons + confirm | — |
| F-007 | Physical departure verification ("Confirm Student Went Outside") | Warden | PLANNED | verify_exit + EXIT_VERIFIED event | Assigned hostel; idempotent | Easy Mode primary action | — |
| F-008 | Student return confirmation ("I have returned") | Student | PLANNED | confirm_return + RETURN_CONFIRMED event | Owner; EXIT_VERIFIED/OVERDUE only | Primary button on home | — |
| F-009 | Physical return verification ("Confirm Student Returned") | Warden | PLANNED | verify_return + RETURN_VERIFIED event | Assigned hostel; handles early/late | Easy Mode primary action | — |
| F-010 | Overdue detection & sweep (idempotent) | System, Warden, Owner | PLANNED | OVERDUE + OVERDUE_FLAGGED event; sweep_overdue | System actor; versioned | Late badge icon+text | — |
| F-011 | State machine enforcement & concurrency version checks | All | PLANNED | workflow.ts + SQL RPC guards | Reject invalid transitions; FOR UPDATE | Clear conflict message | — |
| F-012 | Notifications (in-app): submit, decision, clarification, departure, return confirmed, returned, overdue | All | PLANNED | notifications table + RLS | Recipient-scoped read/mark-read | Alerts list with unread badge | — |
| F-013 | Audit log (append-only) for every action | Owner | PLANNED | administrative_audit_logs + triggers | Insert-only via definer; SELECT super_admin | Accessible table + filter | — |
| F-014 | Movement events (append-only) | Owner, Warden, Student | PLANNED | movement_events; trigger blocks UPDATE/DELETE | Append-only | History timeline | — |

## Warden experience

| ID | Feature | Users | Status | DB / API | Security | Accessibility | Evidence |
| --- | --- | --- | --- | --- | --- | --- | --- |
| F-020 | Warden Easy Mode home (4 large actions, counts, language pill) | Warden | PLANNED | app route /warden | Warden session; assigned hostels | ≥64px targets, ≥20px labels, AA contrast, icons+text | — |
| F-021 | Going Out screen: pending approvals + ready-to-leave verification | Warden | PLANNED | /warden/going-out | Assigned hostels | Cards, no tables, read-aloud | — |
| F-022 | Coming Back screen: return confirmations + outside students + overdue first | Warden | PLANNED | /warden/coming-back | Assigned hostels | Overdue icon+label, large buttons | — |
| F-023 | Currently Outside list with search + expected return + overdue | Warden | PLANNED | /warden/outside | Assigned hostels | Large search field | — |
| F-024 | Warden Advanced Mode (overview, requests table, outside, students, reports, notifications, help) | Warden | PLANNED | /warden/overview, /requests, /students, /reports, /notifications | Assigned hostels | Tables with captions, keyboard | — |
| F-025 | Warden settings: Easy/Advanced mode, language, large text, high contrast, reduced motion, voice guidance, audio feedback | Warden, Student, Owner | PLANNED | user_preferences | Own profile only | Toggles ≥44px, persists | — |
| F-026 | Student search + profile + movement history (warden-scoped) | Warden | PLANNED | /warden/students/[id] | Assigned hostels only | Readable profile cards | — |
| F-027 | Daily report + CSV export (warden) | Warden | PLANNED | /warden/reports | Assigned hostels | Text summary + download | — |
| F-028 | Illustrated onboarding tutorial + replay + contextual help | Warden | PLANNED | tutorialsSeen preference | — | Step dialogs, audio, replay, no motion dependency | — |

## Student application

| ID | Feature | Users | Status | DB / API | Security | Accessibility | Evidence |
| --- | --- | --- | --- | --- | --- | --- | --- |
| F-030 | Mobile student shell with bottom navigation + safe areas | Student | PLANNED | /student/* | Student session | 44px targets, 16px inputs | — |
| F-031 | Student home: live status card, active request tracker, primary Request Exit | Student | PLANNED | /student | Own data | Text status + icon | — |
| F-032 | New request form with reason category chips, quick return presets | Student | PLANNED | /student/new | Own data; validation | Labelled fields, inline errors | — |
| F-033 | Voice-to-text input for request fields (Web Speech API, te/en/hi) with graceful fallback | Student | PLANNED | browser API only | No audio upload/retention | Microphone toggle + editable transcript + notice | — |
| F-034 | Optional camera photo evidence with preview/retake/skip | Student | PLANNED | browser getUserMedia; production private bucket | Explicit permission; no face recognition | Non-biometric alternative | — |
| F-035 | Request detail: timeline, warden notes, cancel/resubmit/confirm return, read-only history | Student | PLANNED | /student/requests/[id] | Own requests only | Timeline semantics | — |
| F-036 | Personal movement history with filter | Student | PLANNED | /student/history | Own records | Read-only cards | — |
| F-037 | Notifications list + unread badge + mark read | All | PLANNED | /student/notifications | Own notifications | aria-live unread count | — |
| F-038 | Student profile, hostel/room info, preferences, help, sign out | Student | PLANNED | /student/profile | Own data | — | — |
| F-039 | Emergency help report (notifies wardens; no location tracking) | Student | PLANNED | notification + audit | Own; no tracking | Confirm step | — |

## Owner console

| ID | Feature | Users | Status | DB / API | Security | Accessibility | Evidence |
| --- | --- | --- | --- | --- | --- | --- | --- |
| F-040 | Owner dashboard KPI strip + alerts + hostel-wise activity + activity timeline | Owner | PLANNED | /owner | Super admin | Text + charts with table alternatives | — |
| F-041 | Hostel management (create/edit, capacity, type, archive; buildings/floors/rooms view; warden assignment) | Owner | PLANNED | /owner/hostels, /owner/hostels/[id] | Super admin; audited | Dialogs keyboard operable | — |
| F-042 | Student directory + profile + movement history + room assignment + correction request | Owner | PLANNED | /owner/students, /owner/students/[id] | Super admin; guardian data restricted | Filters labelled | — |
| F-043 | Warden management (create, assign hostels, activate/deactivate, reset access, training, workload) | Owner | PLANNED | /owner/wardens | Super admin; audited | — | — |
| F-044 | Movement monitoring (live outside, active, expected, overdue, history, timeline) | Owner | PLANNED | /owner/movement | Read-only | Filters + table | — |
| F-045 | Analytics (trends, hostel & department comparison, reasons, approval metrics, late returns) | Owner, Warden (own hostel) | PLANNED | /owner/analytics | Super admin | Accessible chart summaries | — |
| F-046 | Reports (daily/weekly/monthly) + CSV export + print/PDF view | Owner, Warden | PLANNED | /owner/reports | Super admin | Print stylesheet | — |
| F-047 | Correction request review (approve/reject with note; audited overlay) | Owner | PLANNED | /owner/corrections | Super admin; cannot alter events | — | — |
| F-048 | Audit log viewer + login history | Owner | PLANNED | /owner/audit | Read-only super admin | Filter + table | — |
| F-049 | Institutional settings (academic year, departments, holidays, return policy, notification rules, retention) | Owner | PLANNED | /owner/settings | Super admin; audited | — | — |

## Platform, security, accessibility, DevOps

| ID | Feature | Users | Status | DB / API | Security | Accessibility | Evidence |
| --- | --- | --- | --- | --- | --- | --- | --- |
| F-050 | Demo data backend (deterministic seed, localStorage, visible DEMO banner) | Demo | PLANNED | lib/data | Clearly labelled; no live claims | Banner readable | — |
| F-051 | Authentication & role-based routing (demo quick sign-in; Supabase Auth adapter) | All | PLANNED | /login | Role guards; session persistence | Labelled form, keyboard | — |
| F-052 | Multilingual interface en/te/hi with per-user persistence | All | PLANNED | i18n dictionaries | — | lang attr, prominent selector | — |
| F-053 | Warden voice assistant (deterministic intents, interpreted command display, confirmation gate, TTS) | Warden | PLANNED | /warden/assistant | No write access; confirm required | Typed fallback, live region | — |
| F-054 | Design system (tokens, typography, en/hi/te fonts, light/high-contrast, reduced motion) | All | PLANNED | globals.css, components/ui | — | AA contrast, focus rings | — |
| F-055 | Supabase schema, RLS policies, security-definer RPCs, append-only triggers, SQL test suite | Platform | PLANNED | supabase/migrations, supabase/tests | Core isolation guarantees | n/a | — |
| F-056 | Supabase adapter (auth + queries + RPC-based commands) behind backend switch | Platform | PLANNED | lib/supabase | Anon key only; RLS authority | n/a | — |
| F-057 | Automated tests: unit (vitest), E2E (Playwright), responsive matrix, a11y (axe), SQL | DevOps | PLANNED | tests/, supabase/tests | — | axe checks | — |
| F-058 | CI/CD GitHub Actions (lint, typecheck, unit, build, e2e, sql) + Vercel deployment | DevOps | PLANNED | .github/workflows | Secrets in GitHub only | — | — |
| F-059 | Health endpoint `/api/health` + metadata/PWA manifest | DevOps | PLANNED | app/api/health | No sensitive info | — | — |
| F-060 | Project documentation set (23 docs) + AGENTS.md + handoff | Team | PLANNED | docs/ | — | — | — |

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

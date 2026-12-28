# HOSTELOS — System Architecture

## 1. High-level view

```
┌────────────────────────────────────────────────────────────────────────────┐
│                            Next.js 16 App (Vercel)                         │
│  App Router · React 19 · TypeScript · Tailwind v4 · Radix · Recharts       │
│                                                                            │
│  Route groups                                                              │
│   / (landing)   /login   /owner/*   /warden/*   /student/*   /api/health   │
│                                                                            │
│  Presentation components  ──►  React providers (Session, Data, Prefs, I18n)│
│                                        │                                   │
│  ┌─────────────────────────────────────▼────────────────────────────────┐  │
│  │ Domain layer (src/lib/domain — pure TS, no React/DOM)                │  │
│  │  types · workflow state machine · policies (RBAC + hostel scope)     │  │
│  │  zod validators · time/timezone · analytics/reports · CSV            │  │
│  └───────────────┬───────────────────────────────────┬──────────────────┘  │
│                  │                                   │                     │
│  ┌───────────────▼─────────────────┐   ┌─────────────▼─────────────────┐   │
│  │ Demo adapter (src/lib/data)     │   │ Supabase adapter              │   │
│  │ seed(now) + pure command reducers│   │ (src/lib/supabase)            │   │
│  │ + localStorage store (v1)       │   │ auth + select queries + RPCs  │   │
│  └─────────────────────────────────┘   └─────────────┬─────────────────┘   │
└──────────────────────────────────────────────────────┼─────────────────────┘
                                                       │ HTTPS (anon key + JWT)
                              ┌────────────────────────▼─────────────────────┐
                              │                 Supabase                     │
                              │  Auth (email/password, later SSO)            │
                              │  PostgreSQL 15+ — RLS on every table         │
                              │  Security-definer RPCs (all workflow writes) │
                              │  Append-only triggers (events, audit)        │
                              │  Storage (private evidence bucket — Phase 3) │
                              │  Realtime (Phase 3)                          │
                              └──────────────────────────────────────────────┘
```

**Backend selection:** `NEXT_PUBLIC_DATA_BACKEND` = `demo` (default) or
`supabase`. Demo mode is a first-class Phase 1 prototype backend with a visible
`DEMO DATA` marker; Supabase mode uses real Auth, RLS and RPCs.

## 2. Module boundaries

| Layer | Location | Rules |
| --- | --- | --- |
| Presentation | `src/app`, `src/components` | No business rules beyond UX guards; never trusted for authorization. |
| State/providers | `src/components/providers` | Session, preferences (i18n/a11y), data store, toast/live region. |
| Domain | `src/lib/domain` | Pure, deterministic, unit-tested. Single source of workflow + policy truth mirrored in SQL. |
| Demo data | `src/lib/data` | `seed.ts` (deterministic PRNG + relative timestamps), `commands.ts` (pure reducers over `DemoDb`), `store.ts` (localStorage + subscription). |
| Supabase | `src/lib/supabase` | `client.ts`, `backend.ts` (snapshot loader + RPC command map), `config.ts`. |
| i18n | `src/i18n` | Typed dictionaries en/te/hi, `translate()`, no runtime library. |
| Database | `supabase/migrations` | Versioned SQL: schema → functions → RLS → seed-free. Tests in `supabase/tests`. |
| Tests | `tests/e2e`, `src/**/__tests__`, `supabase/tests` | Playwright, vitest, SQL. |
| CI/CD | `.github/workflows/ci.yml`, `vercel.json` | Lint, typecheck, unit, build, E2E, SQL. |

## 3. Workflow command pipeline

```
 UI event (e.g. Approve tap + confirm)
   │
   ├─► build command {type:'request.approve', actor, requestId, expectedVersion, note}
   │
   ├─► DATA BACKEND
   │     Demo:     applyCommand(db, command, now) → {ok, db, result} | DomainError
   │     Supabase: supabase.rpc('decide_exit_request', {...}) → row | error
   │
   ├─► (server-side) RLS + RPC:
   │      auth.uid() → profile → role / warden hostel assignment
   │      SELECT … FOR UPDATE; validate state + version + actor
   │      UPDATE request state/version, INSERT audit, INSERT notification,
   │      INSERT movement event (when verification)
   │
   └─► UI refreshes snapshot (demo: store subscription; Supabase: refetch /
         realtime later) and shows success/conflict from authoritative result.
```

All commands carry `expectedVersion` for request mutations. Errors are typed:
`FORBIDDEN`, `INVALID_TRANSITION`, `VERSION_CONFLICT`,
`DUPLICATE_ACTIVE_REQUEST`, `VALIDATION`, `NOT_FOUND`, `NOT_AUTHENTICATED`.

## 4. State machine (canonical)

Defined in `src/lib/domain/workflow.ts` and mirrored in SQL RPCs.

| State | Category | Terminal? |
| --- | --- | --- |
| DRAFT | pre-submission | no |
| PENDING | awaiting warden | no |
| NEEDS_CLARIFICATION | awaiting student | no |
| APPROVED | permission granted, not left | no |
| EXIT_VERIFIED | physically outside | no |
| RETURN_PENDING | student says returned, awaiting warden | no |
| OVERDUE | outside past expected return | no |
| RETURNED | verified returned | **yes** |
| REJECTED | warden declined | **yes** |
| CANCELLED | student cancelled before exit | **yes** |

Active states (max 1 per student, partial unique index):
`DRAFT, PENDING, NEEDS_CLARIFICATION, APPROVED, EXIT_VERIFIED,
RETURN_PENDING, OVERDUE`.

## 5. Data model summary

Core tables (full columns/constraints/indexes in `DATABASE_SCHEMA.md` and
`supabase/migrations`):

`institutions`, `campuses`, `departments`, `profiles`, `user_preferences`,
`hostels`, `hostel_buildings`, `hostel_floors`, `hostel_rooms`, `wardens`,
`hostel_wardens`, `students`, `student_guardians`, `exit_requests`,
`movement_events`, `notifications`, `hostel_announcements`, `visitor_records`,
`complaints`, `maintenance_requests`, `administrative_audit_logs`,
`correction_requests`, `system_settings`, `institution_holidays`.

All timestamps `timestamptz` (UTC); display in institution timezone
(`institutions.timezone`, default `Asia/Kolkata`). IDs `uuid` with
`gen_random_uuid()`.

## 6. Authentication & sessions

- **Demo:** quick role sign-in (no real credential check; clearly labelled).
  Session stored in `localStorage` (`hostelos.demo.session.v1`). Guards in role
  layouts verify role + active status.
- **Supabase:** email/password via Supabase Auth; JWT carries `sub` =
  `profiles.id`; RLS uses `auth.uid()`. Client uses anon key only. Future SSO
  plugs into Supabase Auth without schema change.
- **Warden deactivation:** RLS helper `private.is_active_user()` checks
  `profiles.status = 'active'`; deactivated accounts lose read/write access
  immediately even with an unexpired JWT.
- **Route protection:** server-side RLS is authoritative; `proxy.ts`
  (Next 16 middleware) refreshes Supabase sessions when configured.

## 7. Authorization model

- Role permissions enumerated in `AUTHORIZATION_MATRIX.md`.
- RLS helper functions in `private` schema (not exposed via API):
  `current_role()`, `is_super_admin()`, `current_warden_id()`,
  `is_warden_for_hostel(hostel_id)`, `current_student_id()`,
  `is_student_owner(student_id)`, `is_active_user()`.
- Workflow writes happen **only** through security-definer RPCs; direct
  INSERT/UPDATE/DELETE on `exit_requests`, `movement_events`,
  `administrative_audit_logs` is revoked from `authenticated`.
- Reference/administration tables use RLS policies (super admin write; scoped
  read) with column/immutability guards where needed.

## 8. Notifications

In-app notifications are rows (`notifications`) with recipient profile id,
type, title, body, optional link, `read_at`. Domain command handlers create
them transactionally with the state change (demo: same reducer; SQL: inside
RPC). Delivery adapters (email/SMS/WhatsApp/web push) are Phase 3/4 seams: an
outbox pattern can consume `notifications` rows.

## 9. Overdue detection

- Demo: `sweepOverdue(db, now)` runs on provider mount and on an interval;
  flips `EXIT_VERIFIED → OVERDUE` when `expectedReturnAt < now`, appends
  `OVERDUE_FLAGGED` event + audit + notifications. Idempotent.
- Production: `select public.sweep_overdue();` via pg_cron / Vercel cron and
  lazily before dashboard reads. `sweep_overdue` only touches eligible rows
  and records the system actor.

## 10. Reports & analytics

Pure functions in `src/lib/domain/analytics.ts` compute KPIs, hostel and
department comparisons, reason distribution, approval/rejection rates, average
approval time, late-return ratio, occupancy, daily trend series from the
snapshot (institution timezone boundaries). `reports.ts` builds daily/weekly/
monthly report rows; `csv.ts` serialises with RFC 4180 escaping. PDF export is
the browser print view of a print-styled report (no server PDF dependency).

## 11. Voice & accessibility runtime

- `src/lib/voice/speech.ts`: capability detection, typed wrappers around
  `SpeechRecognition` and `speechSynthesis`, no-op fallbacks.
- `src/lib/voice/assistant.ts`: deterministic intent parser (pure, unit
  tested) mapping en/te/hi phrases to intents `{kind, studentName?, isMutation,
  response}`. Mutating intents only pre-fill a confirmation sheet.
- Audio feedback: WebAudio oscillator beep (opt-in).
- Preferences applied as `data-*` attributes on `<html>`; CSS tokens respond.

## 12. Deployment architecture

| Environment | Frontend | Data |
| --- | --- | --- |
| Local dev | `next dev` (`localhost:3000`) | Demo localStorage by default; Supabase optional |
| Preview (per PR) | Vercel preview deployment | Demo mode (or staging Supabase project with seeded non-production data) |
| Production | Vercel production (`main`) | Supabase production project + env vars; migration applied via Supabase CLI with approval |

Secrets: `NEXT_PUBLIC_SUPABASE_URL` + `NEXT_PUBLIC_SUPABASE_ANON_KEY` are
public-by-design (RLS-protected); service-role key only in CI/migration
contexts, never in the client bundle. GitHub Actions holds Vercel/Supabase
tokens as repository secrets. See `DEPLOYMENT_GUIDE.md`.

## 13. Extension seams (future integrations)

- **SIS/ERP:** `students` keyed by `roll_no`; import adapter + `external_id`
  reserved. 
- **RFID/access control:** `movement_events.metadata` can carry `source:
  'rfid'` + device id; events still inserted via a server-side definer
  function/service role, never client.
- **Biometrics:** explicitly excluded until legal/privacy/security review (no
  schema or API surface).
- **Native apps:** same Supabase Auth + RPC contract; no web-only logic.
- **Identity providers:** Supabase Auth SSO/SAML.
- **Multi-institution:** `institutions` root table; policies can later scope
  super admins by institution id.

## 14. Key architecture decisions

See `DECISIONS.md` (D-001…D-020). Notable: single Next.js app with route groups
per experience; demo backend explicit + swappable; SQL RPCs as the only write
path; append-only history; deterministic voice intents; custom typed i18n
dictionary; CSS-first Tailwind v4 tokens.

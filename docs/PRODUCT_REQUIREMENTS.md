# HOSTELOS — Product Requirements Document (Phase 0 baseline)

Status: **Blueprint** · Version 1.0 · Owner: Product / Principal Architecture
Related: `PRODUCT_VISION.md`, `FEATURE_REGISTRY.md`, `FEATURE_ROADMAP.md`,
`USER_JOURNEYS.md`, `AUTHORIZATION_MATRIX.md`, `DATABASE_SCHEMA.md`.

Requirement IDs are stable and referenced by the Feature Registry and tests.
`MUST` = release-blocking for MVP, `SHOULD` = important institutional
requirement, `MAY` = advanced/future.

---

## 1. Actors and access model

| Actor | Definition | Scope |
| --- | --- | --- |
| **Student** | Resident with an active student record and linked profile | Own records only |
| **Warden** | Staff account linked to one or more hostels via `hostel_wardens` | Assigned hostels only |
| **Super Admin (Owner)** | Institution-wide administrator | All hostels/campuses of the institution; configuration + audit |
| **System** | Time-based and derived behaviours (overdue sweep, reminders) | No human identity; logged as system |

Requirements:
- **PR-ACC-01 (MUST)** Every request is authenticated; all reads and writes are
  scoped by role using server-side authorisation (RLS + security-definer RPCs)
  and mirrored by the domain policy layer in demo mode.
- **PR-ACC-02 (MUST)** A warden never reads or mutates data of an unassigned
  hostel. A student never reads another student's data. Deactivated accounts
  lose access immediately.
- **PR-ACC-03 (MUST)** Unauthorised attempts return a clear error and are
  auditable (no silent data leakage, no existence leaks for other students'
  request IDs).

## 2. Exit request & movement workflow (core)

### 2.1 States and transitions

States: `DRAFT`, `PENDING`, `NEEDS_CLARIFICATION`, `APPROVED`, `REJECTED`,
`CANCELLED`, `EXIT_VERIFIED`, `RETURN_PENDING`, `RETURNED`, `OVERDUE`.

| From | To | Action | Actor | Requirements |
| --- | --- | --- | --- | --- |
| — | DRAFT | save draft (optional) | student (self) | PR-WF-01 |
| DRAFT | PENDING | submit | student (self) | destination, category, reasonText, expectedReturnAt future |
| PENDING | APPROVED | approve (+ optional note) | assigned warden | PR-WF-02, version check |
| PENDING | REJECTED | reject (reason required) | assigned warden | version check |
| PENDING | NEEDS_CLARIFICATION | request clarification (note required) | assigned warden | version check |
| NEEDS_CLARIFICATION | PENDING | resubmit with edits | student (self) | version check |
| PENDING / NEEDS_CLARIFICATION / APPROVED / DRAFT | CANCELLED | cancel (+ optional reason) | student (self) | not after physical exit |
| APPROVED | EXIT_VERIFIED | **Confirm Student Went Outside** | assigned warden | creates append-only `EXIT_VERIFIED` movement event |
| EXIT_VERIFIED | OVERDUE | system sweep when `now() > expected_return_at` | system | creates `OVERDUE_FLAGGED` event |
| EXIT_VERIFIED / OVERDUE | RETURN_PENDING | student confirms "I have returned" | student (self) | creates `RETURN_CONFIRMED` movement event; does **not** mark returned |
| RETURN_PENDING / EXIT_VERIFIED / OVERDUE | RETURNED | **Confirm Student Returned** | assigned warden | creates append-only `RETURN_VERIFIED` event; closes movement |
| REJECTED / RETURNED / CANCELLED | — | terminal | — | no outgoing transitions |

- **PR-WF-01 (MUST)** Required fields: destination (1–200 chars), reason
  category (`medical | personal | family | shopping | academic | official |
  other`), free-text explanation (3–1000 chars; required when category `other`
  or always required as short explanation — see D-014), expected return
  (date + time interpreted in institution timezone, must be in the future at
  submit), optional notes (≤ 500), optional photo evidence flag.
- **PR-WF-02 (MUST)** Any transition not in the table is rejected by the domain
  layer and by the SQL RPC (`INVALID_TRANSITION`).
- **PR-WF-03 (MUST)** Approval never implies exit. Only a warden's physical
  verification moves to `EXIT_VERIFIED`. A student's return confirmation never
  moves directly to `RETURNED`.
- **PR-WF-04 (MUST)** A student may have at most **one active request**
  (`DRAFT`–`OVERDUE`). Duplicate submission returns
  `DUPLICATE_ACTIVE_REQUEST` in UI and domain; SQL enforces a partial unique
  index.
- **PR-WF-05 (MUST)** Concurrency: every mutating command carries the
  request's `version`; mismatched version or already-transitioned state returns
  `VERSION_CONFLICT` (UI explains "This request changed — refresh"). SQL uses
  `SELECT … FOR UPDATE` inside the RPC.
- **PR-WF-06 (MUST)** Emergency requests (`isEmergency=true`) are allowed with
  a mandatory explanation and are visibly flagged to wardens ("Emergency") and
  owner alerts, but still require approval and physical verification (unless
  institutional policy enables auto-approve — open decision O-03).
- **PR-WF-07 (MUST)** Every state transition writes one `administrative_audit_logs`
  row (actor, action, entity, before/after state, timestamp, metadata).
  Verification transitions also append `movement_events` rows that can never
  be updated or deleted (DB trigger + revoked privileges).
- **PR-WF-08 (SHOULD)** Overdue sweep runs on load and at least every 30 s in
  the client demo; in production a scheduled job (`pg_cron` or Vercel cron
  calling `sweep_overdue`) plus lazy sweep on read. Sweep is idempotent.
- **PR-WF-09 (SHOULD)** Early returns use the same path (system records
  `earlyReturn=true` in event metadata). Late returns preserve `overdue` flag
  on the request (`overdue_flagged_at`) after `RETURNED`.
- **PR-WF-10 (MUST)** Notifications: request submitted → wardens of hostel;
  approved/rejected/clarification → student; exit verified → student +
  super_admin alert feed; return confirmed → wardens; returned → student;
  overdue → wardens + super_admin. Notification `read_at` is per-recipient.

### 2.2 Physical verification UX

- **PR-VER-01 (MUST)** Warden sees two unambiguous separate actions:
  "Confirm Student Went Outside" (visible on `APPROVED` requests) and "Confirm
  Student Returned" (visible on `EXIT_VERIFIED`, `OVERDUE` and `RETURN_PENDING`).
- **PR-VER-02 (MUST)** Each verification shows a confirmation step with
  student name, room, request context and timestamp; double-tap/submit cannot
  create duplicate events (idempotent guard + version check).
- **PR-VER-03 (MUST)** Verification failures (conflict, forbidden, network)
  are surfaced in plain language and never optimistically shown as success.

## 3. Warden experience

- **PR-WAR-01 (MUST)** Easy Mode is the default for warden accounts
  (`preferences.easyMode = true`). Mode can be switched in settings; choice
  persists.
- **PR-WAR-02 (MUST)** Easy Mode home contains exactly four primary actions:
  1. **Students Going Out** — pending approvals + approved students awaiting
     departure verification.
  2. **Students Coming Back** — students outside (expected back / late) with
     "Confirm Student Returned", plus return confirmations awaiting
     verification.
  3. **Students Currently Outside** — live list, overdue first, search.
  4. **Help / Voice Assistant** — tutorials, voice help, language/settings.
  Each card has an icon, ≥ 20px label, live count badges, ≥ 64px target height.
- **PR-WAR-03 (MUST)** Easy Mode typography ≥ 18px base (large-text mode ≥
  22px), no data tables, visible focus, high-contrast palette (AA), minimal
  navigation (no sidebar), consistent header with language pill, settings and
  demo badge.
- **PR-WAR-04 (MUST)** Pending approval card shows student name, room, reason
  category (icon + localized label), destination, requested time, expected
  return, emergency marker; actions: **Approve**, **Reject**, **Ask a
  question** (clarification), **Read aloud**.
- **PR-WAR-05 (MUST)** First visit to Going Out shows a 4-step illustrated
  tutorial (where pending requests are, how to view the reason, approve/reject,
  physical departure verification). Replayable any time from the screen and
  from Help. Step progress stored per user (`tutorialsSeen`).
- **PR-WAR-06 (MUST)** Voice guidance (TTS) reads button labels/requests in
  the selected language when the toggle is on and the browser supports
  speechSynthesis; otherwise silently degrades with a visible note.
- **PR-WAR-07 (MUST)** Warden Advanced Mode (optional) provides: overview
  KPIs, requests table with filters, currently-outside list, expected-return
  and overdue lists, student search + profile + movement history, daily report
  with CSV export, notifications, help/settings.
- **PR-WAR-08 (MUST)** Warden actions are limited to assigned hostels; the
  assignment is shown in the header.

## 4. Voice assistant & speech input

- **PR-VOI-01 (MUST)** Voice is optional. No feature requires microphone or
  speech support; everything is reachable by touch/typing.
- **PR-VOI-02 (SHOULD)** Student request form supports speech-to-text for
  reason/destination/notes using browser Web Speech API (`SpeechRecognition`),
  with language matching `te-IN`, `hi-IN`, `en-IN`. While listening show
  recording state; transcript inserts as *editable* text; never auto-submit;
  raw audio is not uploaded or retained. Unsupported browser / denied
  microphone → inline notice + manual typing remains.
- **PR-VOI-03 (MUST)** Warden assistant accepts typed or spoken commands
  (deterministic parser, English/Telugu/Hindi keywords): show pending requests,
  show students outside, find student <name>, read this request, confirm
  student returned, explain this button / help. It always displays the
  interpreted command ("I understood: …") before acting; navigation/reading
  may proceed after display, but **state-changing** commands only navigate to
  the relevant screen with the student highlighted and require an explicit
  on-screen confirmation tap (never voice-only).
- **PR-VOI-04 (MUST)** No LLM may execute privileged database operations.
  Assistant code path has no write access; it produces intents only.

## 5. Student application

- **PR-STU-01 (MUST)** Mobile-first (bottom navigation: Home, New Request,
  History, Alerts, Profile), responsive up to desktop, safe-area aware, 16px+
  inputs on mobile, touch targets ≥ 44px.
- **PR-STU-02 (MUST)** Home shows current status (Inside / Request pending /
  Approved / Outside / Late / Return to verify), active request tracker, and
  a primary "Request Exit" action; duplicate active request disables creation
  with explanation.
- **PR-STU-03 (MUST)** New request form: reason category chips, explanation
  (text/voice), destination (text/voice), expected return date + time with
  quick presets, notes (text/voice), optional photo evidence, emergency toggle
  with required explanation; validates all rules client-side and shows server
  errors inline. Supports save draft and submit.
- **PR-STU-04 (MUST)** Optional photo evidence: camera only after explicit
  user action + browser permission; preview + retake + remove + skip; purpose
  explained ("helps the warden see supporting proof, e.g. appointment slip;
  never used for face recognition"); non-biometric alternative (no photo).
  Demo mode never uploads; image kept in memory/session only.
- **PR-STU-05 (MUST)** Request detail shows state timeline with timestamps in
  institution timezone, warden notes, expected return, overdue banner, valid
  actions: submit (draft), cancel (where allowed), edit & resubmit (needs
  clarification), confirm return (only when `EXIT_VERIFIED` or `OVERDUE`),
  read-only once `RETURNED`/`REJECTED`/`CANCELLED`.
- **PR-STU-06 (MUST)** Students can never edit past movement records; record
  correction is requested through `correction_requests` with reason.
- **PR-STU-07 (SHOULD)** Emergency / help reporting: student can raise an
  emergency assistance notification to wardens (no location tracking; optional
  text note) and see emergency guidance.
- **PR-STU-08 (MUST)** Notification list with unread badge; mark read.
- **PR-STU-09 (MUST)** Language switch and accessibility preferences (large
  text, high contrast, reduced motion) available in Profile and persisted.

## 6. Owner (Super Admin) console

- **PR-OWN-01 (MUST)** Overview KPIs computed from live data: total students,
  hostels, occupied rooms, wardens, currently inside, currently outside,
  pending requests, overdue returns, today's departures, today's returns,
  occupancy %, hostel-wise activity table, alerts (overdue, pending beyond
  SLA, unverified exits, data quality).
- **PR-OWN-02 (MUST)** Hostel management: list, create, edit (name, code,
  type, capacity, campus), archive/unarchive (no hard delete), buildings /
  floors / rooms view, occupancy, warden assignment.
- **PR-OWN-03 (MUST)** Student management: searchable directory with filters
  (hostel, department, year, status), student profile with movement history,
  room assignment, account status, create student (demo), correction requests.
  Guardian contact shown only to super admin (institutional authorisation).
- **PR-OWN-04 (MUST)** Warden management: list with workload (pending,
  outside, verified today), create, assign hostels, activate/deactivate,
  reset access (audited), training completion flag, activity summary.
- **PR-OWN-05 (MUST)** Movement monitoring: live list of outside students,
  active requests, expected returns, overdue, historical search, activity
  timeline. Read-only: history is append-only.
- **PR-OWN-06 (MUST)** Analytics: movement trend, hostel comparison,
  department comparison, departure reason distribution, approval/rejection
  rate, average approval time, late-return trend, occupancy. Range selector
  (7/30/90 days). Charts include text summaries/accessible tables.
- **PR-OWN-07 (MUST)** Reports: generate daily / weekly / monthly institutional
  report from real data; export CSV; print/PDF via print view. Report reflects
  the selected period and timezone.
- **PR-OWN-08 (MUST)** Correction workflow: list correction requests; owner
  approves/rejects with note; approval applies only allowed overlay fields
  (destination, reason text, expected return, notes) and writes audit; state
  and events never change. Warden can raise correction for assigned hostel;
  student can raise for own request.
- **PR-OWN-09 (MUST)** Audit log: searchable/filterable append-only table
  (actor, action, entity, time), login history view; no edit/delete controls.
- **PR-OWN-10 (MUST)** Settings: institution profile, academic year,
  departments, holidays, return policy (grace minutes, max active requests,
  emergency policy), notification rules, retention display. Changes audited.
- **PR-OWN-11 (MUST)** Owner cannot edit or delete movement events, approvals
  or audit entries; UI offers no such action.

## 7. Multilingual, accessibility, theming

- **PR-I18N-01 (MUST)** Languages: English (`en`), Telugu (`te`), Hindi (`hi`).
  Prominent selector on login and inside every experience; per-user choice
  persisted. `<html lang>` updates.
- **PR-A11Y-01 (MUST)** Accessibility settings: large text, high contrast,
  reduced motion, voice guidance toggle, audio feedback, Easy/Standard mode
  (warden), language. Persisted per user across sessions.
- **PR-A11Y-02 (MUST)** WCAG 2.2 AA target for critical journeys: semantic
  landmarks, labelled controls, visible focus rings, keyboard operable
  dialogs/bottom sheets, ESC to close, ≥ 4.5:1 text contrast, ≥ 44×44px touch
  targets, no horizontal overflow at 320px, respects `prefers-reduced-motion`
  and the in-app reduced-motion toggle.
- **PR-A11Y-03 (SHOULD)** Screen-reader live regions announce action results
  (approval done, return verified) and voice listening state.

## 8. Privacy, security, data protection

- **PR-SEC-01 (MUST)** Role-based access control, server-side authorisation,
  RLS on every table, security-definer RPCs for all workflow mutations.
- **PR-SEC-02 (MUST)** Input validation at every boundary (zod + SQL
  constraints); parameterised queries only.
- **PR-SEC-03 (MUST)** Append-only `movement_events`, `administrative_audit_logs`;
  audit insert only through trusted functions; trigger blocks UPDATE/DELETE.
- **PR-SEC-04 (MUST)** Rate limiting seam for auth and request submission
  (documented; Supabase Auth rate limits + app-level cooldown in production).
- **PR-SEC-05 (MUST)** No secrets in the client or repository; only anon key +
  RLS on the client; service-role key server-only.
- **PR-PRI-01 (MUST)** Collect minimum data: no continuous GPS, no face
  recognition, no biometrics, no covert capture, no raw audio retention.
- **PR-PRI-02 (MUST)** Student photos (when enabled in production) go to a
  private bucket with signed URLs, MIME/size checks, retention policy.
- **PR-PRI-03 (MUST)** Document institution responsibilities under India's
  Digital Personal Data Protection Act (notice, consent, purpose limitation,
  retention, grievance/access/correction). Draft in `PRIVACY_POLICY_DRAFT.md`.
- **PR-PRI-04 (MUST NOT)** Never derive automated accusations, risk scores or
  disciplinary conclusions from movement data. Overdue is a factual flag.

## 9. Advanced / planned capabilities (Phase 3+)

Documented in `FEATURE_ROADMAP.md`: visitor/guest register, parent visit
records, complaints, maintenance, lost & found, announcements UI, group/event
exits, recurring permissions, CSV student import, custom notification rules
(Email/SMS/WhatsApp/Web Push), realtime channels, CSV/PDF jobs, ERP/SIS/RFID
integrations, native apps, SSO. Each has schema or extension seams planned so
none blocks the core product.

## 10. Non-functional requirements

- **NFR-01 Performance:** dashboard first interactive < 2.5s on mid-range
  mobile over 4G in production; demo store operations < 50ms for 150
  students / 60 requests.
- **NFR-02 Reliability:** workflow mutations transactional and idempotent under
  retry; optimistic version checks; clear error messages.
- **NFR-03 Responsiveness:** usable at 320, 360, 375, 390, 412, 430, 768,
  1024, 1440 px with zero horizontal overflow.
- **NFR-04 Browser support:** current Chrome/Android Chrome, Safari/iOS Safari,
  Firefox, Edge. Voice features degrade gracefully.
- **NFR-05 Observability:** `/api/health`; audit log as business observability;
  error monitoring seam documented.
- **NFR-06 Maintainability:** modular layers (presentation / domain / data /
  auth / notifications / reporting); no monolith component; typed boundaries.
- **NFR-07 Testability:** domain logic pure and unit-tested; SQL tested against
  Postgres 17; critical UI journeys E2E tested.

## 11. Open product decisions (must be confirmed by partner institution)

| ID | Question | Current handling |
| --- | --- | --- |
| O-01 | Is free-text explanation mandatory for every category or only "Other"? | Mandatory (PR-WF-01) — safer for wardens; configurable later |
| O-02 | Maximum exit duration / curfew rules / who may approve after curfew | Not hard-coded; expected return validated by warden |
| O-03 | Emergency exits: allow auto-approval or warden-only? | Warden approval required, flagged emergency |
| O-04 | Can wardens approve their own hostel's requests from any device off-campus? | Yes (no location restriction) |
| O-05 | Guardian consent & notification channel (SMS/WhatsApp/email) | Contact stored; notifications shown in-app only in MVP |
| O-06 | Whether students may attach photos and where stored | Optional; demo keeps in memory; production private bucket |
| O-07 | Retention duration for movement records (years) | Default 1095 days in settings; institution confirms |
| O-08 | Whether historical data is migrated from paper registers | Out of scope for MVP |
| O-09 | Whether staff (non-warden) roles need read-only access | Not in MVP; role table is extensible |
| O-10 | Legal review of Telugu/Hindi translations and privacy notice | Required before production; flagged in docs |

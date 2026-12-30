# HOSTELOS — API Documentation

HOSTELOS exposes two API surfaces:

1. **Demo backend (client-side, default):** a typed command/query layer in
   `src/lib/data/commands.ts` (pure reducers over `DemoDb`) consumed through
   `src/lib/data/store.ts`. Used when `NEXT_PUBLIC_DATA_BACKEND=demo`.
2. **Neon backend (production):** server-side Next.js route handlers
   (`src/app/api/*`) using a pooled `pg` client (`src/lib/db/client.ts`) with
   own scrypt auth + `hostelos_session` cookie, executing PostgreSQL
   RLS/SECURITY DEFINER RPCs in `db/migrations/` through
   `withUserContext` / `withServiceRoleContext`. The historical Supabase
   sections below are retained for RPC/RLS semantics; live deployment uses Neon.

## 0. HTTP route overview

| Route | Methods | Auth | Purpose |
| --- | --- | --- | --- |
| `/api/health` | GET | public | readiness + bounded DB probe (503 when DB unavailable) |
| `/api/auth/login` | POST | public | sign in, sets session cookie (rate-limited) |
| `/api/auth/logout` | POST | session | clear session |
| `/api/state` | GET | session | role-scoped app snapshot |
| `/api/command` | POST | session | command dispatch through RPCs (rate-limited) |
| `/api/exit-requests/mates` | GET | student session | search same-hostel eligible companions for group exit (rate-limited) |
| `/api/issues` | GET/POST/PATCH | public POST; owner GET/PATCH | report submission (with optional annotated screenshot) + owner inbox/triage |
| `/api/issues/status` | GET/POST | public | public-safe status lookup + post-resolution follow-up (rate-limited) |
| `/api/issues/screenshot` | DELETE | owner | delete screenshot after resolution/closure (rate-limited) |
| `/api/updates` | GET/POST/DELETE | public GET; owner writes | website updates changelog |
| `/api/v1/integration/*` | GET | integration key | read-only ERP/SIS exports |

Static/PWA assets served from `public/` and Next metadata: `/manifest.webmanifest`,
`/sw.js` (`Cache-Control: no-cache, no-store, must-revalidate`,
`Service-Worker-Allowed: /`), `/offline.html`, `/icons/*`.

## 1. Common conventions

- **Auth:** Supabase JWT (anon key + user session) in `Authorization: Bearer`
  header; `auth.uid()` resolves to `profiles.id`.
- **Time:** all timestamps are ISO-8601 UTC (`timestamptz`); clients render in
  `institutions.timezone` (default `Asia/Kolkata`).
- **Errors:** RPCs raise SQLSTATE `P0001` with a stable machine-readable
  message prefix:

| Code | Meaning | UI behaviour |
| --- | --- | --- |
| `FORBIDDEN` | actor lacks permission for this resource/transition | "You don't have permission" |
| `INVALID_TRANSITION` | state does not allow this action | Refresh sheet, show current state |
| `VERSION_CONFLICT` | request changed since it was loaded | "This request was just updated" + refresh |
| `DUPLICATE_ACTIVE_REQUEST` | student already has an active request | Link to active request |
| `VALIDATION: <field>` | invalid/missing field | Inline field error |
| `NOT_AUTHENTICATED` | no valid active profile | Redirect to `/login` |
| `NOT_FOUND` | missing or out of scope | Generic not-found (no existence leak) |

Demo layer throws `DomainError` with the same `code` values.

## 2. Route handler

### `GET /api/health`
Returns `200 {"status":"ok","service":"hostelos","time":"<iso>","backend":"demo|supabase"}`.
No secrets. Used by uptime checks and deployment validation.

## 3. Supabase RPC reference

All functions are `security definer`, `set search_path = ''`, granted to
`authenticated` only. `p_expected_version` is mandatory for transitions.

### 3.1 `submit_exit_request`
```
submit_exit_request(
  p_destination text,
  p_reason_category reason_category,   -- medical|personal|family|shopping|academic|official|other
  p_reason_text text,
  p_expected_return_at timestamptz,
  p_notes text default null,
  p_has_photo boolean default false,
  p_notes_private text default null,   -- reserved; unused
  p_is_emergency boolean default false
) returns exit_requests
```
Student only. Validates: destination 1–200, reason_text 3–1000, category valid,
`expected_return_at > now()`, notes ≤ 500, emergency requires explanation. On
success: row `PENDING`, version 1, `submitted_at = now()`; audit
`request.submit`; notification to every active warden of `student.hostel_id`
(title "New exit request: <name>"). Unique violation on the active index →
`DUPLICATE_ACTIVE_REQUEST`.

### 3.2 `save_exit_draft` (same fields, `returns exit_requests`)
Creates or updates the student's single DRAFT (destination may be empty in
draft). Audit `request.save_draft`.

### 3.3 `resubmit_exit_request`
```
resubmit_exit_request(p_request_id uuid, p_expected_version int,
  p_destination text, p_reason_category reason_category, p_reason_text text,
  p_expected_return_at timestamptz, p_notes text default null,
  p_has_photo boolean default false, p_is_emergency boolean default false)
returns exit_requests
```
Student owner only; `NEEDS_CLARIFICATION → PENDING`; fields updated, version+1;
audit `request.resubmit`; notify wardens.

### 3.4 `cancel_exit_request`
`cancel_exit_request(p_request_id uuid, p_expected_version int, p_reason text default null)`
Student owner; allowed from `DRAFT`, `PENDING`, `NEEDS_CLARIFICATION`,
`APPROVED`; → `CANCELLED` with `cancelled_at`, `cancel_reason`; audit
`request.cancel`; notify wardens.

### 3.5 `decide_exit_request`
`decide_exit_request(p_request_id uuid, p_expected_version int, p_decision text, p_note text default null)`
Warden assigned to the request's hostel, active. `p_decision ∈
'approve' | 'reject' | 'clarify'`.
- approve → `APPROVED`, `decided_by`, `decided_at`, optional note.
- reject → `REJECTED`, note **required** (≥ 3 chars).
- clarify → `NEEDS_CLARIFICATION`, note **required**; sets
  `clarification_requested_at`.
Audit `request.approve|reject|clarify`; notify student with note. Returns row.

### 3.6 `verify_exit`
`verify_exit(p_request_id uuid, p_expected_version int)`
Assigned active warden; `APPROVED → EXIT_VERIFIED`; sets `exited_at = now()`,
`exited_verified_by`; inserts `movement_events(EXIT_VERIFIED)`; audit
`movement.verify_exit`; notification "You have left the hostel — expected back
by …" to student; alert notification to super admins. Returns row.

### 3.7 `confirm_return`
`confirm_return(p_request_id uuid, p_expected_version int)`
Owner student; `EXIT_VERIFIED | OVERDUE → RETURN_PENDING`; sets
`return_confirmed_at`; inserts `movement_events(RETURN_CONFIRMED,
metadata.lateReturn = previous state = 'OVERDUE')`; audit
`request.confirm_return`; notify wardens "Arjun says he has returned — confirm
at gate". **Never** sets `RETURNED`.

### 3.8 `verify_return`
`verify_return(p_request_id uuid, p_expected_version int)`
Assigned active warden; from `RETURN_PENDING | EXIT_VERIFIED | OVERDUE` →
`RETURNED`; sets `returned_at = now()`, `return_verified_by`; event
`RETURN_VERIFIED` with metadata `earlyReturn = (now() < expected_return_at)`,
`lateReturn = (state = 'OVERDUE' or overdue_flagged_at is not null)`; audit
`movement.verify_return`; notify student "Your return has been verified".
Returns row.

### 3.9 `sweep_overdue`
`sweep_overdue() returns integer`
Moves all `EXIT_VERIFIED` rows with `expected_return_at < now()` to `OVERDUE`
(`overdue_flagged_at = now()`, version+1); each gets `OVERDUE_FLAGGED` event
(actor null/system), audit `system.overdue_sweep`, notifications to wardens of
hostel + super admins. Idempotent. Intended for `pg_cron`/Vercel cron and lazy
client call.

### 3.10 Corrections
- `request_correction(p_request_id uuid, p_reason text, p_proposed_changes jsonb)`
  — owner student, assigned warden, or super admin. Allow-listed keys only
  (`destination`, `reason_text`, `expected_return_at`, `notes`); reason 10–1000
  chars. Inserts `pending` correction + audit `correction.request`.
- `review_correction(p_correction_id uuid, p_approve boolean, p_note text)`
  — super admin only. Sets status `approved|rejected`, `reviewed_by`,
  `reviewed_at`, `review_note`; if approved, merges allow-listed keys into
  `exit_requests.corrected_fields` (never touches state, timestamps, events,
  or original historical values); audit `correction.approve|reject`.

### 3.11 Administration (via RLS direct writes for super admin, audited)

| Operation | Mechanism | Audit action |
| --- | --- | --- |
| Create/update/archive hostel | `INSERT/UPDATE hostels` (super admin policy) | trigger `admin_audit_trigger` or RPC wrapper writes audit |
| Buildings/floors/rooms | direct super-admin writes | `private.audit_row_change` trigger |
| Create warden/student profile | Supabase Auth admin invite (server-side) + `profiles`/`wardens`/`students` inserts | RPC `admin_create_warden` / `admin_create_student` (MVP: documented SQL) |
| Assign warden to hostel | `hostel_wardens` super-admin policy | trigger audit |
| Activate/deactivate profile | `profiles.status` update (guard trigger allows super admin) | trigger audit |
| Update settings | `system_settings` update | trigger audit |
| Record announcement | `hostel_announcements` insert | — (Phase 3 UI) |

## 4. Read queries (PostgREST + RLS)

Snapshot loader (`src/lib/supabase/backend.ts`) issues parallel `select`s scoped
by RLS:

| View need | Query |
| --- | --- |
| Session profile + preferences | `profiles` + `user_preferences` by `id = auth.uid()` |
| Hostels/campuses/departments/settings | full tables (RLS-scoped, reference data) |
| Student snapshot | own `students` row, own `exit_requests` (with events/notifications) |
| Warden snapshot | `hostel_wardens` for self → hostels; `students`, `exit_requests`, `movement_events`, `notifications` filtered by `hostel_id in (...)`; own `wardens` row |
| Owner snapshot | full institutional tables (`exit_requests`, `movement_events`, `students`, `wardens`, `hostels`, `correction_requests`, `notifications` for self, `administrative_audit_logs`) |

Realtime (Phase 3): subscribe to `exit_requests`, `movement_events`,
`notifications` filtered by hostel/recipient and refetch the snapshot.

## 5. Demo backend command catalogue

`applyCommand(db, actorProfileId, command, now)` (see
`src/lib/data/commands.ts`) implements identical semantics:

```ts
type Command =
  | { type: 'request.submit'; input: ExitRequestInput }
  | { type: 'request.saveDraft'; input: Partial<ExitRequestInput> }
  | { type: 'request.resubmit'; requestId: string; expectedVersion: number; input: ExitRequestInput }
  | { type: 'request.cancel'; requestId: string; expectedVersion: number; reason?: string }
  | { type: 'request.approve'; requestId: string; expectedVersion: number; note?: string }
  | { type: 'request.reject'; requestId: string; expectedVersion: number; note: string }
  | { type: 'request.clarify'; requestId: string; expectedVersion: number; note: string }
  | { type: 'movement.verifyExit'; requestId: string; expectedVersion: number }
  | { type: 'movement.confirmReturn'; requestId: string; expectedVersion: number }
  | { type: 'movement.verifyReturn'; requestId: string; expectedVersion: number }
  | { type: 'system.sweepOverdue' }
  | { type: 'correction.request'; requestId: string; reason: string; proposedChanges: CorrectionPatch }
  | { type: 'correction.review'; correctionId: string; approve: boolean; note?: string }
  | { type: 'admin.createHostel' | 'admin.updateHostel' | 'admin.archiveHostel'; ... }
  | { type: 'admin.createWarden' | 'admin.updateWarden' | 'admin.setWardenHostels'; ... }
  | { type: 'admin.createStudent' | 'admin.updateStudent' | 'admin.assignRoom'; ... }
  | { type: 'admin.updateSettings'; patch: Partial<Settings> }
  | { type: 'admin.announce'; title: string; body: string; hostelId?: string }
  | { type: 'notification.markRead'; notificationId: string }
  | { type: 'notification.markAllRead' }
  | { type: 'emergency.report'; note?: string };
```

Each returns a new `DemoDb` (immutable update) or throws `DomainError`. Tests
in `src/lib/data/__tests__/commands.test.ts` cover the semantics shared with
the SQL RPCs.

## 6. Rate limiting & abuse controls (production)

- **Distributed fixed-window limiter** (`db/migrations/0017_rate_limits.sql`,
  `public.consume_rate_limit`, service_role only; wrapper
  `src/lib/rate-limit.ts`). Buckets are SHA-256 hashed — raw IP, email and
  session ids are never stored. If Postgres is unavailable the limiter falls
  back to an in-memory per-instance window rather than blocking all traffic.
- Wired buckets (`RATE_LIMITS`): login per IP + per email, `/api/command`,
  `/api/exit-requests/mates`, `/api/issues` submit, `/api/issues/status`
  lookup and follow-up, `/api/issues/screenshot` delete. Over-limit responses
  are `429 RATE_LIMITED` with `Retry-After`.
- Request submission: one active request per student (partial unique index) +
  client cooldown (2s) to damp double taps.
- RPCs are idempotent per version; retries safe.
- Integration API uses a per-key in-memory 120/min limiter (see §9; KI-013).
- Screenshot uploads are inline base64 PNG/JPEG/WebP validated in zod + SQL
  (≤1.4M chars, dimensions 1..10000, ≤40 annotations); future object storage
  should use signed upload URLs, 5 MB max, EXIF strip, private bucket.

## 7. Versioning

No external API is published in v1 (internal RPC contract only). Any breaking
RPC signature change requires: new migration, updated `API_DOCUMENTATION.md`,
updated adapter, SQL + unit + E2E tests green. Future public API will be
versioned under `/api/v1` with service keys and OpenAPI.

## 8. HOSTELOS HTTP API (Next.js route handlers, v0.2.0)

All JSON responses set `Cache-Control: no-store` and use the envelope
`{ ok: true, ... }` or `{ ok: false, error: { code, message, field? } }`.
Validation errors return `422 VALIDATION`, missing/invalid session `401
NOT_AUTHENTICATED`, role violations `403 FORBIDDEN`, missing rows `404 NOT_FOUND`,
invalid state transitions `409 INVALID_TRANSITION`, rate limit `429
RATE_LIMITED` (with `Retry-After`), transient database failures `503` (with
`Retry-After: 2`), and non-Neon deployments `503 INTERNAL` for Neon-only
endpoints (`NEXT_PUBLIC_DATA_BACKEND !== "neon"` or DB unconfigured).

### 8.1 Health
- `GET /api/health` → `{ status: "ok"|"degraded", service: "hostelos", version, backend, backendReady, database, demoData, integrationApi, timestamp }` (no secrets). Runs a bounded `checkDatabaseHealth(2500ms)` probe; returns HTTP `503` with `status: "degraded"` and `backendReady: false` when Neon is unreachable.

### 8.2 Auth and app state
- `POST /api/auth/login` `{ email, password }` → sets `hostelos_session` cookie; body includes `role`, `backend`. Rate-limited per IP and per email (hashed buckets); failures stay generic.
- `POST /api/auth/logout` → clears session.
- `GET /api/state` → role-scoped snapshot for the signed-in user (Neon) or demo state.
- `POST /api/command` → authenticated command dispatch through SECURITY DEFINER RPCs (`withUserContext`), rate-limited per session (`RATE_LIMITS.commandPerSession`, `429` + `Retry-After`). Commands added for the ACE campus portal are listed in §8.6; group exit commands are in §8.3b. `GET /api/state` snapshot includes `staff`, `canteenMenu`, `canteenOrders`, and `printJobs` (migrations 0014/0015) and group membership (`members` / `memberIds`) on requests.

### 8.2b Group exit companion search (`/api/exit-requests/mates`)
- `GET /api/exit-requests/mates?q=<text>` — **student session required**; Neon backend only. Rate-limited per session. Calls `search_exit_request_mates(q)` (student-only, same hostel, active, no other active request participation; matches name/roll/room; ≤20 rows; query ≤100 chars) → `{ ok: true, mates: [{ id, fullName, rollNo, roomNumber }] }`. Group exit commands: `request.saveDraft` (input), `request.submit` (input) and `request.resubmit` (input) accept optional `memberIds` (max 5 unique companions; validated same hostel/active/unmatched) → `save_exit_draft_v2`, `submit_exit_request_v3`, `resubmit_exit_request_v2`; the submitting student is the lead and owns all mutations. Companion membership is exposed via `exit_request_members_view()`.

### 8.3 Issues, suggestions & feedback (`/api/issues`)
Backed by `public.issue_reports` (migration 0010), kind extension (0011), correction field (0013) and screenshot/follow-up tables (0018).
- `POST /api/issues` — **anyone** (anonymous or signed in; invalid/expired session falls back to anonymous). Body:
  `{ kind?: "issue"|"suggestion"|"feedback" (default "issue"), title 3..140, description 5..4000, category, severity? "low"|"medium"|"high"|"critical" (default "medium"), pageUrl? <=500, userAgent? <=500, diagnostics? small JSON object (≤6000 chars), correction? <=2000, screenshot?: { imageData, width, height, annotations } | null }`.
  `screenshot.imageData` must match `^data:image/(png|jpeg|webp);base64,...$` and be ≤1,400,000 chars; `width`/`height` are integers 1..10000; `annotations` is an array of ≤40 items `{ id (1..64), kind: "arrow"|"pin"|"circle"|"comment", x, y, x2?, y2? (0..1 normalized), text? (≤200 chars) }` — `arrow`/`circle` require `x2`/`y2`, `comment` requires `text`. Exactly one screenshot per report. `correction` is the optional clear-correction/clarification field stored in `issue_reports.correction` (migration 0013) and returned on the issue JSON (`correction: string | null`).
  Category must match kind: issue `bug|error|data|access|performance|other`; suggestion `feature|improvement|content|accessibility|other`; feedback `experience|praise|complaint|other`. Rate-limited per client IP (`429 RATE_LIMITED` + `Retry-After`). → `201 { ok: true, issue }` (`reference` = `HOS-<first 8 hex of id>`; includes `screenshot` and `followups`). Server side calls the 10-arg `submit_issue_report` (`p_screenshot jsonb`; migration 0018).
- `GET /api/issues?status=&kind=` — **owner (super_admin) only**. Calls 2-arg `owner_list_issue_reports(p_status, p_kind)`, newest first; each issue includes `screenshot` (or null) and `followups`. → `{ ok: true, issues: IssueReport[] }`.
- `PATCH /api/issues` — **owner only**. Body `{ id: uuid, status: "open"|"triaged"|"resolved"|"closed", note? <=1000 }` (`note: ""` clears). Calls `owner_update_issue_report` (audited `issue_report.update`). → `{ ok: true, issue }`.

### 8.3b Public report status tracker (`/api/issues/status`)
- `GET /api/issues/status?reference=HOS-XXXXXXXX` — **public**, Neon backend only, rate-limited per client IP (`statusLookupPerIp`, `429` + `Retry-After`). Calls `get_issue_report_status(reference)` → `{ ok: true, report }` where `report` is the **public-safe** projection: `{ reference, kind, title, description, category, severity, status, correction, resolutionNote, resolvedAt, createdAt, updatedAt, screenshot, followups }`. Never returns reporter identity/contact, user agent, diagnostics, page URL or internal ids. Unknown reference → `404 NOT_FOUND`.
- `POST /api/issues/status` — **public** (anonymous or signed in; signed-in identity snapshot captured from verified session, invalid session falls back to anonymous), Neon backend only, rate-limited per client IP (`followupPerIp`). Body `{ reference, kind: "feedback"|"suggestion", body 3..1200 }`. Allowed only when report status is `resolved`/`closed` (otherwise `409 INVALID_TRANSITION`). Calls `add_issue_followup(reference, kind, body)` → `201 { ok: true, followup }`.
- `DELETE /api/issues/screenshot` — **owner (super_admin) only**, Neon backend only, rate-limited per session. Body `{ issueId: uuid }`. Calls `owner_delete_issue_screenshot(issueId)`, allowed only when status is `resolved`/`closed`; deletes the screenshot, writes audit `issue_report.delete_screenshot` and keeps follow-ups. → `{ ok: true, issue }`; otherwise `409 INVALID_TRANSITION` / `404 NOT_FOUND` / `403 FORBIDDEN`.

Shared issue response shapes (`src/lib/issues/types.ts`): `ScreenshotAnnotation` as above; `IssueScreenshot { imageData, width, height, annotations }`; `IssueFollowup { id, seq, issueId?, authorName, authorRole, kind, body, createdAt }` (public projection omits issueId). `IssueStatusView` is the public-safe report shape used by the tracker page `/report/status`.

### 8.4 Website updates (`/api/updates`)
Backed by `public.site_updates` (migration 0011).
- `GET /api/updates` — **public**, only `status = 'published'` rows newest published first via `list_published_site_updates()`. → `{ ok: true, updates: SiteUpdate[] }`.
- `GET /api/updates?scope=owner` — **owner only**, includes drafts via `owner_list_site_updates()`. → `{ ok: true, updates: SiteUpdate[] }`.
- `POST /api/updates` — **owner only**. Body `{ id?: uuid|null, title 3..140, body 5..4000, kind? "fix"|"improvement"|"new" (default "improvement"), status? "draft"|"published" (default "draft"), issueId?: uuid|null }`. Calls `owner_save_site_update` (audited `site_update.save`): creates (201) or updates (200); publish stamps `publishedAt` once, draft clears it; linked report returns `issueReference`. → `{ ok: true, update: SiteUpdate }`.
- `DELETE /api/updates?id=<uuid>` — **owner only**. Calls `owner_delete_site_update` (audited `site_update.delete`). → `{ ok: true, deleted: "<uuid>" }`.

`SiteUpdate` JSON shape (camelCase): `{ id, title, body, kind, status, issueId, issueReference, publishedAt, createdAt, updatedAt }`.

### 8.5 Demo mode
In demo mode (`NEXT_PUBLIC_DATA_BACKEND` unset), the UI does not call
`/api/issues`, `/api/issues/status`, `/api/issues/screenshot` or `/api/updates`;
issues/suggestions/feedback (including one screenshot, annotations and
follow-ups) live in `localStorage` key `hostelos.issues.v1` and updates in
`hostelos.updates.v1` (loaded/published via `src/lib/issues/demo-store.ts`),
always labelled `DEMO DATA`. Group mate search is derived from the local demo
database (`searchDemoExitRequestMates`). Oversized screenshots are dropped
(oldest first, then all) on `localStorage` quota pressure without failing the
report.

### 8.6 ACE campus portal commands (`POST /api/command` / demo `applyCommand`)

All commands are validated with zod in `src/lib/domain/validation.ts` and
enforced by domain policies (`src/lib/domain/policies.ts`) plus SECURITY DEFINER
RPCs (`db/migrations/0014_assistant_monitor.sql`, `0015_modules.sql`).

**Owner-only (monitor management):**
- `admin.createMonitor` `{ input: { fullName, email, phone? } }` → `admin_create_monitor`; duplicate email `VALIDATION`.
- `admin.setMonitorStatus` `{ profileId, status: "active"|"inactive" }` → `admin_set_monitor_status`.

**Manager (owner + assistant monitor):**
- `admin.createHostel` `{ input: { name, code, type: "boys"|"girls"|"pg"|"staff", capacity, campusId, address? } }` → `manager_create_hostel` (code upper-cased; duplicate code `VALIDATION`); `admin.updateHostel`; `admin.archiveHostel`.
- `admin.generateWardens` `{ hostelId }` → `manager_generate_warden` (one warden per call; unique placeholder email `warden.<lowercode>.<n>@hostelos.demo`, employee ID `W-…`).
- `admin.setWardenHostels` `{ wardenId, hostelIds }` → `manager_set_warden_hostels`; `admin.createWarden` / `admin.updateWarden` / `admin.resetWardenAccess` via `manager_*`.
- `admin.createStaff` `{ input: { hostelId, fullName, role, employeeId?, phone? } }` → `manager_create_staff` (auto employee ID `S-…` when omitted); `admin.generateStaff` `{ hostelId, role }` → `manager_generate_staff`; `admin.updateStaff` `{ staffId, patch }` → `manager_update_staff`; `admin.assignStaff` `{ staffId, hostelId }` → `manager_assign_staff` (moves staff between hostels).
- Staff roles: `assistant_warden|caretaker|cook|security|housekeeping|maintenance|office`.

**Canteen / Print (any active user can order/print; managers advance/cancel):**
- `canteen.placeOrder` `{ input: { items: [{ menuItemId, quantity }], note? } }` → `canteen_place_order` (server computes line prices/total; unavailable/unknown items `VALIDATION`; `hostelId` derived from student actor; code `CQ-…`).
- `canteen.updateOrderStatus` `{ orderId, status: "preparing"|"ready"|"completed"|"cancelled" }` → `canteen_update_order_status` (manager advances/cancels; owning actor may cancel non-terminal; invalid transition `INVALID_TRANSITION`).
- `canteen.saveMenuItem` `{ input: { menuItemId?, name, category, price, vegetarian?, available? } }` → `canteen_create_menu_item`/`canteen_update_menu_item` (manager); `canteen.setMenuItemAvailability` `{ menuItemId, available }` → `canteen_set_menu_item_availability` (manager).
- `print.submitJob` `{ input: { fileName, pages, copies, colorMode: "bw"|"color", sides: "single"|"double", notes? } }` → `print_submit_job` (server price: ₹2/page bw, ₹10/page colour, double-sided halves sheet count, copies multiplier; total = unitPrice × pages × copies; code `PR-…`).
- `print.updateJobStatus` `{ jobId, status: "printing"|"ready"|"collected"|"cancelled" }` → `print_update_job_status` (same actor/manager rules).

All new commands write audit log entries and emit no new notification types.
Errors follow the standard envelope (`VALIDATION`, `FORBIDDEN`, `NOT_FOUND`,
`INVALID_TRANSITION`, etc.).

### 8.7 Group exit commands (`POST /api/command` / demo `applyCommand`)
- `request.saveDraft` (`input`), `request.submit` (`input`) and `request.resubmit` (`requestId`, `expectedVersion`, `input`) accept optional `memberIds: string[]` inside the input (up to 5 companion student ids; lead excluded). Validation (`src/lib/domain/group.ts` and SQL `0016`): companions must be active students in the same hostel, unique, not already in another active request (or this request), max group size 6 including lead. SQL RPCs: `save_exit_draft_v2`, `submit_exit_request_v3`, `resubmit_exit_request_v2`; legacy 0-member wrappers remain. Only the lead mutates the request (cancel, resubmit, return confirmation, corrections); companions are read-only members who receive mirrored notifications.
- Warden/owner actions are unchanged on the single request lifecycle (approve/reject, verify exit, verify return, mark overdue).
- `exit_request_members_view()` returns member rows (`requestId`, `studentId`, `isLead`, `fullName`, `rollNo`, `roomNumber`) used by snapshots and UI group badges.
- `search_exit_request_mates(q)` is invoked via `GET /api/exit-requests/mates` (§8.2b) in Neon mode and directly in demo mode.

## 9. Integration API (`/api/v1/integration/*`, v1)

Read-only exports for ERP/SIS/institutional integrations. Requires the Neon
backend and at least one configured key in the server-only
`INTEGRATION_API_KEYS` env var (comma-separated `label=key` or raw keys;
minimum key length 16 characters; duplicate/weak keys are ignored). API keys
are never exposed to the browser.

### Authentication

Send either header (constant-time SHA-256 comparison against configured keys):

- `Authorization: Bearer <key>`
- `x-api-key: <key>`

Errors: `401 NOT_AUTHENTICATED` (missing/invalid key), `503
INTEGRATION_DISABLED` (no usable keys configured), `503 SERVICE_UNAVAILABLE`
(non-Neon backend or database not configured), `429 RATE_LIMITED` (120
requests/minute per key label, `Retry-After: 60`), `422 VALIDATION`,
`500 INTERNAL`.

All responses are JSON with `Cache-Control: no-store`, `X-Content-Type-Options:
nosniff`, `X-Integration-Api-Version: 1`; errors use
`{ "ok": false, "error": { "code, "message" } }`.

Server side, handlers enter `withServiceRoleContext` (`set local role
service_role`) and call service-role-only SECURITY DEFINER RPCs from
`db/migrations/0012_integration_api.sql`; `anon` and `authenticated` cannot
execute them.

### Endpoints

- `GET /api/v1/integration/health` — authenticated readiness probe →
  `{ ok: true, service: "hostelos", apiVersion: 1, keyLabel, backend: "neon", timestamp }`.
- `GET /api/v1/integration/students?q=&hostelId=&status=&limit=&offset=` —
  student directory export. `q` (≤120 chars) matches roll number, full name or
  email case-insensitively; `hostelId` UUID; `status` `active|inactive`;
  `limit` 1..500 (default 100); `offset` ≥0 (default 0). →
  `{ ok: true, data: [{ id, profileId, rollNo, fullName, email, phone, department, departmentCode, academicYear, hostelId, hostelCode, hostelName, roomId, roomNumber, status, joinedAt }], pagination: { total, limit, offset } }`.
- `GET /api/v1/integration/requests?state=&hostelId=&from=&to=&limit=&offset=` —
  exit request export. `state` enum (case-insensitive, e.g. `pending`);
  `hostelId` UUID; `from`/`to` ISO-8601 timestamps filtering on `createdAt`
  (`from <= to`); pagination as above. →
  `{ ok: true, data: [{ id, studentId, rollNo, studentName, hostelId, hostelCode, destination, reasonCategory, reasonText, expectedReturnAt, state, version, isEmergency, submittedAt, decidedAt, exitedAt, returnConfirmedAt, returnedAt, overdueFlaggedAt, createdAt, updatedAt }], pagination: { total, limit, offset } }`.
- `GET /api/v1/integration/summary` — aggregate metrics →
  `{ ok: true, data: { generatedAt, institution: { name, shortName, timezone }, students: { total, active }, hostels: { total, active }, requests: { total, active, overdue, byState }, issues: { open, triaged, resolved, closed }, updates: { published, draft } } }`.

`GET /api/health` reports `integrationApi: true` when at least one usable key
is configured.

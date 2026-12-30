# HOSTELOS — Authorization Matrix

Two enforcement layers implement the same rules:

1. **Domain policy** (`src/lib/domain/policies.ts`) — used by the demo backend
   and by UI affordances (`can(actor, action, resource)`).
2. **PostgreSQL RLS + security-definer RPC checks** (`supabase/migrations`) —
   authoritative in production. RLS is deny-by-default on every table.

Legend: ✅ allowed · ❌ denied · 🟡 conditional (see notes).

## 1. Roles

| Role | Identity | Scope |
| --- | --- | --- |
| `student` | `profiles.id` → `students.profile_id` | Own student record only |
| `warden` | `profiles.id` → `wardens.profile_id` → `hostel_wardens` | Hostels assigned via `hostel_wardens` (status active) |
| `super_admin` | `profiles.role = 'super_admin'` | Whole institution (read) + enumerated admin writes |

All roles require `profiles.status = 'active'`. Inactive profiles are denied
everything (`NOT_AUTHENTICATED`/`FORBIDDEN`), even with a valid token.

## 2. Exit request & movement actions

| Action | Student (owner) | Student (other) | Warden (assigned hostel) | Warden (unassigned) | Super admin |
| --- | --- | --- | --- | --- | --- |
| Create draft / submit request | ✅ | ❌ | ❌ | ❌ | ❌ |
| Resubmit after clarification | ✅ (NEEDS_CLARIFICATION) | ❌ | ❌ | ❌ | ❌ |
| Cancel request | ✅ (DRAFT/PENDING/NEEDS_CLARIFICATION/APPROVED) | ❌ | ❌ | ❌ | ❌ |
| Approve / reject / clarify | ❌ | ❌ | ✅ PENDING only | ❌ | ❌ (separation of duties: owner cannot approve/reject) |
| Verify departure (EXIT_VERIFIED) | ❌ | ❌ | ✅ APPROVED only | ❌ | ❌ |
| Confirm return (RETURN_PENDING) | ✅ EXIT_VERIFIED/OVERDUE only | ❌ | ❌ | ❌ | ❌ |
| Verify return (RETURNED) | ❌ | ❌ | ✅ RETURN_PENDING/EXIT_VERIFIED/OVERDUE | ❌ | ❌ |
| Trigger overdue sweep | n/a (system) | — | n/a (system runs; RPC callable by any authenticated) | — | — |
| Read request | ✅ own | ❌ | ✅ assigned hostel | ❌ | ✅ all (read-only) |
| Edit past request / movement events | ❌ | ❌ | ❌ | ❌ | ❌ (append-only; corrections only) |
| Request correction | ✅ own request | ❌ | ✅ assigned hostel | ❌ | ✅ |
| Review correction | ❌ | ❌ | ❌ | ❌ | ✅ |
| View personal movement history | ✅ own | ❌ | — | — | — |
| View hostel movement history | ❌ | ❌ | ✅ assigned hostel | ❌ | ✅ all |
| View all current outside students | ❌ | ❌ | ✅ assigned hostel | ❌ | ✅ all |

Notes:
- "Owner student" = `students.profile_id = auth.uid()`.
- "Assigned hostel" = `exists (select 1 from hostel_wardens hw join wardens w on
  w.id = hw.warden_id where w.profile_id = auth.uid() and w.status='active'
  and hw.hostel_id = <row hostel_id>)`.
- Separation of duties: super admin is intentionally **not** allowed to
  approve, reject, verify or alter movement. This protects wardens from
  pressure and keeps event attribution meaningful.

## 3. Administration actions

| Action | Student | Warden | Super admin |
| --- | --- | --- | --- |
| Read institutions/campuses/departments/hostels (reference) | ✅ | ✅ | ✅ |
| Create / edit / archive hostel | ❌ | ❌ | ✅ (archive only, no delete) |
| Manage buildings / floors / rooms | ❌ | ❌ | ✅ |
| Create / edit student, assign room, change status | ❌ | ❌ | ✅ |
| View student directory of a hostel | ❌ | ✅ assigned | ✅ |
| View guardian contact | ✅ own | ❌ | ✅ (authorised only) |
| Create / edit / deactivate warden; assign hostels; reset access | ❌ | ❌ | ✅ |
| View warden workload/activity | ❌ | own | ✅ all |
| Update institution settings / holidays / departments / rules | ❌ | ❌ | ✅ |
| View audit log | ❌ | ❌ | ✅ |
| View own notifications | ✅ | ✅ | ✅ |
| Create announcement | ❌ | 🟡 assigned hostel (Phase 3 UI) | ✅ |
| Mark notification read | ✅ own | ✅ own | ✅ own |

## 4. Data visibility matrix (row level)

| Table | Student sees | Warden sees | Super admin sees |
| --- | --- | --- | --- |
| `profiles` | own | own + students of assigned hostels | all |
| `user_preferences` | own | own | own |
| `students` | own | students of assigned hostels | all |
| `student_guardians` | own | none | all |
| `hostels`, buildings, floors, rooms | all (read) | all (read) | all |
| `wardens`, `hostel_wardens` | read names/hostel | read | all |
| `departments`, `institutions`, `campuses`, `holidays`, `system_settings` | read | read | read/write (settings) |
| `exit_requests` | own | assigned hostels | all |
| `movement_events` | own | assigned hostels | all |
| `correction_requests` | own requests | assigned hostels | all |
| `notifications` | own | own | own |
| `administrative_audit_logs` | none | none | all (select only) |
| `hostel_announcements` | own hostel or global | assigned | all (write) |
| `visitor_records`, `complaints`, `maintenance_requests` | own (complaints/maintenance) | assigned hostel | all |

## 5. Column-level protections

- `profiles`: `role`, `status`, `email` cannot be changed by the user themself
  (trigger `profiles_guard`); only super admin / service role.
- `exit_requests`: lifecycle columns (`state`, `version`, timestamps, actor ids,
  `corrected_fields`) are written only by security-definer RPCs; direct
  UPDATE/DELETE is revoked from `authenticated`. `corrected_fields` accepts only
  allow-listed keys via `review_correction`.
- `movement_events` & `administrative_audit_logs`: no client inserts; triggers
  reject UPDATE/DELETE.
- `user_preferences`: user can update only their own row's preference columns.

## 6. Route-level guards (UI, defence in depth)

| Route group | Guard |
| --- | --- |
| `/owner/*` | session required, role `super_admin`, active |
| `/warden/*` | session required, role `warden`, active, has at least one assigned hostel |
| `/student/*` | session required, role `student`, active |
| `/warden/students/[id]` | student's hostel ∈ warden's assigned hostels, else "Not authorised" |
| `/student/requests/[id]` | request.studentId = own student id, else generic not-found |
| `/login` | redirects authenticated users to their role home |

UI guards are not security boundaries; RLS/RPC checks are. Demo mode enforces
the identical rules in `commands.ts` via `policies.ts`.

## 7. Verification

- Unit tests: `src/lib/domain/__tests__/policies.test.ts` (full matrix).
- SQL tests: `supabase/tests/03_rls_isolation.sql`,
  `04_workflow_functions.sql`, `05_append_only_audit.sql`,
  `06_corrections.sql` (run with `npm run test:sql`).
- E2E: `tests/e2e/authorization.spec.ts` (student cannot open another
  student's request; warden cannot see unassigned hostel; owner has no
  approve/verify controls).

## 8. Integration API (`/api/v1/integration/*`)

- **Callers:** external institutional systems holding a key from the
  server-only `INTEGRATION_API_KEYS` env var (`Authorization: Bearer` or
  `x-api-key`). Keys are compared in constant time by SHA-256 digest; keys
  shorter than 16 characters are ignored.
- **What they can read:** student directory (whitelisted columns only), exit
  requests, aggregate summary, and their own key label in `/health`. There are
  no write endpoints.
- **Database enforcement:** handlers authenticate the key, then enter
  `withServiceRoleContext` (`set local role service_role`) and call
  `integration_students`, `integration_requests`, `integration_summary`.
  Those RPCs are `SECURITY DEFINER`, revoked from `public`, `anon` and
  `authenticated`, and granted only to `service_role` (migration
  `0012_integration_api.sql`; tests in `db/tests/11_integration_api.sql`).
- **Rate limit:** 120 requests/minute per key label, in-memory per warm
  instance; `429 RATE_LIMITED` beyond that.
- **Error surface:** `401` missing/invalid key, `503 INTEGRATION_DISABLED`
  when no keys are configured, `503 SERVICE_UNAVAILABLE` off Neon, `422`
  validation.

## 9. Assistant monitor (semi-admin) & unified modules (2026-12-30)

`Role` values are unchanged (`super_admin`, `monitor`, `warden`, `student`).
The `monitor` role is now an **assistant monitor (semi-admin)**. Domain
authority: `src/lib/domain/policies.ts` (`OWNER_ACTIONS`, `MANAGER_ACTIONS`,
`isManager`); SQL authority: `private.require_super_admin()` vs
`private.require_hostel_manager()` (migration `0014_assistant_monitor.sql`) and
RLS policies in `0014`/`0015`. UI visibility (`isManagerRole` in
`src/lib/ui-helpers.ts`) mirrors the domain and is not a security boundary.

| Action | Student | Warden | Assistant monitor | Owner (super_admin) |
| --- | --- | --- | --- | --- |
| View own / assigned-hostel / all-hostel requests & audit | own | assigned hostels | all (read) | all (read) |
| Approve / verify movement | ❌ | assigned hostels | ❌ | ❌ (separation of duties) |
| Create / update / archive hostel | ❌ | ❌ | ✅ (`manager_*` / `hostel.manage`) | ✅ |
| Generate / assign / update wardens | ❌ | ❌ | ✅ (`manager_*` / `warden.manage`) | ✅ |
| Create / generate / update / move staff | ❌ | ❌ | ✅ (`manager_*` / `staff.manage`) | ✅ |
| Create / toggle assistant monitors | ❌ | ❌ | ❌ (`management-owner-only` shown; RPC raises FORBIDDEN) | ✅ (`admin_create_monitor`, `admin_set_monitor_status`; `monitor.manage`) |
| Student management, settings, corrections review | ❌ | ❌ | ❌ | ✅ (`student.manage`, `settings.manage`, `correction.review`) |
| Order canteen / submit print job | ✅ any active user | ✅ any active user | ✅ | ✅ |
| Advance / cancel module queues, edit menu | ❌ | ❌ | ✅ (`canteen.manage`, `print.manage`; cancel own order/job allowed) | ✅ |
| Read watchtower + productive-time patterns | ❌ | ❌ | ✅ aggregate-only | ✅ aggregate-only |

| Table | Student sees | Warden sees | Monitor sees | Owner sees |
| --- | --- | --- | --- | --- |
| `staff_members` | none | none | all (select) | all (select) |
| `canteen_menu_items` | all active users (select) | all (select) | all (select; manage via RPC) | all (select; manage via RPC) |
| `canteen_orders` | own (`ordered_by = auth.uid()`) | own | all (select) | all (select) |
| `print_jobs` | own (`submitted_by = auth.uid()`) | own | all (select) | all (select) |

Module RPC rules: totals/prices are computed server-side; `hostel_id` is derived
from the student actor (else null); status advances strictly along the state
machine (`canteen`: `placed → preparing → ready → completed`; `print`:
`submitted → printing → ready → collected`); cancellation allowed while
non-terminal for a manager or the owning actor; all mutations audited. No new
notification types are emitted.

Watchtower/pattern privacy rule (D-030): aggregate counts and completed-trip
minutes only; never student names, rankings, surveillance, accusations or
punitive scores. Monitor shell never links `/owner`, `/warden`, or `/student`;
module routes live under `/modules*` for owner/monitor and member tabs for
student/warden (`ModulesMemberShell`).

Route guards (UI, defence in depth): `/modules` requires an active session for
any role; `/modules/management` renders `management-forbidden` for
student/warden and hides create/toggle controls from non-managers; the backend
still enforces every action via RLS/RPCs.

## 10. Group exit requests, issue screenshots/follow-ups & rate limits (2026-12-30, D-033/D-034/D-035)

### 10.1 Group exit requests (`0016_group_exit_requests.sql`)
- **Lead (request owner):** the student who creates the request (`exit_requests.student_id`). Only the lead can `save_exit_draft_v2`, `submit_exit_request_v3`, `resubmit_exit_request_v2`, cancel, confirm return, or request corrections. Companion ids are accepted only from the lead and validated by `private.validate_group_member_ids` (active students in the lead's hostel, unique, no other active request participation, max 5 companions / 6 members).
- **Companions:** read access to the shared request via `private.can_read_exit_request` (RLS on `exit_requests`, `exit_request_members`, related reads) and `exit_request_members_view()`; receive mirrored notifications (`mirror_request_notification`). They cannot mutate the request or add/remove members. Members list is select-granted to `authenticated` under RLS; writes only via RPCs.
- **Wardens / owner / monitor:** unchanged single-request lifecycle decisions (approve/reject/clarify/verify exit/verify return) on requests they can already read; group membership shown read-only in UI; owner/monitor cannot mutate student requests.
- **Mate search (`search_exit_request_mates` / `GET /api/exit-requests/mates`):** student session only, session-scoped in the API; returns same-hostel active students with no other active participation, matched by name/roll/room (≤20 rows). Rejected for non-students.

### 10.2 Issue screenshots, public status tracker, follow-ups & owner deletion (`0018_issue_screenshots_followups.sql`)
- **Anyone (anonymous or signed in):** `submit_issue_report` (10-arg, with optional validated screenshot) and `get_issue_report_status(reference)` — the latter returns only the public-safe projection (no reporter identity/contact, user agent, diagnostics, page URL, internal ids; `projectIssueStatusView` mirrors this in demo/tests). Rate-limited per IP.
- **Anyone (anonymous or signed in):** `add_issue_followup(reference, kind, body)` only when status is `resolved`/`closed`; signed-in callers have identity snapshot captured from the verified session (never from request body); anonymous callers are recorded as anonymous. Invalid/expired session falls back to anonymous in `/api/issues/status` POST.
- **Owner (`super_admin`) only:** `owner_delete_issue_screenshot(issue_id)` requires resolved/closed status, deletes the screenshot while keeping the report and follow-ups, writes audit `issue_report.delete_screenshot`; RPC checks `private.require_super_admin()` internally. Owner list/update issue JSON includes screenshot + follow-ups.
- **Direct table access:** `issue_report_screenshots` and `issue_report_followups` have RLS enabled and no grants to `public`/`anon`/`authenticated`; all access via SECURITY DEFINER RPCs only. SQL coverage in `db/tests/17_issue_screenshots_followups.sql`.

### 10.3 Distributed rate limits (`0017_rate_limits.sql`)
- `public.api_rate_limit_windows` has RLS enabled and no grants to `public`/`anon`/`authenticated`. Only `consume_rate_limit` (`SECURITY DEFINER set search_path = ''`) is executable and only by `service_role`; the HTTP layer calls it with service context.
- Buckets are SHA-256 hashed (`hashRateLimitKey`) so raw IP, email, session token or user id never appear in rate-limit keys. Applies to login (IP + email), `/api/command`, mate search, issue submit, status lookup, follow-up and screenshot delete; over-limit → `429 RATE_LIMITED` + `Retry-After`. DB unavailable → in-memory fallback (fail-open for availability, logged via bucket counters; KI-009).
- Integration API keeps its own per-instance 120/min per key-label limiter (§8; KI-013).

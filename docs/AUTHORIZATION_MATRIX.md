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

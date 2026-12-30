# HOSTELOS — Database Schema

Source of truth: **`supabase/migrations/0001_schema.sql`, `0002_functions.sql`,
`0003_rls.sql`**. This document explains the model, relationships, constraints,
indexes, triggers, retention and state-transition enforcement. Verified by
`supabase/tests/*.sql` on PostgreSQL 17 (`npm run test:sql`).

Conventions: UUID PKs (`gen_random_uuid()`), `timestamptz` UTC everywhere,
`text` with CHECK constraints instead of free enums where extensibility
matters (workflow states use a PostgreSQL enum for compactness), snake_case,
`created_at`/`updated_at` with trigger `private.touch_updated_at`.

## 1. Entity-relationship overview

```
institutions 1─* campuses 1─* hostels 1─* hostel_buildings 1─* hostel_floors 1─* hostel_rooms
                                   │                                                │
                                   │                                                │
profiles 1─1 students *────────────┘ (hostel_id)  └──────────────(room_id)─────────┘
   │  │            │ 1─* student_guardians
   │  │            └─* exit_requests *─1 hostels
   │  │                    │ 1─* movement_events (append-only)
   │  │                    │ 1─* correction_requests
   │  ├─1 user_preferences
   │  ├─1 wardens *─* hostels (hostel_wardens)
   │  └─* notifications (recipient)
   └─* administrative_audit_logs (actor; append-only)

hostels 1─* hostel_announcements / visitor_records / complaints / maintenance_requests
institutions 1─* departments / institution_holidays / system_settings
```

## 2. Tables

### 2.1 Institution & reference

| Table | Key columns | Constraints / notes |
| --- | --- | --- |
| `institutions` | `id`, `name`, `short_name`, `timezone` (default `Asia/Kolkata`), `academic_year`, `address`, `created_at`, `updated_at` | single row per institution in MVP |
| `campuses` | `id`, `institution_id` → institutions, `name`, `address` | `unique(institution_id, name)` |
| `departments` | `id`, `institution_id`, `code`, `name` | `unique(institution_id, code)` |
| `institution_holidays` | `id`, `institution_id`, `name`, `holiday_date` (date) | `unique(institution_id, holiday_date, name)` |
| `system_settings` | `institution_id` PK/FK, `grace_minutes` int ≥ 0 (default 15), `max_active_requests` int (default 1, MVP enforces 1), `emergency_requires_approval` bool default true, `retention_days` int default 1095, `approval_sla_minutes` int default 60, `notification_rules` jsonb, `updated_by`, `updated_at` | super admin write; audited |

### 2.2 Identity & people

| Table | Key columns | Constraints / notes |
| --- | --- | --- |
| `profiles` | `id` uuid PK references `auth.users(id)` on delete cascade, `role` (`super_admin|warden|student`), `full_name`, `email` unique, `phone`, `status` (`active|inactive` default `active`), `created_at`, `updated_at` | Trigger `profiles_guard`: only super admin or service role may change `role`/`status`/`email`; users may update own name/phone. |
| `user_preferences` | `profile_id` PK/FK, `language` (`en|te|hi` default `en`), `warden_mode` (`easy|advanced` default `easy`), `large_text` bool, `high_contrast` bool, `reduced_motion` bool, `voice_guidance` bool, `audio_feedback` bool, `tutorials_seen` text[] default `{}`, `updated_at` | Own row only (RLS). Created automatically by trigger on new profile. |
| `wardens` | `id` PK, `profile_id` unique → profiles, `employee_id` unique, `status` (`active|inactive`), `training_completed` bool, `created_at` | |
| `hostel_wardens` | `warden_id`, `hostel_id`, `assigned_at` | PK `(warden_id, hostel_id)` |
| `students` | `id` PK, `profile_id` unique → profiles, `roll_no` unique, `department_id` → departments, `academic_year` int, `hostel_id` → hostels, `room_id` → hostel_rooms, `status` (`active|inactive`), `joined_at`, `created_at`, `updated_at` | Index `(hostel_id)`, `(room_id)`. |
| `student_guardians` | `id`, `student_id` → students, `name`, `relation`, `phone`, `consent_to_notify` bool default false | Readable only by the student themself and super admin. |

### 2.3 Hostels

| Table | Key columns | Constraints / notes |
| --- | --- | --- |
| `hostels` | `id`, `campus_id` → campuses, `name`, `code` unique, `hostel_type` (`boys|girls|pg|staff`), `capacity` int > 0, `address`, `status` (`active|archived` default `active`), `created_at`, `updated_at` | Archive instead of delete; FK `on delete restrict`. |
| `hostel_buildings` | `id`, `hostel_id`, `name` | `unique(hostel_id, name)` |
| `hostel_floors` | `id`, `building_id` → buildings, `name`, `level` int | `unique(building_id, name)` |
| `hostel_rooms` | `id`, `hostel_id`, `floor_id` → floors, `room_number`, `capacity` int > 0, `room_type`, `is_active` bool | `unique(hostel_id, room_number)`; index `(hostel_id)` |

### 2.4 Workflow tables

**`exit_requests`**

| Column | Type | Notes |
| --- | --- | --- |
| `id` | uuid PK | |
| `student_id` | uuid → students | |
| `hostel_id` | uuid → hostels | denormalised for fast scoped RLS/filters |
| `destination` | text | CHECK `char_length(btrim(...)) between 1 and 200` |
| `reason_category` | enum `medical, personal, family, shopping, academic, official, other` | |
| `reason_text` | text | CHECK 3–1000 chars |
| `expected_return_at` | timestamptz | must be future at submit (RPC) |
| `notes` | text | CHECK ≤ 500 |
| `has_photo_evidence` | bool default false | actual object lives in private storage (Phase 3) |
| `is_emergency` | bool default false | emergency requires reason (CHECK) |
| `state` | `exit_request_state` | default `DRAFT` |
| `version` | int default 1 | optimistic lock; incremented on every mutation |
| `submitted_at`, `decided_at`, `exited_at`, `return_confirmed_at`, `returned_at`, `overdue_flagged_at`, `cancelled_at`, `clarification_requested_at` | timestamptz | set by RPCs only |
| `decided_by`, `exited_verified_by`, `return_verified_by` | uuid → profiles | actor attribution |
| `decision_note`, `clarification_note`, `cancel_reason` | text | |
| `corrected_fields` | jsonb default `{}` | audited overlay from approved corrections only |
| `created_at`, `updated_at` | timestamptz | |

Constraints/indexes:
- `unique index one_active_exit_request_per_student on exit_requests(student_id)
  where state not in ('REJECTED','CANCELLED','RETURNED')` — enforces one active
  request at DB level (DRAFT included).
- Indexes: `(hostel_id, state)`, `(student_id, created_at desc)`,
  `(state, expected_return_at)` for overdue sweeps, `(expected_return_at)`.
- CHECK: `is_emergency = false or char_length(btrim(reason_text)) >= 3`.
- CHECK: `returned_at is null or returned_at >= exited_at`.
- Lifecycle columns are only written by RPCs (table UPDATE revoked).

**`movement_events`** (append-only)

| Column | Type | Notes |
| --- | --- | --- |
| `id` | uuid PK | |
| `request_id` | uuid → exit_requests | |
| `student_id`, `hostel_id` | uuid | denormalised |
| `event_type` | enum `EXIT_VERIFIED, RETURN_VERIFIED, RETURN_CONFIRMED, OVERDUE_FLAGGED, EMERGENCY_REPORTED` | |
| `actor_profile_id` | uuid → profiles nullable (null = system) | |
| `actor_role` | text | `warden`, `student`, `system`, `super_admin` |
| `occurred_at` | timestamptz default now() | |
| `note` | text | |
| `metadata` | jsonb default `{}` | e.g. `earlyReturn`, `lateReturn`, `source` |

- Trigger `movement_events_append_only` BEFORE UPDATE OR DELETE raises
  `APPEND_ONLY_VIOLATION`.
- No INSERT/UPDATE/DELETE grants to `authenticated`; inserts only inside
  security-definer RPCs.
- Index `(student_id, occurred_at desc)`, `(hostel_id, occurred_at desc)`.

**`correction_requests`**

`id`, `request_id` → exit_requests, `requested_by` → profiles, `reason` text
(10–1000), `proposed_changes` jsonb (allow-listed keys only: `destination`,
`reason_text`, `expected_return_at`, `notes`), `status`
(`pending|approved|rejected`), `reviewed_by`, `reviewed_at`, `review_note`,
`created_at`. Enforced by RPCs; `proposed_changes` keys validated.

**`administrative_audit_logs`** (append-only)

`id` bigint identity PK, `actor_profile_id` (nullable for system), `actor_role`,
`actor_name`, `action` text (e.g. `request.approve`, `movement.verify_exit`,
`hostel.create`, `correction.approve`, `auth.sign_in`), `entity_type`,
`entity_id`, `summary`, `metadata` jsonb, `created_at` default now().
Trigger blocks UPDATE/DELETE. SELECT policy: super admin only. Insert only via
`private.write_audit` (security definer, not granted to API roles).

### 2.5 Communication & operations

| Table | Key columns | Notes |
| --- | --- | --- |
| `notifications` | `id`, `recipient_profile_id`, `type`, `title`, `body`, `link`, `hostel_id`, `request_id`, `read_at`, `created_at` | RLS: recipient select/update; insert via definer RPCs; index `(recipient_profile_id, created_at desc)`. |
| `hostel_announcements` | `id`, `hostel_id` nullable (= all), `title`, `body`, `created_by`, `pinned` bool, `published_at`, `created_at` | RLS: read if student/warden of hostel (or all); write super admin / assigned warden (schema ready; UI Phase 3). |
| `visitor_records` | `id`, `hostel_id`, `student_id`, `visitor_name`, `relation`, `purpose`, `check_in_at`, `check_out_at`, `recorded_by`, `created_at` | Phase 3 UI; schema present. |
| `complaints` | `id`, `hostel_id`, `student_id`, `category`, `title`, `description`, `status` (`open|in_review|resolved|closed`), `created_at`, `resolved_at`, `resolution_note` | Phase 3 UI; schema present. |
| `maintenance_requests` | `id`, `hostel_id`, `room_id` nullable, `raised_by`, `title`, `description`, `priority` (`low|medium|high`), `status` (`open|assigned|in_progress|resolved`), `created_at`, `resolved_at` | Phase 3 UI; schema present. |

## 3. RLS summary (full policies in migration `0003_rls.sql`)

Default deny: RLS enabled on every public table; no policy = no access for
`anon`/`authenticated`.

| Table | student | warden | super_admin |
| --- | --- | --- | --- |
| `profiles` | own row | own + students of assigned hostels | all |
| `user_preferences` | own | own | own |
| `hostels`, buildings, floors, rooms | read | read | read + write |
| `students` | own | assigned hostels | all (+ write) |
| `student_guardians` | own | none | all |
| `wardens`, `hostel_wardens` | read names | read | all (+ write) |
| `departments`, `institutions`, `campuses`, `holidays`, `system_settings` | read | read | read (+ write for settings/admin) |
| `exit_requests` | own (select) | assigned hostels (select) | all (select) |
| `movement_events` | own (select) | assigned hostels (select) | all (select) |
| `correction_requests` | own requests (select/insert via RPC) | assigned hostels (select) | all (select; review via RPC) |
| `notifications` | own (select, update read_at) | own | own (plus admin alerts addressed to them) |
| `administrative_audit_logs` | none | none | select |
| announcements/visitors/complaints/maintenance | scoped select | scoped select/write where relevant | all |

Helper functions (schema `private`, security definer, `set search_path = ''`):
`current_role()`, `is_active_user()`, `is_super_admin()`, `current_student_id()`,
`is_student_owner(uuid)`, `current_warden_id()`, `is_warden_for_hostel(uuid)`.

## 4. RPC functions (write path)

All defined `security definer set search_path = ''`, `grant execute` to
`authenticated` only, with explicit actor checks inside, raising `P0001`
errors with stable messages (`FORBIDDEN`, `INVALID_TRANSITION`,
`VERSION_CONFLICT`, `DUPLICATE_ACTIVE_REQUEST`, `VALIDATION`,
`NOT_AUTHENTICATED`).

| RPC | Actor | Behaviour |
| --- | --- | --- |
| `submit_exit_request(p_destination, p_reason_category, p_reason_text, p_expected_return_at, p_notes, p_has_photo, p_is_emergency)` | active student | Validates fields/future time, inserts `PENDING`, audit, notifies wardens of hostel. Unique index → `DUPLICATE_ACTIVE_REQUEST`. |
| `save_exit_draft(...)` | active student | Upserts a DRAFT (one active via index). |
| `resubmit_exit_request(p_request_id, p_expected_version, …)` | owner student | `NEEDS_CLARIFICATION → PENDING`, updates fields, version+1, audit, notify wardens. |
| `cancel_exit_request(p_request_id, p_expected_version, p_reason)` | owner student | `DRAFT/PENDING/NEEDS_CLARIFICATION/APPROVED → CANCELLED`, audit, notify wardens. |
| `decide_exit_request(p_request_id, p_expected_version, p_decision, p_note)` | assigned warden | `p_decision ∈ approve|reject|clarify`; `PENDING → APPROVED|REJECTED|NEEDS_CLARIFICATION`; reject/clarify require note; audit + notify student. |
| `verify_exit(p_request_id, p_expected_version)` | assigned warden | `APPROVED → EXIT_VERIFIED`; sets `exited_at`; event `EXIT_VERIFIED`; audit; notify student; notify super admins. |
| `confirm_return(p_request_id, p_expected_version)` | owner student | `EXIT_VERIFIED/OVERDUE → RETURN_PENDING`; sets `return_confirmed_at`; event `RETURN_CONFIRMED` (metadata `lateReturn`); audit; notify wardens. |
| `verify_return(p_request_id, p_expected_version)` | assigned warden | `RETURN_PENDING/EXIT_VERIFIED/OVERDUE → RETURNED`; sets `returned_at`; event `RETURN_VERIFIED` (metadata `earlyReturn`/`lateReturn`); audit; notify student. |
| `sweep_overdue()` | any authenticated (system) | Sets `OVERDUE` + `overdue_flagged_at` for `EXIT_VERIFIED` rows past `expected_return_at`; `OVERDUE_FLAGGED` event + audit + notifications; returns count. Idempotent. |
| `request_correction(p_request_id, p_reason, p_proposed_changes)` | owner student / assigned warden / super_admin | Validates allow-listed keys; inserts pending correction; audit. |
| `review_correction(p_correction_id, p_approve, p_note)` | super_admin | Approves → merges allow-listed fields into `corrected_fields`, or rejects; audit both. |
| `create_hostel`, `update_hostel`, `archive_hostel`, `assign_warden`, `set_profile_status`, `update_settings` (MVP: RLS direct write for super admin where simpler; sensitive ones via RPC) | super_admin | Audited. |

**Concurrency:** every request RPC starts with `select … from exit_requests
where id = p_request_id for update`, then checks state and `version =
p_expected_version` else `VERSION_CONFLICT`. The partial unique index makes
duplicate-submit races impossible even under concurrent RPCs (unique violation
is mapped to `DUPLICATE_ACTIVE_REQUEST`).

## 5. Triggers

| Trigger | Table | Behaviour |
| --- | --- | --- |
| `set_updated_at` | most tables | updates `updated_at = now()` |
| `profiles_guard` | profiles | blocks role/status/email change unless super admin / service role |
| `profiles_create_preferences` | profiles after insert | inserts default `user_preferences` row |
| `movement_events_append_only` | movement_events | raises on UPDATE/DELETE |
| `audit_logs_append_only` | administrative_audit_logs | raises on UPDATE/DELETE |
| `exit_requests_guard` | exit_requests | blocks direct lifecycle edits outside definer functions (belt-and-braces with revoked grants) |

## 6. Indexes (summary)

- `exit_requests`: `(student_id, state)`, `(hostel_id, state)`,
  `(state, expected_return_at)`, partial unique active-per-student.
- `movement_events`: `(student_id, occurred_at desc)`, `(hostel_id, occurred_at desc)`, `(request_id)`.
- `notifications`: `(recipient_profile_id, read_at)`, `(created_at desc)`.
- `administrative_audit_logs`: `(created_at desc)`, `(entity_type, entity_id)`, `(actor_profile_id)`.
- `students`: `(hostel_id)`, `(room_id)`, `(department_id)`, `(roll_no)` unique.
- `hostel_rooms`: `(hostel_id)`, unique `(hostel_id, room_number)`.

## 7. Data retention

| Data | Default retention | Mechanism |
| --- | --- | --- |
| Exit requests + movement events | 1095 days (3 years) after closure (institution configurable) | Scheduled purge job in production (Phase 3); never client-triggered; audit logs retained 5 years. |
| Notifications | 180 days | purge job |
| Audit logs | 5 years, append-only | archive export then purge |
| Evidence photos | Until request closure + 90 days (if enabled) | storage lifecycle policy |
| Demo data | Browser localStorage only | cleared by "Reset demo data" / browser storage clear |

Details and legal responsibilities: `DATA_RETENTION_POLICY.md`.


## 8. Integration API RPCs (migration `0012_integration_api.sql`)

Read-only exports for `/api/v1/integration/*`, executable only by
`service_role` (revoked from `public`, `anon`, `authenticated`). Each is
`SECURITY DEFINER` with `set search_path = ''`; no direct table grants are
added for `service_role`.

| RPC | Args | Returns |
| --- | --- | --- |
| `integration_students` | `p_query text, p_hostel_id uuid, p_status text, p_limit int=100, p_offset int=0` | `{ items: [...whitelisted student fields], total, limit, offset }`; validates limit 1..500, offset ≥ 0, status `active|inactive`. |
| `integration_requests` | `p_state text, p_hostel_id uuid, p_from timestamptz, p_to timestamptz, p_limit int=100, p_offset int=0` | `{ items: [...request fields], total, limit, offset }`; validates state enum, date range, pagination. |
| `integration_summary` | — | `{ generatedAt, institution, students, hostels, requests{total,active,overdue,byState}, issues, updates }` aggregate counts. |

Tests: `db/tests/11_integration_api.sql` (privilege checks, `anon`/
`authenticated` denial, filters, pagination, validation, summary counts).

## 9. Campus portal migrations `0013`–`0015` (2026-12-30)

### 0013_correction_field.sql
- Adds `issue_reports.correction text NULL` with a check constraint (`char_length(correction) <= 2000`, non-empty when present).
- Replaces `private.issue_report_json(issue_reports, text, text, text)` to include `correction`.
- Replaces `public.submit_issue_report(p_title, p_description, p_category, p_severity, p_page_url, p_user_agent, p_diagnostics, p_kind, p_correction default null)`; old 8-arg signature is dropped, new arg defaults so existing callers remain compatible. Granted to `anon`, `authenticated`.

### 0014_assistant_monitor.sql
- Helpers: `private.is_hostel_manager()` (true when `private.app_role() in ('super_admin','monitor')`), `private.require_hostel_manager()` (raises `FORBIDDEN` unless owner/monitor active).
- Table `public.staff_members`: `id uuid pk`, `hostel_id uuid references hostels on delete cascade`, `full_name`, `role` (`assistant_warden|caretaker|cook|security|housekeeping|maintenance|office`), `employee_id` unique, `phone`, `status` (`active|inactive`), timestamps; RLS select only for active hostel managers; `set_updated_at` + `apply_client_id` triggers; no direct writes (RPC only).
- Owner-only RPCs (`private.require_super_admin()`): `admin_create_monitor(p_full_name, p_email, p_phone, p_profile_id)`, `admin_set_monitor_status(p_profile_id, p_status)`; audited `monitor.create` / `monitor.update`.
- Manager RPCs (`private.require_hostel_manager()`): `manager_create_hostel`, `manager_update_hostel`, `manager_archive_hostel`, `manager_create_warden`, `manager_update_warden`, `manager_set_warden_hostels`, `manager_reset_warden_access`, `manager_generate_warden`, `manager_create_staff`, `manager_generate_staff`, `manager_update_staff`, `manager_assign_staff`; audited (`hostel.*`, `warden.*`, `staff.*`).
- Owner-only governance RPCs remain unchanged (`admin_create_student`, settings, correction review, etc.).

### 0015_modules.sql
- Sequences: `canteen_order_code_seq`, `print_job_code_seq` (start 1001; not directly executable by `public`/`anon`/`authenticated`).
- Table `public.canteen_menu_items`: `id uuid pk`, `name` (2–80), `category` (`breakfast|meals|snacks|beverages`), `price` integer 1–5000, `vegetarian bool`, `available bool`, timestamps. RLS select for any active user; writes via RPC only. Migration inserts 12 default menu items when the table is empty (`c1000000-…-0001..0012`; idli ₹30, masala dosa ₹45, poori ₹40, veg meals ₹70, egg fried rice ₹85, chicken biryani ₹140, samosa ₹15, veg puff ₹20, masala chai ₹12, cold coffee ₹35, lemon soda ₹20, chocolate brownie ₹45 unavailable).
- Table `public.canteen_orders`: `id uuid pk`, `code text unique` (`CQ-1001…`), `ordered_by uuid references profiles`, `hostel_id uuid null references hostels`, `lines jsonb` (1–20 priced lines), `total integer ≥0`, `status` (`placed|preparing|ready|completed|cancelled`), `note` ≤300, `status_updated_by`, timestamps. RLS select own (`ordered_by = auth.uid()`) or manager; writes via RPC only. Indexes on `(ordered_by, created_at desc)` and `(status, created_at desc)`.
- Table `public.print_jobs`: `id uuid pk`, `code text unique` (`PR-1001…`), `submitted_by uuid references profiles`, `hostel_id uuid null`, `file_name` (3–160), `pages` 1–500, `copies` 1–50, `color_mode` (`bw|color`), `sides` (`single|double`), `notes` ≤300, `unit_price >0`, `total >0`, `status` (`submitted|printing|ready|collected|cancelled`), `status_updated_by`, timestamps. RLS select own or manager; writes via RPC only. Indexes on `(submitted_by, created_at desc)` and `(status, created_at desc)`.
- RPCs (all `SECURITY DEFINER set search_path = ''`, granted to `authenticated`): `canteen_place_order(p_items, p_note, p_order_id)` (validates menu availability, computes prices/total server-side, derives `hostel_id` from the student actor, code `CQ-…`), `canteen_update_order_status(p_order_id, p_status)` (strict next status or cancel while non-terminal; manager or owning actor for cancel; audited), `canteen_create_menu_item`, `canteen_update_menu_item`, `canteen_set_menu_item_availability` (manager only), `print_submit_job(p_file_name, p_pages, p_copies, p_color_mode, p_sides, p_notes, p_job_id)` (server price: ₹2/page bw, ₹10/page colour, double-sided halves sheet count, copies multiplier; code `PR-…`), `print_update_job_status(p_job_id, p_status)` (strict next status or cancel; audited).
- Triggers: `set_updated_at` + `apply_client_id` on all three tables. Client-generated UUIDs for orders/jobs/menu items are reconciled via `private.apply_client_id()` (`CLIENT_ID_TABLES` in `src/lib/db/commands-server.ts`).
- Tests: `db/tests/12_correction_field.sql`, `13_assistant_monitor.sql`, `14_modules.sql` (RLS isolation, privileges, server pricing/totals, state transitions, cancel rules, owner-only monitor RPCs, staff/warden hostels, duplicate/validation guards).

## 10. Group exits, rate limits & issue screenshots/follow-ups (`0016`–`0018`, 2026-12-30)

### 0016_group_exit_requests.sql
- Table `public.exit_request_members`: `request_id uuid references exit_requests on delete cascade`, `student_id uuid references students on delete cascade`, `is_lead bool`, `added_by uuid`, `created_at`; primary key `(request_id, student_id)`, index on `student_id`. RLS enabled with select granted to `authenticated`; reads gated by `private.can_read_exit_request(request_id)` (owner student, lead/companion member, assigned warden, super admin/monitor as appropriate).
- Triggers: `seed_exit_request_lead_member` (after insert on `exit_requests` auto-inserts the student as lead), `exit_request_members_limit` (max 6 members incl. lead; raises `VALIDATION`).
- Private helpers: `is_exit_request_member`, `can_read_exit_request` (also used by RLS policies on related reads), `student_has_active_participation(student_id, exclude_request_id)`, `validate_group_member_ids(lead_profile, hostel_id, member_ids)` (same hostel, active, no other active participation, unique, max 5 companions), `sync_group_members`, `notify_request_members`, `mirror_request_notification` trigger mirroring request notifications to all members.
- RPCs (authenticated): `save_exit_draft_v2(..., p_member_ids uuid[])`, `submit_exit_request_v3(..., p_member_ids uuid[])`, `resubmit_exit_request_v2(..., p_member_ids uuid[])`, `search_exit_request_mates(p_query text)` (student-only, same hostel, active, no other active participation, name/roll/room match, ≤20 rows), `exit_request_members_view()` (members joined with student name/roll/room for snapshots). Legacy wrappers `save_exit_draft`, `submit_exit_request_v2`, `resubmit_exit_request` remain for compatibility. Only the lead (owner student) can mutate; warden/owner actions stay on the single request lifecycle.
- Tests: `db/tests/15_group_exit_requests.sql` (schema/privilege/RLS, draft/submit/resubmit member validation, lead-only lifecycle, notification mirroring, mate search).

### 0017_rate_limits.sql
- Table `public.api_rate_limit_windows` (`bucket text` 1..200, `window_start timestamptz`, `hits int >=0`, primary key `(bucket, window_start)`); RLS enabled, no grants to `public`/`anon`/`authenticated`.
- RPC `public.consume_rate_limit(p_bucket text, p_limit int, p_window_seconds int, p_now timestamptz default now()) returns jsonb` — `SECURITY DEFINER set search_path = ''`, executable only by `service_role`; atomically counts one hit in the fixed window, rejects over-limit without counting, prunes stale windows, validates arguments, returns `{ allowed, remaining, limit, resetAt }`. Used by `src/lib/rate-limit.ts` with service-role context; hashed keys never include raw IP/email/session.
- Tests: `db/tests/16_rate_limits.sql` (privileges, fixed-window counting/reset, over-limit no-count, validation, cleanup).

### 0018_issue_screenshots_followups.sql
- Table `public.issue_report_screenshots`: `issue_id uuid pk references issue_reports on delete cascade`, `image_data text` (1..1,400,000 chars matching `^data:image/(png|jpeg|webp);base64,...`), `width`/`height` 1..10000, `annotations jsonb` array ≤40 entries and ≤32 KB, timestamps; RLS enabled, no direct grants.
- Table `public.issue_report_followups`: `id uuid pk`, `seq bigint generated always as identity`, `issue_id uuid references issue_reports on delete cascade`, `author_profile_id uuid null references profiles on delete set null`, `author_name` ≤200, `author_role` ≤40, `kind` (`feedback|suggestion`), `body` 3..1200, `created_at`; index `(issue_id, created_at)`; RLS enabled, no direct grants.
- Private helpers: `issue_screenshot_json`, `issue_followup_json`, `issue_followups_json`, `validate_issue_screenshot(jsonb)` (format, size, dimensions, annotation shape/kinds: `arrow` endpoints, `circle` x2/y2, `pin` x/y, `comment` text ≤200; normalized 0..1 coordinates; id 1..64; ≤40), `issue_report_json` extended to include `screenshot` + `followups`.
- RPCs: 10-arg `submit_issue_report(p_title, p_description, p_category, p_severity, p_page_url, p_user_agent, p_diagnostics, p_kind, p_correction, p_screenshot jsonb)` (`anon`/`authenticated`; stores validated screenshot; old 9-arg dropped); `get_issue_report_status(p_reference text)` (`anon`/`authenticated`; public-safe fields only — reference, kind, title, description, category, severity, status, correction, resolutionNote, resolvedAt, createdAt/updatedAt, screenshot, followups; no reporter identity/contact/ids/UA/diagnostics/pageUrl); `add_issue_followup(p_reference text, p_kind text, p_body text)` (`anon`/`authenticated`; requires status `resolved`/`closed`; captures signed-in identity snapshot when available; ≤1200 chars; audit-free public feedback); `owner_delete_issue_screenshot(p_issue_id uuid)` (authenticated but `require_super_admin()` inside; requires resolved/closed and screenshot present; deletes screenshot, audited `issue_report.delete_screenshot`).
- Tests: `db/tests/17_issue_screenshots_followups.sql` (table/privilege isolation, validation formats/annotations, public-safe projection, follow-up gating, identity snapshot, screenshot delete gating + audit).

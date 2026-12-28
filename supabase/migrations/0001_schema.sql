-- HOSTELOS — 0001_schema.sql
-- Full relational schema, enums, constraints, indexes, triggers and audit helper.
-- Fresh-database migration for PostgreSQL 17 (Supabase compatible).

create schema if not exists private;

-- ───────────────────────────── enums ─────────────────────────────
do $$
begin
  if not exists (select 1 from pg_type t join pg_namespace n on n.oid = t.typnamespace
                 where n.nspname = 'public' and t.typname = 'exit_request_state') then
    create type public.exit_request_state as enum (
      'DRAFT', 'PENDING', 'NEEDS_CLARIFICATION', 'APPROVED', 'REJECTED',
      'CANCELLED', 'EXIT_VERIFIED', 'RETURN_PENDING', 'RETURNED', 'OVERDUE'
    );
  end if;
  if not exists (select 1 from pg_type t join pg_namespace n on n.oid = t.typnamespace
                 where n.nspname = 'public' and t.typname = 'reason_category') then
    create type public.reason_category as enum (
      'medical', 'personal', 'family', 'shopping', 'academic', 'official', 'other'
    );
  end if;
  if not exists (select 1 from pg_type t join pg_namespace n on n.oid = t.typnamespace
                 where n.nspname = 'public' and t.typname = 'movement_event_type') then
    create type public.movement_event_type as enum (
      'EXIT_VERIFIED', 'RETURN_VERIFIED', 'RETURN_CONFIRMED', 'OVERDUE_FLAGGED', 'EMERGENCY_REPORTED'
    );
  end if;
  if not exists (select 1 from pg_type t join pg_namespace n on n.oid = t.typnamespace
                 where n.nspname = 'public' and t.typname = 'correction_status') then
    create type public.correction_status as enum ('pending', 'approved', 'rejected');
  end if;
end $$;

-- ───────────────────────────── institution & reference ─────────────────────────────
create table public.institutions (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(btrim(name)) between 2 and 150),
  short_name text not null default '' check (char_length(btrim(short_name)) <= 20),
  timezone text not null default 'Asia/Kolkata',
  academic_year text not null default '',
  address text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- NOTE (deliberate MVP deviation): profiles.id is a UUID primary key WITHOUT a
-- foreign key to auth.users(id). In production Supabase auth.users is owned by
-- GoTrue; admin RPCs create profiles (and would create/invite the auth user via
-- the Auth Admin API or a service-role trigger outside this migration). Keeping
-- the FK out allows the plain PostgreSQL shim tests to run without seeding
-- GoTrue-only columns, while auth.uid() still models the JWT subject.
create table public.profiles (
  id uuid primary key default gen_random_uuid(),
  role text not null check (role in ('super_admin', 'warden', 'student')),
  full_name text not null check (char_length(btrim(full_name)) between 2 and 100),
  email text not null check (char_length(btrim(email)) >= 3 and position('@' in email) > 1),
  phone text not null default '',
  status text not null default 'active' check (status in ('active', 'inactive')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint profiles_email_key unique (email)
);
create unique index profiles_email_lower_idx on public.profiles (lower(email));

create table public.user_preferences (
  profile_id uuid primary key references public.profiles(id) on delete cascade,
  language text not null default 'en' check (language in ('en', 'te', 'hi')),
  warden_mode text not null default 'easy' check (warden_mode in ('easy', 'advanced')),
  large_text boolean not null default false,
  high_contrast boolean not null default false,
  reduced_motion boolean not null default false,
  voice_guidance boolean not null default false,
  audio_feedback boolean not null default false,
  tutorials_seen text[] not null default '{}'::text[],
  updated_at timestamptz not null default now()
);

create table public.system_settings (
  institution_id uuid primary key references public.institutions(id) on delete cascade,
  grace_minutes integer not null default 15 check (grace_minutes >= 0),
  max_active_requests integer not null default 1 check (max_active_requests between 1 and 3),
  emergency_requires_approval boolean not null default true,
  retention_days integer not null default 1095 check (retention_days > 0),
  approval_sla_minutes integer not null default 60 check (approval_sla_minutes > 0),
  notification_rules jsonb not null default
    '{"overdueAlerts": true, "pendingAlerts": true, "emergencyAlerts": true, "dailyDigest": false}'::jsonb,
  updated_by uuid references public.profiles(id) on delete set null,
  updated_at timestamptz not null default now(),
  check (jsonb_typeof(notification_rules) = 'object')
);

create table public.campuses (
  id uuid primary key default gen_random_uuid(),
  institution_id uuid not null references public.institutions(id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 120),
  address text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint campuses_institution_name_key unique (institution_id, name)
);

create table public.departments (
  id uuid primary key default gen_random_uuid(),
  institution_id uuid not null references public.institutions(id) on delete cascade,
  code text not null check (char_length(btrim(code)) between 1 and 20),
  name text not null check (char_length(btrim(name)) between 1 and 150),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint departments_institution_code_key unique (institution_id, code)
);

create table public.institution_holidays (
  id uuid primary key default gen_random_uuid(),
  institution_id uuid not null references public.institutions(id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 120),
  holiday_date date not null,
  created_at timestamptz not null default now(),
  constraint institution_holidays_unique unique (institution_id, holiday_date, name)
);

-- ───────────────────────────── hostels ─────────────────────────────
create table public.hostels (
  id uuid primary key default gen_random_uuid(),
  campus_id uuid not null references public.campuses(id) on delete restrict,
  name text not null check (char_length(btrim(name)) between 2 and 100),
  code text not null unique check (char_length(btrim(code)) between 2 and 12),
  hostel_type text not null check (hostel_type in ('boys', 'girls', 'pg', 'staff')),
  capacity integer not null check (capacity > 0),
  address text not null default '',
  status text not null default 'active' check (status in ('active', 'archived')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index hostels_code_lower_idx on public.hostels (lower(code));

create table public.hostel_buildings (
  id uuid primary key default gen_random_uuid(),
  hostel_id uuid not null references public.hostels(id) on delete restrict,
  name text not null check (char_length(btrim(name)) between 1 and 100),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint hostel_buildings_hostel_name_key unique (hostel_id, name)
);

create table public.hostel_floors (
  id uuid primary key default gen_random_uuid(),
  building_id uuid not null references public.hostel_buildings(id) on delete restrict,
  name text not null check (char_length(btrim(name)) between 1 and 100),
  level integer not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint hostel_floors_building_name_key unique (building_id, name)
);

create table public.hostel_rooms (
  id uuid primary key default gen_random_uuid(),
  hostel_id uuid not null references public.hostels(id) on delete restrict,
  floor_id uuid not null references public.hostel_floors(id) on delete restrict,
  room_number text not null check (char_length(btrim(room_number)) between 1 and 30),
  capacity integer not null check (capacity > 0),
  room_type text not null default 'standard',
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint hostel_rooms_hostel_number_key unique (hostel_id, room_number)
);
create index hostel_rooms_hostel_id_idx on public.hostel_rooms (hostel_id);

-- ───────────────────────────── people ─────────────────────────────
create table public.wardens (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null unique references public.profiles(id) on delete cascade,
  employee_id text not null unique check (char_length(btrim(employee_id)) between 1 and 40),
  status text not null default 'active' check (status in ('active', 'inactive')),
  training_completed boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.hostel_wardens (
  warden_id uuid not null references public.wardens(id) on delete cascade,
  hostel_id uuid not null references public.hostels(id) on delete cascade,
  assigned_at timestamptz not null default now(),
  primary key (warden_id, hostel_id)
);
create index hostel_wardens_hostel_id_idx on public.hostel_wardens (hostel_id);

create table public.students (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null unique references public.profiles(id) on delete cascade,
  roll_no text not null unique check (char_length(btrim(roll_no)) between 3 and 30),
  department_id uuid not null references public.departments(id) on delete restrict,
  academic_year integer not null check (academic_year between 1 and 6),
  hostel_id uuid not null references public.hostels(id) on delete restrict,
  room_id uuid references public.hostel_rooms(id) on delete set null,
  status text not null default 'active' check (status in ('active', 'inactive')),
  joined_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index students_roll_no_lower_idx on public.students (lower(roll_no));
create index students_hostel_id_idx on public.students (hostel_id);
create index students_room_id_idx on public.students (room_id);
create index students_department_id_idx on public.students (department_id);

create table public.student_guardians (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.students(id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 120),
  relation text not null check (char_length(btrim(relation)) between 1 and 60),
  phone text not null check (char_length(btrim(phone)) between 3 and 30),
  consent_to_notify boolean not null default false,
  created_at timestamptz not null default now()
);
create index student_guardians_student_id_idx on public.student_guardians (student_id);

-- ───────────────────────────── exit workflow ─────────────────────────────
create table public.exit_requests (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.students(id) on delete restrict,
  hostel_id uuid not null references public.hostels(id) on delete restrict,
  destination text not null default '',
  reason_category public.reason_category not null default 'other',
  reason_text text not null default '',
  expected_return_at timestamptz not null,
  notes text not null default '' check (char_length(notes) <= 500),
  has_photo_evidence boolean not null default false,
  is_emergency boolean not null default false,
  state public.exit_request_state not null default 'DRAFT',
  version integer not null default 1 check (version >= 1),
  submitted_at timestamptz,
  decided_at timestamptz,
  exited_at timestamptz,
  return_confirmed_at timestamptz,
  returned_at timestamptz,
  overdue_flagged_at timestamptz,
  cancelled_at timestamptz,
  clarification_requested_at timestamptz,
  decided_by uuid references public.profiles(id) on delete restrict,
  exited_verified_by uuid references public.profiles(id) on delete restrict,
  return_verified_by uuid references public.profiles(id) on delete restrict,
  decision_note text,
  clarification_note text,
  cancel_reason text,
  corrected_fields jsonb not null default '{}'::jsonb check (jsonb_typeof(corrected_fields) = 'object'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  -- Drafts (and cancelled drafts) may be incomplete; submitted/active requests
  -- must satisfy the documented 1..200 destination and 3..1000 reason constraints.
  constraint exit_requests_destination_check
    check (char_length(destination) <= 200
           and (state in ('DRAFT', 'CANCELLED')
                or char_length(btrim(destination)) between 1 and 200)),
  constraint exit_requests_reason_text_check
    check (char_length(reason_text) <= 1000
           and (state in ('DRAFT', 'CANCELLED')
                or char_length(btrim(reason_text)) between 3 and 1000)),
  constraint exit_requests_emergency_reason_check
    check (is_emergency = false or char_length(btrim(reason_text)) >= 3),
  constraint exit_requests_returned_after_exit_check
    check (returned_at is null or (exited_at is not null and returned_at >= exited_at))
);

create unique index one_active_exit_request_per_student
  on public.exit_requests (student_id)
  where state not in ('REJECTED', 'CANCELLED', 'RETURNED');
create index exit_requests_student_state_idx on public.exit_requests (student_id, state);
create index exit_requests_hostel_state_idx on public.exit_requests (hostel_id, state);
create index exit_requests_state_expected_return_idx on public.exit_requests (state, expected_return_at);
create index exit_requests_expected_return_idx on public.exit_requests (expected_return_at);
create index exit_requests_student_created_idx on public.exit_requests (student_id, created_at desc);

create table public.movement_events (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null references public.exit_requests(id) on delete restrict,
  student_id uuid not null references public.students(id) on delete restrict,
  hostel_id uuid not null references public.hostels(id) on delete restrict,
  event_type public.movement_event_type not null,
  actor_profile_id uuid references public.profiles(id) on delete restrict,
  actor_role text not null check (actor_role in ('warden', 'student', 'system', 'super_admin')),
  occurred_at timestamptz not null default now(),
  note text,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index movement_events_student_occurred_idx on public.movement_events (student_id, occurred_at desc);
create index movement_events_hostel_occurred_idx on public.movement_events (hostel_id, occurred_at desc);
create index movement_events_request_id_idx on public.movement_events (request_id);

create table public.correction_requests (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null references public.exit_requests(id) on delete restrict,
  requested_by uuid not null references public.profiles(id) on delete restrict,
  reason text not null check (char_length(btrim(reason)) between 10 and 1000),
  proposed_changes jsonb not null check (
    jsonb_typeof(proposed_changes) = 'object' and proposed_changes <> '{}'::jsonb
  ),
  status public.correction_status not null default 'pending',
  reviewed_by uuid references public.profiles(id) on delete restrict,
  reviewed_at timestamptz,
  review_note text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index correction_requests_request_id_idx on public.correction_requests (request_id);
create index correction_requests_status_idx on public.correction_requests (status);

create table public.administrative_audit_logs (
  id bigint generated always as identity primary key,
  actor_profile_id uuid,
  actor_role text not null default 'system',
  actor_name text not null default 'System',
  action text not null,
  entity_type text not null,
  entity_id text not null,
  summary text not null default '',
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index administrative_audit_logs_created_idx on public.administrative_audit_logs (created_at desc);
create index administrative_audit_logs_entity_idx on public.administrative_audit_logs (entity_type, entity_id);
create index administrative_audit_logs_actor_idx on public.administrative_audit_logs (actor_profile_id);

-- ───────────────────────────── communication & operations ─────────────────────────────
create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  recipient_profile_id uuid not null references public.profiles(id) on delete cascade,
  type text not null check (type in (
    'request_submitted', 'request_approved', 'request_rejected', 'request_clarification',
    'request_cancelled', 'request_resubmitted', 'exit_verified', 'return_confirmed',
    'return_verified', 'overdue_alert', 'overdue_student', 'emergency', 'correction',
    'admin', 'announcement'
  )),
  title text not null,
  body text not null default '',
  link text,
  hostel_id uuid references public.hostels(id) on delete set null,
  request_id uuid references public.exit_requests(id) on delete set null,
  read_at timestamptz,
  created_at timestamptz not null default now()
);
create index notifications_recipient_created_idx on public.notifications (recipient_profile_id, created_at desc);
create index notifications_recipient_read_idx on public.notifications (recipient_profile_id, read_at);

create table public.hostel_announcements (
  id uuid primary key default gen_random_uuid(),
  hostel_id uuid references public.hostels(id) on delete cascade,
  title text not null check (char_length(btrim(title)) between 3 and 120),
  body text not null check (char_length(btrim(body)) between 5 and 2000),
  created_by uuid not null references public.profiles(id) on delete restrict,
  pinned boolean not null default false,
  published_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);
create index hostel_announcements_hostel_idx on public.hostel_announcements (hostel_id, published_at desc);

create table public.visitor_records (
  id uuid primary key default gen_random_uuid(),
  hostel_id uuid not null references public.hostels(id) on delete restrict,
  student_id uuid not null references public.students(id) on delete restrict,
  visitor_name text not null,
  relation text not null,
  purpose text not null,
  check_in_at timestamptz not null default now(),
  check_out_at timestamptz,
  recorded_by uuid references public.profiles(id) on delete restrict,
  created_at timestamptz not null default now()
);
create index visitor_records_hostel_idx on public.visitor_records (hostel_id, check_in_at desc);

create table public.complaints (
  id uuid primary key default gen_random_uuid(),
  hostel_id uuid not null references public.hostels(id) on delete restrict,
  student_id uuid not null references public.students(id) on delete restrict,
  category text not null,
  title text not null,
  description text not null,
  status text not null default 'open' check (status in ('open', 'in_review', 'resolved', 'closed')),
  created_at timestamptz not null default now(),
  resolved_at timestamptz,
  resolution_note text
);
create index complaints_hostel_idx on public.complaints (hostel_id, created_at desc);
create index complaints_student_idx on public.complaints (student_id);

create table public.maintenance_requests (
  id uuid primary key default gen_random_uuid(),
  hostel_id uuid not null references public.hostels(id) on delete restrict,
  room_id uuid references public.hostel_rooms(id) on delete set null,
  raised_by uuid not null references public.profiles(id) on delete restrict,
  title text not null,
  description text not null,
  priority text not null default 'medium' check (priority in ('low', 'medium', 'high')),
  status text not null default 'open' check (status in ('open', 'assigned', 'in_progress', 'resolved')),
  created_at timestamptz not null default now(),
  resolved_at timestamptz
);
create index maintenance_requests_hostel_idx on public.maintenance_requests (hostel_id, created_at desc);

-- ───────────────────────────── trigger functions ─────────────────────────────
drop function if exists private.set_updated_at() cascade;
create function private.set_updated_at() returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

drop function if exists private.append_only_guard() cascade;
create function private.append_only_guard() returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  raise exception 'APPEND_ONLY_VIOLATION';
end;
$$;

drop function if exists private.profiles_guard() cascade;
create function private.profiles_guard() returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid;
  v_session_role text;
  v_jwt_role text;
  v_allowed boolean := false;
begin
  if new.role is not distinct from old.role
     and new.status is not distinct from old.status
     and new.email is not distinct from old.email then
    return new;
  end if;

  v_uid := auth.uid();
  v_session_role := coalesce(current_setting('role', true), 'none');
  v_jwt_role := coalesce(
    nullif(current_setting('request.jwt.claim.role', true), ''),
    (nullif(current_setting('request.jwt.claims', true), '')::jsonb) ->> 'role',
    ''
  );

  if v_session_role in ('none', 'postgres', 'service_role') or v_jwt_role = 'service_role' then
    v_allowed := true;
  elsif v_uid is not null and exists (
    select 1 from public.profiles p
    where p.id = v_uid and p.role = 'super_admin' and p.status = 'active'
  ) then
    v_allowed := true;
  end if;

  if not v_allowed then
    raise exception 'FORBIDDEN: only a super admin or service role may change role, status or email';
  end if;
  return new;
end;
$$;

drop function if exists private.profiles_create_preferences() cascade;
create function private.profiles_create_preferences() returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.user_preferences (profile_id)
  values (new.id)
  on conflict (profile_id) do nothing;
  return new;
end;
$$;

drop function if exists private.exit_requests_guard() cascade;
create function private.exit_requests_guard() returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.state is distinct from old.state
     or new.version is distinct from old.version
     or new.submitted_at is distinct from old.submitted_at
     or new.decided_at is distinct from old.decided_at
     or new.exited_at is distinct from old.exited_at
     or new.return_confirmed_at is distinct from old.return_confirmed_at
     or new.returned_at is distinct from old.returned_at
     or new.overdue_flagged_at is distinct from old.overdue_flagged_at
     or new.cancelled_at is distinct from old.cancelled_at
     or new.clarification_requested_at is distinct from old.clarification_requested_at
     or new.decided_by is distinct from old.decided_by
     or new.exited_verified_by is distinct from old.exited_verified_by
     or new.return_verified_by is distinct from old.return_verified_by
     or new.decision_note is distinct from old.decision_note
     or new.clarification_note is distinct from old.clarification_note
     or new.cancel_reason is distinct from old.cancel_reason
     or new.corrected_fields is distinct from old.corrected_fields
     or new.student_id is distinct from old.student_id
     or new.hostel_id is distinct from old.hostel_id then
    if coalesce(current_setting('hostelos.lifecycle_write', true), '') <> 'on' then
      raise exception 'FORBIDDEN: exit request lifecycle columns may only be changed through RPC functions';
    end if;
  end if;
  return new;
end;
$$;

-- ───────────────────────────── audit helper ─────────────────────────────
drop function if exists private.write_audit(uuid, text, text, text, text, jsonb, text, text) cascade;
create function private.write_audit(
  p_actor_profile_id uuid,
  p_action text,
  p_entity_type text,
  p_entity_id text,
  p_summary text,
  p_metadata jsonb default '{}'::jsonb,
  p_actor_role text default null,
  p_actor_name text default null
) returns bigint
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_role text := p_actor_role;
  v_name text := p_actor_name;
  v_id bigint;
begin
  if p_actor_profile_id is not null and (v_role is null or v_name is null) then
    select p.role, p.full_name
      into v_role, v_name
      from public.profiles p
     where p.id = p_actor_profile_id;
  end if;
  v_role := coalesce(v_role, 'system');
  v_name := coalesce(v_name, 'System');
  insert into public.administrative_audit_logs
    (actor_profile_id, actor_role, actor_name, action, entity_type, entity_id, summary, metadata)
  values
    (p_actor_profile_id, v_role, v_name, p_action, p_entity_type, p_entity_id,
     coalesce(p_summary, ''), coalesce(p_metadata, '{}'::jsonb))
  returning id into v_id;
  return v_id;
end;
$$;

-- ───────────────────────────── triggers ─────────────────────────────
create trigger profiles_guard
  before update on public.profiles
  for each row execute function private.profiles_guard();

create trigger profiles_create_preferences
  after insert on public.profiles
  for each row execute function private.profiles_create_preferences();

create trigger movement_events_append_only
  before update or delete on public.movement_events
  for each row execute function private.append_only_guard();
create trigger movement_events_append_only_truncate
  before truncate on public.movement_events
  for each statement execute function private.append_only_guard();

create trigger audit_logs_append_only
  before update or delete on public.administrative_audit_logs
  for each row execute function private.append_only_guard();
create trigger audit_logs_append_only_truncate
  before truncate on public.administrative_audit_logs
  for each statement execute function private.append_only_guard();

create trigger exit_requests_guard
  before update on public.exit_requests
  for each row execute function private.exit_requests_guard();

do $$
declare
  t text;
  updated_at_tables text[] := array[
    'institutions', 'profiles', 'user_preferences', 'system_settings', 'campuses',
    'departments', 'hostels', 'hostel_buildings', 'hostel_floors', 'hostel_rooms',
    'wardens', 'students', 'exit_requests', 'correction_requests'
  ];
begin
  foreach t in array updated_at_tables loop
    execute format('drop trigger if exists set_updated_at on public.%I', t);
    execute format(
      'create trigger set_updated_at before update on public.%I for each row execute function private.set_updated_at()',
      t
    );
  end loop;
end $$;

-- Keep audit helper internal: only definer RPCs / DB owner may execute it.
revoke all on function private.write_audit(uuid, text, text, text, text, jsonb, text, text) from public;
revoke all on function private.write_audit(uuid, text, text, text, text, jsonb, text, text) from anon, authenticated;
revoke all on schema private from public;

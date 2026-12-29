-- HOSTELOS — 0004_geofence_emergency.sql
-- Phase 2 backend: geofence return verification, expanded reasons + academic
-- sub-categories, emergency events, warden floor/block responsibilities,
-- reminder/escalation settings and policy-aware return verification.
--
-- Compatibility notes:
--  * Existing RPC names/signatures keep working through the new overloads
--    (dropped + recreated with trailing default parameters), so callers that
--    pass the original arguments are unchanged.
--  * `emergency_report(text)` stays the legacy shim (contact warden); the new
--    typed flow is `emergency_report(p_type text, p_note text)` — both args
--    required so a single text argument resolves unambiguously to the shim.

-- ───────────────────────────── 1. enum values ─────────────────────────────
alter type public.reason_category add value if not exists 'college';
alter type public.reason_category add value if not exists 'library';
alter type public.reason_category add value if not exists 'lab';
alter type public.reason_category add value if not exists 'exam';

-- ───────────────────────────── 2. exit_requests additions ─────────────────────────────
alter table public.exit_requests
  add column if not exists academic_subcategory text,
  add column if not exists return_evidence jsonb,
  add column if not exists return_verified_method text,
  add column if not exists return_verification_note text;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'exit_requests_academic_subcategory_check') then
    alter table public.exit_requests add constraint exit_requests_academic_subcategory_check
      check (academic_subcategory is null or academic_subcategory in
        ('classes', 'project', 'internship', 'workshop', 'exam', 'faculty', 'library_research'));
  end if;
  if not exists (select 1 from pg_constraint where conname = 'exit_requests_return_evidence_check') then
    alter table public.exit_requests add constraint exit_requests_return_evidence_check
      check (return_evidence is null or jsonb_typeof(return_evidence) = 'object');
  end if;
  if not exists (select 1 from pg_constraint where conname = 'exit_requests_return_method_check') then
    alter table public.exit_requests add constraint exit_requests_return_method_check
      check (return_verified_method is null or return_verified_method in ('geofence', 'manual_override', 'legacy'));
  end if;
  if not exists (select 1 from pg_constraint where conname = 'exit_requests_return_note_check') then
    alter table public.exit_requests add constraint exit_requests_return_note_check
      check (return_verification_note is null or char_length(return_verification_note) <= 500);
  end if;
end $$;

create index if not exists exit_requests_academic_subcategory_idx
  on public.exit_requests (academic_subcategory) where academic_subcategory is not null;

-- ───────────────────────────── 3. hostel geofence configuration ─────────────────────────────
alter table public.hostels
  add column if not exists latitude double precision,
  add column if not exists longitude double precision,
  add column if not exists geofence_radius_m integer not null default 250,
  add column if not exists accuracy_threshold_m integer not null default 150,
  add column if not exists freshness_threshold_s integer not null default 300,
  add column if not exists manual_verification_policy text not null default 'allow_with_reason';

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'hostels_geofence_pair_check') then
    alter table public.hostels add constraint hostels_geofence_pair_check
      check ((latitude is null) = (longitude is null));
  end if;
  if not exists (select 1 from pg_constraint where conname = 'hostels_geofence_range_check') then
    alter table public.hostels add constraint hostels_geofence_range_check
      check ((latitude is null or (latitude >= -90 and latitude <= 90))
         and (longitude is null or (longitude >= -180 and longitude <= 180)));
  end if;
  if not exists (select 1 from pg_constraint where conname = 'hostels_geofence_radius_check') then
    alter table public.hostels add constraint hostels_geofence_radius_check
      check (geofence_radius_m between 20 and 5000);
  end if;
  if not exists (select 1 from pg_constraint where conname = 'hostels_accuracy_threshold_check') then
    alter table public.hostels add constraint hostels_accuracy_threshold_check
      check (accuracy_threshold_m between 10 and 1000);
  end if;
  if not exists (select 1 from pg_constraint where conname = 'hostels_freshness_threshold_check') then
    alter table public.hostels add constraint hostels_freshness_threshold_check
      check (freshness_threshold_s between 30 and 3600);
  end if;
  if not exists (select 1 from pg_constraint where conname = 'hostels_manual_policy_check') then
    alter table public.hostels add constraint hostels_manual_policy_check
      check (manual_verification_policy in ('allow_with_reason', 'gps_only'));
  end if;
end $$;

-- ───────────────────────────── 4. settings + warden responsibilities ─────────────────────────────
alter table public.system_settings
  add column if not exists emergency_escalation_minutes integer not null default 10,
  add column if not exists return_reminder_lead_minutes integer not null default 30;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'system_settings_escalation_check') then
    alter table public.system_settings add constraint system_settings_escalation_check
      check (emergency_escalation_minutes between 1 and 240);
  end if;
  if not exists (select 1 from pg_constraint where conname = 'system_settings_reminder_check') then
    alter table public.system_settings add constraint system_settings_reminder_check
      check (return_reminder_lead_minutes between 5 and 240);
  end if;
end $$;

alter table public.wardens
  add column if not exists responsibilities jsonb not null default '[]'::jsonb;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'wardens_responsibilities_check') then
    alter table public.wardens add constraint wardens_responsibilities_check
      check (jsonb_typeof(responsibilities) = 'array');
  end if;
end $$;

-- ───────────────────────────── 5. notifications type list ─────────────────────────────
alter table public.notifications drop constraint if exists notifications_type_check;
alter table public.notifications add constraint notifications_type_check check (type in (
  'request_submitted', 'request_approved', 'request_rejected', 'request_clarification',
  'request_cancelled', 'request_resubmitted', 'exit_verified', 'return_confirmed',
  'return_verified', 'overdue_alert', 'overdue_student', 'return_reminder',
  'emergency', 'emergency_acknowledged', 'emergency_resolved', 'emergency_escalated',
  'correction', 'admin', 'announcement'
));

-- ───────────────────────────── 6. emergency_events ─────────────────────────────
create table if not exists public.emergency_events (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.students(id) on delete restrict,
  hostel_id uuid not null references public.hostels(id) on delete restrict,
  emergency_type text not null check (emergency_type in ('medical', 'family', 'safety', 'contact_warden')),
  note text not null default '' check (char_length(note) <= 500),
  status text not null default 'open' check (status in ('open', 'acknowledged', 'resolved')),
  created_at timestamptz not null default now(),
  acknowledged_at timestamptz,
  acknowledged_by uuid references public.profiles(id) on delete restrict,
  resolved_at timestamptz,
  resolved_by uuid references public.profiles(id) on delete restrict,
  resolution_note text check (resolution_note is null or char_length(resolution_note) <= 500),
  escalated_at timestamptz,
  source text not null default 'student-app' check (source = 'student-app'),
  updated_at timestamptz not null default now(),
  constraint emergency_events_ack_check
    check ((acknowledged_at is null and acknowledged_by is null)
        or (acknowledged_at is not null and acknowledged_by is not null)),
  constraint emergency_events_resolve_check
    check ((resolved_at is null and resolved_by is null)
        or (resolved_at is not null and resolved_by is not null and resolved_at >= created_at)),
  constraint emergency_events_lifecycle_check
    check ((status <> 'acknowledged' or acknowledged_at is not null)
       and (status <> 'resolved' or resolved_at is not null))
);

create unique index if not exists one_active_emergency_per_student
  on public.emergency_events (student_id) where status <> 'resolved';
create index if not exists emergency_events_hostel_status_idx
  on public.emergency_events (hostel_id, status);
create index if not exists emergency_events_student_created_idx
  on public.emergency_events (student_id, created_at desc);
create index if not exists emergency_events_created_idx
  on public.emergency_events (created_at desc);

drop trigger if exists set_updated_at on public.emergency_events;
create trigger set_updated_at before update on public.emergency_events
  for each row execute function private.set_updated_at();

create or replace function private.emergency_events_guard() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.student_id is distinct from old.student_id
     or new.hostel_id is distinct from old.hostel_id
     or new.emergency_type is distinct from old.emergency_type
     or new.note is distinct from old.note
     or new.status is distinct from old.status
     or new.acknowledged_at is distinct from old.acknowledged_at
     or new.acknowledged_by is distinct from old.acknowledged_by
     or new.resolved_at is distinct from old.resolved_at
     or new.resolved_by is distinct from old.resolved_by
     or new.resolution_note is distinct from old.resolution_note
     or new.escalated_at is distinct from old.escalated_at then
    if coalesce(current_setting('hostelos.lifecycle_write', true), '') <> 'on' then
      raise exception 'FORBIDDEN: emergency event fields may only be changed through RPC functions';
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists emergency_events_guard on public.emergency_events;
create trigger emergency_events_guard
  before update on public.emergency_events
  for each row execute function private.emergency_events_guard();

-- ───────────────────────────── 7. guards ─────────────────────────────
create or replace function private.exit_requests_guard() returns trigger
language plpgsql security definer set search_path = '' as $$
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
     or new.hostel_id is distinct from old.hostel_id
     or new.academic_subcategory is distinct from old.academic_subcategory
     or new.return_evidence is distinct from old.return_evidence
     or new.return_verified_method is distinct from old.return_verified_method
     or new.return_verification_note is distinct from old.return_verification_note then
    if coalesce(current_setting('hostelos.lifecycle_write', true), '') <> 'on' then
      raise exception 'FORBIDDEN: exit request lifecycle columns may only be changed through RPC functions';
    end if;
  end if;
  return new;
end;
$$;

-- ───────────────────────────── 8. emergency_events RLS ─────────────────────────────
alter table public.emergency_events enable row level security;
revoke all on public.emergency_events from public, anon, authenticated;
grant select on public.emergency_events to authenticated;
grant all on public.emergency_events to service_role;

drop policy if exists emergency_events_select on public.emergency_events;
create policy emergency_events_select on public.emergency_events
  for select to authenticated
  using (
    private.is_active_user() and (
      private.is_super_admin()
      or private.is_student_owner(student_id)
      or private.is_warden_for_hostel(hostel_id)
    )
  );

-- ───────────────────────────── 9. private helpers ─────────────────────────────
create or replace function private.haversine_meters(
  p_lat1 double precision,
  p_lon1 double precision,
  p_lat2 double precision,
  p_lon2 double precision
) returns double precision
language sql immutable security invoker set search_path = '' as $$
  select 2 * 6371000 * asin(least(1.0, sqrt(
    power(sin(radians(p_lat2 - p_lat1) / 2), 2)
    + cos(radians(p_lat1)) * cos(radians(p_lat2)) * power(sin(radians(p_lon2 - p_lon1) / 2), 2)
  )));
$$;

create or replace function private.normalize_warden_responsibilities(
  p_responsibilities jsonb,
  p_hostel_ids uuid[]
) returns jsonb
language plpgsql immutable security invoker set search_path = '' as $$
declare
  v_item jsonb;
  v_hostel_text text;
  v_hostel uuid;
  v_floors jsonb;
  v_floor text;
  v_out jsonb := '[]'::jsonb;
  v_seen uuid[] := '{}'::uuid[];
  v_floors_out jsonb;
  v_floor_seen text[];
begin
  if p_responsibilities is null then
    return '[]'::jsonb;
  end if;
  if jsonb_typeof(p_responsibilities) <> 'array' then
    raise exception 'VALIDATION: responsibilities';
  end if;
  if jsonb_array_length(p_responsibilities) > 50 then
    raise exception 'VALIDATION: responsibilities';
  end if;
  for v_item in select value from jsonb_array_elements(p_responsibilities) loop
    if jsonb_typeof(v_item) <> 'object' then
      raise exception 'VALIDATION: responsibilities';
    end if;
    v_hostel_text := v_item ->> 'hostelId';
    if v_hostel_text is null
       or v_hostel_text !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
      raise exception 'VALIDATION: responsibilities';
    end if;
    v_hostel := v_hostel_text::uuid;
    if not (v_hostel = any(coalesce(p_hostel_ids, '{}'::uuid[]))) then
      raise exception 'VALIDATION: responsibilities';
    end if;
    if v_hostel = any(v_seen) then
      raise exception 'VALIDATION: responsibilities';
    end if;
    v_seen := array_append(v_seen, v_hostel);
    v_floors := coalesce(v_item -> 'floors', '[]'::jsonb);
    if jsonb_typeof(v_floors) <> 'array' or jsonb_array_length(v_floors) > 100 then
      raise exception 'VALIDATION: responsibilities';
    end if;
    v_floors_out := '[]'::jsonb;
    v_floor_seen := '{}'::text[];
    for v_floor in select jsonb_array_elements_text(v_floors) loop
      v_floor := btrim(coalesce(v_floor, ''));
      if char_length(v_floor) < 1 or char_length(v_floor) > 50 then
        raise exception 'VALIDATION: responsibilities';
      end if;
      if v_floor = any(v_floor_seen) then
        raise exception 'VALIDATION: responsibilities';
      end if;
      v_floor_seen := array_append(v_floor_seen, v_floor);
      v_floors_out := v_floors_out || to_jsonb(v_floor);
    end loop;
    v_out := v_out || jsonb_build_array(jsonb_build_object('hostelId', lower(v_hostel_text), 'floors', v_floors_out));
  end loop;
  return v_out;
end;
$$;

-- ───────────────────────────── 10. student submit with academic sub-category ─────────────────────────────
drop function if exists public.submit_exit_request_v2(text, public.reason_category, text, timestamptz, text, boolean, text, boolean, text);
create function public.submit_exit_request_v2(
  p_destination text,
  p_reason_category public.reason_category,
  p_reason_text text,
  p_expected_return_at timestamptz,
  p_notes text default null,
  p_has_photo boolean default false,
  p_notes_private text default null,
  p_is_emergency boolean default false,
  p_academic_subcategory text default null
) returns public.exit_requests
language plpgsql security definer set search_path = '' as $$
declare
  v_actor public.profiles;
  v_student public.students;
  v_draft public.exit_requests;
  v_req public.exit_requests;
  v_now timestamptz := now();
  v_constraint text;
  v_sub text := nullif(btrim(coalesce(p_academic_subcategory, '')), '');
begin
  v_actor := private.require_actor();
  if v_actor.role <> 'student' then
    raise exception 'FORBIDDEN: only students can submit exit requests';
  end if;
  select * into v_student from public.students
   where profile_id = v_actor.id and status = 'active';
  if not found then
    raise exception 'FORBIDDEN: only active students can submit exit requests';
  end if;

  if v_sub is not null and v_sub not in
     ('classes', 'project', 'internship', 'workshop', 'exam', 'faculty', 'library_research') then
    raise exception 'VALIDATION: academic_subcategory';
  end if;

  perform private.validate_exit_fields(
    p_destination, p_reason_category, p_reason_text, p_expected_return_at, p_notes, p_is_emergency
  );

  select * into v_draft from public.exit_requests
   where student_id = v_student.id and state = 'DRAFT'
   for update;

  if found then
    perform set_config('hostelos.lifecycle_write', 'on', true);
    update public.exit_requests
       set destination = btrim(p_destination),
           reason_category = p_reason_category,
           academic_subcategory = v_sub,
           reason_text = btrim(p_reason_text),
           expected_return_at = p_expected_return_at,
           notes = btrim(coalesce(p_notes, '')),
           has_photo_evidence = coalesce(p_has_photo, false),
           is_emergency = coalesce(p_is_emergency, false),
           state = 'PENDING',
           version = version + 1,
           submitted_at = v_now,
           updated_at = v_now
     where id = v_draft.id
     returning * into v_req;
    perform set_config('hostelos.lifecycle_write', 'off', true);
  else
    begin
      insert into public.exit_requests
        (student_id, hostel_id, destination, reason_category, academic_subcategory, reason_text,
         expected_return_at, notes, has_photo_evidence, is_emergency, state, version, submitted_at)
      values
        (v_student.id, v_student.hostel_id, btrim(p_destination), p_reason_category, v_sub,
         btrim(p_reason_text), p_expected_return_at, btrim(coalesce(p_notes, '')),
         coalesce(p_has_photo, false), coalesce(p_is_emergency, false), 'PENDING', 1, v_now)
      returning * into v_req;
    exception when unique_violation then
      get stacked diagnostics v_constraint = constraint_name;
      if v_constraint = 'one_active_exit_request_per_student' then
        raise exception 'DUPLICATE_ACTIVE_REQUEST: student already has an active exit request';
      else
        raise;
      end if;
    end;
  end if;

  perform private.write_audit(
    v_actor.id, 'request.submit', 'exit_request', v_req.id::text,
    format('%s submitted an exit request to %s', v_actor.full_name, v_req.destination),
    jsonb_build_object('category', v_req.reason_category, 'hostelId', v_req.hostel_id,
                       'emergency', v_req.is_emergency, 'academicSubcategory', v_req.academic_subcategory)
  );
  perform private.notify_wardens(
    v_req.hostel_id, 'request_submitted',
    'New exit request: ' || v_actor.full_name,
    v_req.reason_category::text || ' · ' || v_req.destination,
    '/warden/going-out', v_req.id
  );
  if v_req.is_emergency then
    perform private.notify_wardens(
      v_req.hostel_id, 'emergency',
      'Emergency exit request: ' || v_actor.full_name,
      v_req.reason_text, '/warden/going-out', v_req.id
    );
  end if;
  return v_req;
end;
$$;

-- Legacy 8-argument signature delegates to v2 (keeps existing callers working).
create or replace function public.submit_exit_request(
  p_destination text,
  p_reason_category public.reason_category,
  p_reason_text text,
  p_expected_return_at timestamptz,
  p_notes text default null,
  p_has_photo boolean default false,
  p_notes_private text default null,
  p_is_emergency boolean default false
) returns public.exit_requests
language sql security definer set search_path = '' as $$
  select public.submit_exit_request_v2(
    p_destination, p_reason_category, p_reason_text, p_expected_return_at,
    p_notes, p_has_photo, p_notes_private, p_is_emergency, null
  );
$$;

-- ───────────────────────────── 11. geofence-aware confirm_return ─────────────────────────────
drop function if exists public.confirm_return(uuid, integer);
create function public.confirm_return(
  p_request_id uuid,
  p_expected_version integer,
  p_location jsonb default null
) returns public.exit_requests
language plpgsql security definer set search_path = '' as $$
declare
  v_actor public.profiles;
  v_student public.students;
  v_req public.exit_requests;
  v_hostel public.hostels;
  v_now timestamptz := now();
  v_late boolean;
  v_has_geofence boolean;
  v_lat double precision;
  v_lng double precision;
  v_accuracy double precision;
  v_captured timestamptz;
  v_age_s double precision;
  v_distance double precision;
  v_radius integer;
  v_max_accuracy integer;
  v_freshness integer;
  v_location_evidence jsonb;
  v_evidence jsonb;
  v_event_meta jsonb;
  v_audit_meta jsonb;
  v_warden_body text;
begin
  v_actor := private.require_actor();
  select * into v_req from public.exit_requests where id = p_request_id for update;
  if not found then raise exception 'NOT_FOUND: exit request not found'; end if;

  if v_actor.role <> 'student' then
    raise exception 'FORBIDDEN: only the owner student can confirm return';
  end if;
  select * into v_student from public.students
   where profile_id = v_actor.id and status = 'active';
  if not found or v_student.id <> v_req.student_id then
    raise exception 'FORBIDDEN: only the owner student can confirm return';
  end if;

  if v_req.version <> p_expected_version then
    raise exception 'VERSION_CONFLICT: request was updated; refresh and try again';
  end if;
  if v_req.state not in ('EXIT_VERIFIED', 'OVERDUE') then
    raise exception 'INVALID_TRANSITION: cannot confirm return from %', v_req.state;
  end if;

  select * into v_hostel from public.hostels where id = v_req.hostel_id;
  v_has_geofence := found and v_hostel.latitude is not null and v_hostel.longitude is not null;

  if v_has_geofence then
    -- Independent server-side validation of the submitted location fix:
    -- configured -> validity -> freshness -> accuracy -> distance.
    if p_location is null or jsonb_typeof(p_location) <> 'object' then
      raise exception 'GEOFENCE_REQUIRED: turn on location and capture your current position to confirm your return';
    end if;
    begin
      v_lat := (p_location ->> 'latitude')::double precision;
      v_lng := (p_location ->> 'longitude')::double precision;
      v_accuracy := (p_location ->> 'accuracyM')::double precision;
      v_captured := (p_location ->> 'capturedAt')::timestamptz;
    exception when others then
      raise exception 'INVALID_LOCATION: the location reading is not valid';
    end;
    if v_lat is null or v_lng is null or v_accuracy is null or v_captured is null
       or v_lat < -90 or v_lat > 90 or v_lng < -180 or v_lng > 180
       or v_accuracy < 0 or v_accuracy > 100000 then
      raise exception 'INVALID_LOCATION: the location reading is not valid';
    end if;
    v_age_s := extract(epoch from (v_now - v_captured));
    v_freshness := coalesce(v_hostel.freshness_threshold_s, 300);
    if v_age_s > v_freshness then
      raise exception 'STALE_LOCATION: the location reading is too old; refresh your location and try again';
    end if;
    if v_age_s < -120 then
      raise exception 'INVALID_LOCATION: the location timestamp is in the future';
    end if;
    v_distance := private.haversine_meters(v_hostel.latitude, v_hostel.longitude, v_lat, v_lng);
    v_max_accuracy := coalesce(v_hostel.accuracy_threshold_m, 150);
    if v_accuracy > v_max_accuracy then
      raise exception 'LOW_ACCURACY: location accuracy is too low; move to an open area and try again';
    end if;
    v_radius := coalesce(v_hostel.geofence_radius_m, 250);
    if v_distance > v_radius then
      raise exception 'OUTSIDE_GEOFENCE: you are about % m from the hostel gate; the allowed radius is % m',
        round(v_distance)::integer, v_radius;
    end if;
    v_location_evidence := jsonb_build_object(
      'latitude', v_lat,
      'longitude', v_lng,
      'accuracyM', round(v_accuracy)::integer,
      'capturedAt', v_captured,
      'distanceM', round(v_distance)::integer,
      'radiusM', v_radius,
      'eligible', true,
      'reason', 'eligible',
      'submittedAt', v_now,
      'attempt', 1
    );
    v_evidence := jsonb_build_object('location', v_location_evidence, 'method', 'geofence');
    v_event_meta := jsonb_build_object(
      'lateReturn', (v_req.state = 'OVERDUE' or v_req.overdue_flagged_at is not null),
      'source', 'student-app',
      'geofence', jsonb_build_object(
        'configured', true, 'eligible', true,
        'distanceM', round(v_distance)::integer, 'radiusM', v_radius,
        'accuracyM', round(v_accuracy)::integer, 'capturedAt', v_captured, 'reason', 'eligible'
      )
    );
    v_audit_meta := jsonb_build_object(
      'hostelId', v_req.hostel_id,
      'lateReturn', (v_req.state = 'OVERDUE' or v_req.overdue_flagged_at is not null),
      'geofence', jsonb_build_object('eligible', true, 'distanceM', round(v_distance)::integer,
        'accuracyM', round(v_accuracy)::integer)
    );
    v_warden_body := format(
      'Location check passed (about %s m from the hostel). Please confirm the physical return at the gate.',
      round(v_distance)::integer
    );
  else
    v_evidence := jsonb_build_object('location', null, 'method', 'legacy');
    v_event_meta := jsonb_build_object(
      'lateReturn', (v_req.state = 'OVERDUE' or v_req.overdue_flagged_at is not null),
      'source', 'student-app',
      'geofence', jsonb_build_object('configured', false, 'reason', 'not_configured')
    );
    v_audit_meta := jsonb_build_object(
      'hostelId', v_req.hostel_id,
      'lateReturn', (v_req.state = 'OVERDUE' or v_req.overdue_flagged_at is not null),
      'geofence', jsonb_build_object('configured', false)
    );
    v_warden_body := 'Please confirm the return at the gate.';
  end if;
  v_late := (v_req.state = 'OVERDUE' or v_req.overdue_flagged_at is not null);

  perform set_config('hostelos.lifecycle_write', 'on', true);
  update public.exit_requests
     set state = 'RETURN_PENDING', return_confirmed_at = v_now,
         return_evidence = v_evidence,
         version = version + 1, updated_at = v_now
   where id = v_req.id returning * into v_req;
  perform set_config('hostelos.lifecycle_write', 'off', true);

  insert into public.movement_events
    (request_id, student_id, hostel_id, event_type, actor_profile_id, actor_role,
     occurred_at, note, metadata)
  values
    (v_req.id, v_req.student_id, v_req.hostel_id, 'RETURN_CONFIRMED', v_actor.id,
     'student', v_now, null, v_event_meta);

  perform private.write_audit(
    v_actor.id, 'request.confirm_return', 'exit_request', v_req.id::text,
    format('%s confirmed they have returned', v_actor.full_name),
    v_audit_meta
  );
  perform private.notify_wardens(
    v_req.hostel_id, 'return_confirmed',
    v_actor.full_name || ' says they have returned',
    v_warden_body, '/warden/coming-back', v_req.id
  );
  return v_req;
end;
$$;

-- ───────────────────────────── 12. policy-aware verify_return ─────────────────────────────
drop function if exists public.verify_return(uuid, integer);
create function public.verify_return(
  p_request_id uuid,
  p_expected_version integer,
  p_method text default null,
  p_reason text default null
) returns public.exit_requests
language plpgsql security definer set search_path = '' as $$
declare
  v_actor public.profiles;
  v_warden public.wardens;
  v_req public.exit_requests;
  v_hostel public.hostels;
  v_now timestamptz := now();
  v_early boolean;
  v_late boolean;
  v_student_name text;
  v_has_geofence boolean;
  v_prev_evidence jsonb;
  v_has_geo_evidence boolean;
  v_method text;
  v_manual_reason text;
  v_verification_note text;
  v_event_meta jsonb;
  v_summary text;
  v_audit_meta jsonb;
  v_student_body text;
begin
  v_actor := private.require_actor();
  select * into v_req from public.exit_requests where id = p_request_id for update;
  if not found then raise exception 'NOT_FOUND: exit request not found'; end if;

  v_warden := private.require_assigned_warden(v_actor.id, v_req.hostel_id);

  if v_req.version <> p_expected_version then
    raise exception 'VERSION_CONFLICT: request was updated; refresh and try again';
  end if;
  if v_req.state not in ('RETURN_PENDING', 'EXIT_VERIFIED', 'OVERDUE') then
    raise exception 'INVALID_TRANSITION: cannot verify return from %', v_req.state;
  end if;

  select * into v_hostel from public.hostels where id = v_req.hostel_id;
  v_has_geofence := found and v_hostel.latitude is not null and v_hostel.longitude is not null;
  v_prev_evidence := v_req.return_evidence;
  v_has_geo_evidence := v_req.state = 'RETURN_PENDING'
    and (v_prev_evidence is not null)
    and coalesce(v_prev_evidence ->> 'method', '') = 'geofence'
    and coalesce((v_prev_evidence -> 'location' ->> 'eligible')::boolean, false);

  if p_method is not null and p_method not in ('geofence', 'manual_override') then
    raise exception 'VALIDATION: method';
  end if;

  if p_method = 'geofence' then
    if not v_has_geo_evidence then
      raise exception 'GEOFENCE_REQUIRED: the student must first confirm their return with a valid location check';
    end if;
    v_method := 'geofence';
  elsif p_method = 'manual_override' then
    v_method := 'manual_override';
  elsif v_has_geo_evidence then
    v_method := 'geofence';
  elsif not v_has_geofence then
    -- Legacy hostel without geofence configuration keeps the simple flow.
    v_method := 'legacy';
  else
    v_method := 'manual_override';
  end if;

  if v_method = 'manual_override' then
    if v_has_geofence and coalesce(v_hostel.manual_verification_policy, 'allow_with_reason') = 'gps_only' then
      raise exception 'MANUAL_VERIFICATION_BLOCKED: manual override is disabled by hostel policy';
    end if;
    v_manual_reason := btrim(coalesce(p_reason, ''));
    if char_length(v_manual_reason) < 5 then
      raise exception 'REASON_REQUIRED: enter a reason (at least 5 characters) for manual return verification';
    end if;
    v_manual_reason := left(v_manual_reason, 500);
    v_verification_note := v_manual_reason;
  else
    v_manual_reason := null;
    v_verification_note := null;
  end if;

  v_early := (v_now < v_req.expected_return_at);
  v_late := (v_req.state = 'OVERDUE' or v_req.overdue_flagged_at is not null or v_now > v_req.expected_return_at);

  perform set_config('hostelos.lifecycle_write', 'on', true);
  update public.exit_requests
     set state = 'RETURNED', returned_at = v_now, return_verified_by = v_actor.id,
         return_verified_method = v_method,
         return_verification_note = v_verification_note,
         return_evidence = coalesce(v_prev_evidence, '{}'::jsonb) || jsonb_build_object(
           'method', v_method,
           'verifiedAt', v_now,
           'verifiedBy', v_actor.id,
           'verificationNote', v_verification_note
         ),
         version = version + 1, updated_at = v_now
   where id = v_req.id returning * into v_req;
  perform set_config('hostelos.lifecycle_write', 'off', true);

  v_event_meta := jsonb_build_object(
    'earlyReturn', v_early,
    'lateReturn', v_late,
    'source', 'warden-gate',
    'verificationMethod', v_method,
    'manualOverride', (v_method = 'manual_override'),
    'manualReason', v_manual_reason,
    'geofenceDistanceM', v_prev_evidence -> 'location' ->> 'distanceM'
  );

  insert into public.movement_events
    (request_id, student_id, hostel_id, event_type, actor_profile_id, actor_role,
     occurred_at, note, metadata)
  values
    (v_req.id, v_req.student_id, v_req.hostel_id, 'RETURN_VERIFIED', v_actor.id,
     'warden', v_now, v_manual_reason, v_event_meta);

  v_student_name := private.student_name_of(v_req.student_id);
  if v_method = 'manual_override' then
    v_summary := format('%s manually verified %s''s return: %s', v_actor.full_name, v_student_name, v_manual_reason);
  else
    v_summary := format('%s confirmed %s returned', v_actor.full_name, v_student_name);
  end if;
  v_audit_meta := jsonb_build_object(
    'hostelId', v_req.hostel_id, 'lateReturn', v_late, 'method', v_method,
    'manualOverride', (v_method = 'manual_override'), 'manualReason', v_manual_reason
  );
  perform private.write_audit(
    v_actor.id, 'movement.verify_return', 'exit_request', v_req.id::text,
    v_summary, v_audit_meta
  );
  if v_method = 'manual_override' then
    v_student_body := format('Your warden confirmed your return (manual verification: %s). Movement closed.', v_manual_reason);
  else
    v_student_body := 'Your warden confirmed your return. Movement closed.';
  end if;
  perform private.notify_student(
    v_req.student_id, 'return_verified', 'Return verified', v_student_body,
    '/student/requests/' || v_req.id::text, v_req.id
  );
  return v_req;
end;
$$;

-- ───────────────────────────── 13. sweep_overdue + reminders + escalation ─────────────────────────────
create or replace function public.sweep_overdue() returns integer
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_actor public.profiles;
  v_rec public.exit_requests;
  v_row public.exit_requests;
  v_emg public.emergency_events;
  v_count integer := 0;
  v_now timestamptz := now();
  v_student_name text;
  v_hostel_name text;
  v_settings public.system_settings;
  v_tz text := 'Asia/Kolkata';
  v_alert_overdue boolean := true;
  v_lead_minutes integer := 30;
  v_escalation_minutes integer := 10;
begin
  if v_uid is not null then
    v_actor := private.require_actor();
  elsif coalesce(current_setting('role', true), 'none') in ('authenticated', 'anon') then
    raise exception 'NOT_AUTHENTICATED: sign in required';
  end if;

  select * into v_settings from public.system_settings
   where institution_id = (select i.id from public.institutions i order by i.created_at, i.id limit 1);
  if found then
    v_alert_overdue := coalesce((v_settings.notification_rules ->> 'overdueAlerts')::boolean, true);
    v_lead_minutes := coalesce(v_settings.return_reminder_lead_minutes, 30);
    v_escalation_minutes := coalesce(v_settings.emergency_escalation_minutes, 10);
  end if;
  select i.timezone into v_tz from public.institutions i order by i.created_at, i.id limit 1;
  v_tz := coalesce(v_tz, 'Asia/Kolkata');

  perform set_config('hostelos.lifecycle_write', 'on', true);
  for v_rec in
    select * from public.exit_requests
     where state = 'EXIT_VERIFIED' and expected_return_at < v_now
     order by expected_return_at
     for update
  loop
    update public.exit_requests
       set state = 'OVERDUE', overdue_flagged_at = v_now,
           version = version + 1, updated_at = v_now
     where id = v_rec.id returning * into v_row;

    insert into public.movement_events
      (request_id, student_id, hostel_id, event_type, actor_profile_id, actor_role,
       occurred_at, note, metadata)
    values
      (v_row.id, v_row.student_id, v_row.hostel_id, 'OVERDUE_FLAGGED', null,
       'system', v_now, null, jsonb_build_object('source', 'system-sweep'));

    v_student_name := private.student_name_of(v_row.student_id);
    select h.name into v_hostel_name from public.hostels h where h.id = v_row.hostel_id;

    perform private.write_audit(
      null::uuid, 'system.overdue_sweep', 'exit_request', v_row.id::text,
      format('%s flagged overdue (expected back earlier)', v_student_name),
      jsonb_build_object('hostelId', v_row.hostel_id)
    );
    perform private.notify_wardens(
      v_row.hostel_id, 'overdue_alert',
      'Overdue: ' || v_student_name,
      v_row.destination || ' · expected back before now. Please check.',
      '/warden/coming-back', v_row.id
    );
    perform private.notify_super_admins(
      'overdue_alert', 'Overdue student: ' || v_student_name,
      coalesce(v_hostel_name, 'Hostel') || ' · warden notified',
      '/owner/movement', v_row.hostel_id, v_row.id, null
    );
    v_count := v_count + 1;
  end loop;
  perform set_config('hostelos.lifecycle_write', 'off', true);

  -- Expected-return reminders: one notification per request, inside the configured lead window.
  if v_alert_overdue then
    for v_rec in
      select r.* from public.exit_requests r
       where r.state = 'EXIT_VERIFIED'
         and r.expected_return_at > v_now
         and r.expected_return_at <= v_now + make_interval(mins => v_lead_minutes)
         and not exists (
           select 1 from public.notifications n
            where n.type = 'return_reminder' and n.request_id = r.id
         )
       order by r.expected_return_at
    loop
      perform private.notify_student(
        v_rec.student_id, 'return_reminder', 'Return reminder',
        'Expected back at the hostel by '
          || to_char(v_rec.expected_return_at at time zone v_tz, 'DD Mon YYYY, HH24:MI')
          || '. Please confirm your return when you are back.',
        '/student/requests/' || v_rec.id::text, v_rec.id
      );
    end loop;
  end if;

  -- Emergency escalation: unacknowledged open emergencies past the policy window escalate once.
  perform set_config('hostelos.lifecycle_write', 'on', true);
  for v_emg in
    select * from public.emergency_events e
     where e.status = 'open'
       and e.escalated_at is null
       and e.created_at <= v_now - make_interval(mins => v_escalation_minutes)
     order by e.created_at
     for update
  loop
    update public.emergency_events
       set escalated_at = v_now, updated_at = v_now
     where id = v_emg.id returning * into v_emg;
    v_student_name := private.student_name_of(v_emg.student_id);
    select h.name into v_hostel_name from public.hostels h where h.id = v_emg.hostel_id;
    perform private.write_audit(
      null::uuid, 'emergency.escalate', 'emergency', v_emg.id::text,
      format('Emergency %s escalated — not acknowledged within %s min', v_emg.id, v_escalation_minutes),
      jsonb_build_object('hostelId', v_emg.hostel_id, 'emergencyType', v_emg.emergency_type)
    );
    perform private.notify_super_admins(
      'emergency_escalated',
      'Emergency not acknowledged: ' || v_student_name,
      coalesce(v_hostel_name, 'Hostel') || ' · ' || v_emg.emergency_type
        || ' · raised more than ' || v_escalation_minutes || ' min ago',
      '/owner/emergencies', v_emg.hostel_id, null, null
    );
    perform private.notify_wardens(
      v_emg.hostel_id, 'emergency_escalated',
      'Emergency still open: ' || v_student_name,
      'Please acknowledge and respond now. The owner has been notified.',
      '/warden/emergencies', null
    );
  end loop;
  perform set_config('hostelos.lifecycle_write', 'off', true);

  return v_count;
end;
$$;

-- ───────────────────────────── 14. emergency RPCs ─────────────────────────────
-- Legacy one-argument shim (kept for compatibility; behaves as contact_warden
-- and preserves the original notification/audit shape).
create or replace function public.emergency_report(p_note text default null) returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  v_actor public.profiles;
  v_student public.students;
  v_note text := nullif(btrim(coalesce(p_note, '')), '');
  v_hostel_name text;
  v_event public.emergency_events;
  v_body text;
begin
  v_actor := private.require_actor();
  if v_actor.role <> 'student' then
    raise exception 'FORBIDDEN: only students can raise an emergency report';
  end if;
  select * into v_student from public.students
   where profile_id = v_actor.id and status = 'active';
  if not found then
    raise exception 'FORBIDDEN: only active students can raise an emergency report';
  end if;
  if v_note is not null and char_length(v_note) > 500 then
    raise exception 'VALIDATION: note';
  end if;
  if exists (select 1 from public.emergency_events e
              where e.student_id = v_student.id and e.status <> 'resolved') then
    raise exception 'DUPLICATE_ACTIVE_REQUEST: you already have an active emergency report';
  end if;
  begin
    insert into public.emergency_events (student_id, hostel_id, emergency_type, note, status)
    values (v_student.id, v_student.hostel_id, 'contact_warden', coalesce(v_note, ''), 'open')
    returning * into v_event;
  exception when unique_violation then
    raise exception 'DUPLICATE_ACTIVE_REQUEST: you already have an active emergency report';
  end;
  select h.name into v_hostel_name from public.hostels h where h.id = v_student.hostel_id;
  v_body := coalesce(v_note, 'The student requested emergency help. Please contact them immediately.');

  perform private.notify_wardens(
    v_student.hostel_id, 'emergency',
    'Emergency help requested: ' || v_actor.full_name,
    v_body, '/warden/coming-back', null
  );
  perform private.notify_super_admins(
    'emergency', 'Emergency report: ' || v_actor.full_name,
    coalesce(v_hostel_name, 'Hostel') || ' · ' || v_body,
    '/owner/movement', v_student.hostel_id, null, null
  );
  perform private.write_audit(
    v_actor.id, 'emergency.report', 'student', v_student.id::text,
    format('%s raised an emergency help report', v_actor.full_name),
    jsonb_build_object('hostelId', v_student.hostel_id, 'note', v_note, 'emergencyId', v_event.id)
  );
  return true;
end;
$$;

-- Typed emergency report: both arguments are required so a single text
-- argument resolves unambiguously to the legacy shim above.
drop function if exists public.emergency_report(text, text);
create function public.emergency_report(p_type text, p_note text)
returns public.emergency_events
language plpgsql security definer set search_path = '' as $$
declare
  v_actor public.profiles;
  v_student public.students;
  v_type text := btrim(coalesce(p_type, ''));
  v_note text := left(btrim(coalesce(p_note, '')), 500);
  v_body text;
  v_hostel_name text;
  v_event public.emergency_events;
  v_notify_owners boolean := true;
begin
  v_actor := private.require_actor();
  if v_actor.role <> 'student' then
    raise exception 'FORBIDDEN: only students can raise an emergency report';
  end if;
  select * into v_student from public.students
   where profile_id = v_actor.id and status = 'active';
  if not found then
    raise exception 'FORBIDDEN: only active students can raise an emergency report';
  end if;
  if v_type not in ('medical', 'family', 'safety', 'contact_warden') then
    raise exception 'VALIDATION: emergency_type';
  end if;
  if char_length(btrim(coalesce(p_note, ''))) > 500 then
    raise exception 'VALIDATION: note';
  end if;
  if exists (select 1 from public.emergency_events e
              where e.student_id = v_student.id and e.status <> 'resolved') then
    raise exception 'DUPLICATE_ACTIVE_REQUEST: you already have an active emergency report';
  end if;
  begin
    insert into public.emergency_events (student_id, hostel_id, emergency_type, note, status)
    values (v_student.id, v_student.hostel_id, v_type, v_note, 'open')
    returning * into v_event;
  exception when unique_violation then
    raise exception 'DUPLICATE_ACTIVE_REQUEST: you already have an active emergency report';
  end;

  select h.name into v_hostel_name from public.hostels h where h.id = v_student.hostel_id;
  select coalesce((s.notification_rules ->> 'emergencyAlerts')::boolean, true)
    into v_notify_owners
    from public.system_settings s join public.institutions i on i.id = s.institution_id
   order by i.created_at, i.id limit 1;
  v_notify_owners := coalesce(v_notify_owners, true);
  v_body := nullif(v_note, '');
  if v_body is null then
    v_body := 'The student requested emergency help. Please contact them immediately.';
  end if;

  perform private.write_audit(
    v_actor.id, 'emergency.report', 'emergency', v_event.id::text,
    format('%s raised a %s emergency', v_actor.full_name, v_type),
    jsonb_build_object('hostelId', v_student.hostel_id, 'studentId', v_student.id,
                       'emergencyType', v_type, 'note', nullif(v_note, ''))
  );
  perform private.notify_wardens(
    v_student.hostel_id, 'emergency',
    'EMERGENCY (' || v_type || '): ' || v_actor.full_name,
    v_body, '/warden/emergencies', null
  );
  if v_notify_owners then
    perform private.notify_super_admins(
      'emergency',
      'Emergency report (' || v_type || '): ' || v_actor.full_name,
      coalesce(v_hostel_name, 'Hostel') || ' · ' || v_body,
      '/owner/emergencies', v_student.hostel_id, null, null
    );
  end if;
  -- Reassure the student in-app. No external emergency service is contacted automatically.
  perform private.notify_student(
    v_student.id, 'emergency', 'Emergency report sent',
    'Your warden has been alerted. If you are in immediate danger, call local emergency services or the hostel warden office directly. HOSTELOS does not contact external emergency services automatically.',
    '/student/emergency', null
  );
  return v_event;
end;
$$;

create or replace function public.emergency_acknowledge(p_emergency_id uuid)
returns public.emergency_events
language plpgsql security definer set search_path = '' as $$
declare
  v_actor public.profiles;
  v_warden public.wardens;
  v_event public.emergency_events;
  v_now timestamptz := now();
  v_student_name text;
begin
  v_actor := private.require_actor();
  select * into v_event from public.emergency_events where id = p_emergency_id for update;
  if not found then raise exception 'NOT_FOUND: emergency report not found'; end if;
  v_warden := private.require_assigned_warden(v_actor.id, v_event.hostel_id);
  if v_event.status <> 'open' then
    raise exception 'INVALID_TRANSITION: this emergency report has already been acknowledged';
  end if;
  perform set_config('hostelos.lifecycle_write', 'on', true);
  update public.emergency_events
     set status = 'acknowledged', acknowledged_at = v_now, acknowledged_by = v_actor.id,
         updated_at = v_now
   where id = v_event.id returning * into v_event;
  perform set_config('hostelos.lifecycle_write', 'off', true);

  v_student_name := private.student_name_of(v_event.student_id);
  perform private.write_audit(
    v_actor.id, 'emergency.acknowledge', 'emergency', v_event.id::text,
    format('%s acknowledged %s''s %s emergency', v_actor.full_name, v_student_name, v_event.emergency_type),
    jsonb_build_object('hostelId', v_event.hostel_id, 'emergencyType', v_event.emergency_type)
  );
  perform private.notify_student(
    v_event.student_id, 'emergency_acknowledged', 'Warden acknowledged your emergency',
    v_actor.full_name || ' has seen your report and is responding. Keep your phone reachable.',
    '/student/emergency', null
  );
  return v_event;
end;
$$;

create or replace function public.emergency_resolve(
  p_emergency_id uuid,
  p_note text default null
) returns public.emergency_events
language plpgsql security definer set search_path = '' as $$
declare
  v_actor public.profiles;
  v_event public.emergency_events;
  v_now timestamptz := now();
  v_note text := nullif(btrim(coalesce(p_note, '')), '');
  v_student_name text;
begin
  v_actor := private.require_actor();
  select * into v_event from public.emergency_events where id = p_emergency_id for update;
  if not found then raise exception 'NOT_FOUND: emergency report not found'; end if;
  if v_actor.role <> 'super_admin' then
    perform private.require_assigned_warden(v_actor.id, v_event.hostel_id);
  end if;
  if v_event.status = 'resolved' then
    raise exception 'INVALID_TRANSITION: this emergency report is already resolved';
  end if;
  if v_note is not null and char_length(v_note) > 500 then
    raise exception 'VALIDATION: note';
  end if;
  perform set_config('hostelos.lifecycle_write', 'on', true);
  update public.emergency_events
     set status = 'resolved', resolved_at = v_now, resolved_by = v_actor.id,
         resolution_note = v_note, updated_at = v_now
   where id = v_event.id returning * into v_event;
  perform set_config('hostelos.lifecycle_write', 'off', true);

  v_student_name := private.student_name_of(v_event.student_id);
  perform private.write_audit(
    v_actor.id, 'emergency.resolve', 'emergency', v_event.id::text,
    format('%s resolved %s''s %s emergency', v_actor.full_name, v_student_name, v_event.emergency_type),
    jsonb_build_object('hostelId', v_event.hostel_id, 'emergencyType', v_event.emergency_type,
                       'note', v_note)
  );
  perform private.notify_student(
    v_event.student_id, 'emergency_resolved', 'Emergency resolved',
    case when v_note is not null
      then v_actor.full_name || ' marked your emergency as resolved: ' || v_note
      else v_actor.full_name || ' marked your emergency as resolved.'
    end,
    '/student/emergency', null
  );
  return v_event;
end;
$$;

-- ───────────────────────────── 15. warden responsibilities RPCs ─────────────────────────────
drop function if exists public.admin_update_warden(uuid, text, text, text, text, uuid[], text, boolean);
create function public.admin_update_warden(
  p_warden_id uuid,
  p_full_name text default null,
  p_email text default null,
  p_phone text default null,
  p_employee_id text default null,
  p_hostel_ids uuid[] default null,
  p_status text default null,
  p_training_completed boolean default null,
  p_responsibilities jsonb default null
) returns public.wardens
language plpgsql security definer set search_path = '' as $$
declare
  v_actor public.profiles;
  v_warden public.wardens;
  v_profile public.profiles;
  v_name text;
  v_email text;
  v_phone text;
  v_emp text;
  v_fields text[] := '{}';
  v_hostel_ids uuid[];
  v_effective_hostels uuid[];
  v_responsibilities jsonb;
begin
  v_actor := private.require_super_admin();
  select * into v_warden from public.wardens where id = p_warden_id for update;
  if not found then raise exception 'NOT_FOUND: warden not found'; end if;
  select * into v_profile from public.profiles where id = v_warden.profile_id for update;

  if p_full_name is not null then
    v_name := btrim(p_full_name);
    if char_length(v_name) < 2 or char_length(v_name) > 100 then raise exception 'VALIDATION: full_name'; end if;
    v_fields := array_append(v_fields, 'fullName');
  end if;
  if p_email is not null then
    v_email := lower(btrim(p_email));
    if char_length(v_email) < 3 or char_length(v_email) > 200 or position('@' in v_email) <= 1 then raise exception 'VALIDATION: email'; end if;
    if exists (select 1 from public.profiles where id <> v_profile.id and lower(email) = v_email) then raise exception 'VALIDATION: email'; end if;
    v_fields := array_append(v_fields, 'email');
  end if;
  if p_phone is not null then
    v_phone := btrim(p_phone);
    if char_length(v_phone) > 30 then raise exception 'VALIDATION: phone'; end if;
    v_fields := array_append(v_fields, 'phone');
  end if;
  if p_employee_id is not null then
    v_emp := btrim(p_employee_id);
    if char_length(v_emp) < 1 or char_length(v_emp) > 40 then raise exception 'VALIDATION: employee_id'; end if;
    if exists (select 1 from public.wardens where id <> v_warden.id and employee_id = v_emp) then raise exception 'VALIDATION: employee_id'; end if;
    v_fields := array_append(v_fields, 'employeeId');
  end if;
  if p_status is not null then
    if p_status not in ('active', 'inactive') then raise exception 'VALIDATION: status'; end if;
    v_fields := array_append(v_fields, 'status');
  end if;
  if p_training_completed is not null then
    v_fields := array_append(v_fields, 'trainingCompleted');
  end if;
  if p_hostel_ids is not null then
    if exists (
      select 1 from unnest(p_hostel_ids) hid
       where not exists (select 1 from public.hostels h where h.id = hid)
    ) then
      raise exception 'VALIDATION: hostel_ids';
    end if;
    v_fields := array_append(v_fields, 'hostelIds');
    select coalesce(array_agg(distinct hid), '{}'::uuid[]) into v_hostel_ids
      from unnest(p_hostel_ids) hid;
  else
    select coalesce(array_agg(hw.hostel_id), '{}'::uuid[]) into v_hostel_ids
      from public.hostel_wardens hw where hw.warden_id = v_warden.id;
  end if;
  v_effective_hostels := coalesce(v_hostel_ids, '{}'::uuid[]);

  if p_responsibilities is not null then
    v_responsibilities := private.normalize_warden_responsibilities(p_responsibilities, v_effective_hostels);
    v_fields := array_append(v_fields, 'responsibilities');
  elsif p_hostel_ids is not null then
    -- Hostel assignment changed without new responsibilities: drop entries for
    -- hostels the warden is no longer assigned to.
    select coalesce(jsonb_agg(elem), '[]'::jsonb) into v_responsibilities
      from jsonb_array_elements(v_warden.responsibilities) elem
     where (elem ->> 'hostelId')::uuid = any(v_effective_hostels);
  end if;

  update public.profiles
     set full_name = coalesce(v_name, full_name),
         email = coalesce(v_email, email),
         phone = coalesce(v_phone, phone),
         status = coalesce(p_status, status)
   where id = v_profile.id;

  update public.wardens
     set employee_id = coalesce(v_emp, employee_id),
         status = coalesce(p_status, status),
         training_completed = coalesce(p_training_completed, training_completed),
         responsibilities = coalesce(v_responsibilities, responsibilities)
   where id = v_warden.id returning * into v_warden;

  if p_hostel_ids is not null then
    delete from public.hostel_wardens
     where warden_id = v_warden.id and not (hostel_id = any(v_effective_hostels));
    insert into public.hostel_wardens (warden_id, hostel_id, assigned_at)
    select v_warden.id, hid, now() from unnest(v_effective_hostels) hid
    on conflict (warden_id, hostel_id) do nothing;
  end if;

  perform private.write_audit(
    v_actor.id, 'warden.update', 'warden', v_warden.id::text,
    format('Warden updated: %s', coalesce(v_name, v_profile.full_name)),
    jsonb_build_object('fields', to_jsonb(v_fields), 'status', v_warden.status,
                       'hostelIds', coalesce(to_jsonb(v_hostel_ids), '[]'::jsonb),
                       'responsibilities', v_warden.responsibilities)
  );
  return v_warden;
end;
$$;

create or replace function public.admin_set_warden_responsibilities(
  p_warden_id uuid,
  p_responsibilities jsonb
) returns public.wardens
language plpgsql security definer set search_path = '' as $$
declare
  v_actor public.profiles;
  v_warden public.wardens;
  v_hostel_ids uuid[];
  v_responsibilities jsonb;
begin
  v_actor := private.require_super_admin();
  select * into v_warden from public.wardens where id = p_warden_id for update;
  if not found then raise exception 'NOT_FOUND: warden not found'; end if;
  select coalesce(array_agg(hw.hostel_id), '{}'::uuid[]) into v_hostel_ids
    from public.hostel_wardens hw where hw.warden_id = v_warden.id;
  v_responsibilities := private.normalize_warden_responsibilities(
    coalesce(p_responsibilities, '[]'::jsonb), v_hostel_ids
  );
  update public.wardens
     set responsibilities = v_responsibilities
   where id = v_warden.id returning * into v_warden;
  perform private.write_audit(
    v_actor.id, 'warden.update', 'warden', v_warden.id::text,
    format('Warden responsibilities updated: %s', v_warden.employee_id),
    jsonb_build_object('fields', jsonb_build_array('responsibilities'),
                       'responsibilities', v_warden.responsibilities)
  );
  return v_warden;
end;
$$;

-- ───────────────────────────── 16. hostel geofence configuration ─────────────────────────────
drop function if exists public.admin_update_hostel(uuid, text, text, text, integer, text, text, text);
create function public.admin_update_hostel(
  p_hostel_id uuid,
  p_name text default null,
  p_code text default null,
  p_hostel_type text default null,
  p_capacity integer default null,
  p_address text default null,
  p_status text default null,
  p_type text default null,
  p_latitude double precision default null,
  p_longitude double precision default null,
  p_geofence_radius_m integer default null,
  p_accuracy_threshold_m integer default null,
  p_freshness_threshold_s integer default null,
  p_manual_verification_policy text default null,
  p_clear_geofence boolean default false
) returns public.hostels
language plpgsql security definer set search_path = '' as $$
declare
  v_actor public.profiles;
  v_hostel public.hostels;
  v_name text;
  v_code text;
  v_type text := coalesce(nullif(btrim(coalesce(p_hostel_type, '')), ''), nullif(btrim(coalesce(p_type, '')), ''));
  v_address text;
  v_fields text[] := '{}';
begin
  v_actor := private.require_super_admin();
  select * into v_hostel from public.hostels where id = p_hostel_id for update;
  if not found then raise exception 'NOT_FOUND: hostel not found'; end if;

  if p_name is not null then
    v_name := btrim(p_name);
    if char_length(v_name) < 2 or char_length(v_name) > 100 then raise exception 'VALIDATION: name'; end if;
    v_fields := array_append(v_fields, 'name');
  end if;
  if p_code is not null then
    v_code := upper(btrim(p_code));
    if v_code !~ '^[A-Z0-9-]{2,12}$' then raise exception 'VALIDATION: code'; end if;
    if exists (select 1 from public.hostels where id <> p_hostel_id and lower(code) = lower(v_code)) then
      raise exception 'VALIDATION: code';
    end if;
    v_fields := array_append(v_fields, 'code');
  end if;
  if v_type is not null and v_type <> '' then
    if v_type not in ('boys', 'girls', 'pg', 'staff') then raise exception 'VALIDATION: hostel_type'; end if;
    v_fields := array_append(v_fields, 'hostel_type');
  else
    v_type := null;
  end if;
  if p_capacity is not null then
    if p_capacity < 1 or p_capacity > 5000 then raise exception 'VALIDATION: capacity'; end if;
    v_fields := array_append(v_fields, 'capacity');
  end if;
  if p_address is not null then
    v_address := btrim(p_address);
    if char_length(v_address) > 200 then raise exception 'VALIDATION: address'; end if;
    v_fields := array_append(v_fields, 'address');
  end if;
  if p_status is not null then
    if p_status not in ('active', 'archived') then raise exception 'VALIDATION: status'; end if;
    v_fields := array_append(v_fields, 'status');
  end if;

  -- Geofence configuration is validated, never hardcoded.
  if p_clear_geofence and (p_latitude is not null or p_longitude is not null) then
    raise exception 'VALIDATION: geofence';
  end if;
  if (p_latitude is not null) <> (p_longitude is not null) then
    raise exception 'VALIDATION: geofence';
  end if;
  if p_latitude is not null then
    if p_latitude < -90 or p_latitude > 90 or p_longitude < -180 or p_longitude > 180 then
      raise exception 'VALIDATION: geofence';
    end if;
    v_fields := array_append(v_fields, 'geofence');
  end if;
  if p_clear_geofence then
    v_fields := array_append(v_fields, 'geofence');
  end if;
  if p_geofence_radius_m is not null then
    if p_geofence_radius_m < 20 or p_geofence_radius_m > 5000 then
      raise exception 'VALIDATION: geofence_radius_m';
    end if;
    v_fields := array_append(v_fields, 'geofenceRadiusM');
  end if;
  if p_accuracy_threshold_m is not null then
    if p_accuracy_threshold_m < 10 or p_accuracy_threshold_m > 1000 then
      raise exception 'VALIDATION: accuracy_threshold_m';
    end if;
    v_fields := array_append(v_fields, 'accuracyThresholdM');
  end if;
  if p_freshness_threshold_s is not null then
    if p_freshness_threshold_s < 30 or p_freshness_threshold_s > 3600 then
      raise exception 'VALIDATION: freshness_threshold_s';
    end if;
    v_fields := array_append(v_fields, 'freshnessThresholdS');
  end if;
  if p_manual_verification_policy is not null then
    if p_manual_verification_policy not in ('allow_with_reason', 'gps_only') then
      raise exception 'VALIDATION: manual_verification_policy';
    end if;
    v_fields := array_append(v_fields, 'manualVerificationPolicy');
  end if;

  update public.hostels
     set name = coalesce(v_name, name),
         code = coalesce(v_code, code),
         hostel_type = coalesce(v_type, hostel_type),
         capacity = coalesce(p_capacity, capacity),
         address = coalesce(v_address, address),
         status = coalesce(p_status, status),
         latitude = case
           when p_clear_geofence then null
           when p_latitude is not null then p_latitude
           else latitude
         end,
         longitude = case
           when p_clear_geofence then null
           when p_longitude is not null then p_longitude
           else longitude
         end,
         geofence_radius_m = coalesce(p_geofence_radius_m, geofence_radius_m),
         accuracy_threshold_m = coalesce(p_accuracy_threshold_m, accuracy_threshold_m),
         freshness_threshold_s = coalesce(p_freshness_threshold_s, freshness_threshold_s),
         manual_verification_policy = coalesce(p_manual_verification_policy, manual_verification_policy)
   where id = v_hostel.id returning * into v_hostel;

  perform private.write_audit(
    v_actor.id, 'hostel.update', 'hostel', v_hostel.id::text,
    format('Hostel updated: %s (%s)', v_hostel.name, v_hostel.code),
    jsonb_build_object('fields', to_jsonb(v_fields),
                       'geofenceConfigured', (v_hostel.latitude is not null and v_hostel.longitude is not null))
  );
  return v_hostel;
end;
$$;

-- ───────────────────────────── 17. settings ─────────────────────────────
drop function if exists public.admin_update_settings(integer, integer, boolean, integer, integer, jsonb);
create function public.admin_update_settings(
  p_grace_minutes integer default null,
  p_max_active_requests integer default null,
  p_emergency_requires_approval boolean default null,
  p_retention_days integer default null,
  p_approval_sla_minutes integer default null,
  p_notification_rules jsonb default null,
  p_emergency_escalation_minutes integer default null,
  p_return_reminder_lead_minutes integer default null
) returns public.system_settings
language plpgsql security definer set search_path = '' as $$
declare
  v_actor public.profiles;
  v_inst uuid;
  v_settings public.system_settings;
  v_fields text[] := '{}';
begin
  v_actor := private.require_super_admin();
  v_inst := private.primary_institution_id();
  insert into public.system_settings (institution_id) values (v_inst)
  on conflict (institution_id) do nothing;
  select * into v_settings from public.system_settings where institution_id = v_inst for update;

  if p_grace_minutes is not null then
    if p_grace_minutes < 0 or p_grace_minutes > 240 then raise exception 'VALIDATION: grace_minutes'; end if;
    v_fields := array_append(v_fields, 'graceMinutes');
  end if;
  if p_max_active_requests is not null then
    if p_max_active_requests < 1 or p_max_active_requests > 3 then raise exception 'VALIDATION: max_active_requests'; end if;
    v_fields := array_append(v_fields, 'maxActiveRequests');
  end if;
  if p_emergency_requires_approval is not null then
    v_fields := array_append(v_fields, 'emergencyRequiresApproval');
  end if;
  if p_retention_days is not null then
    if p_retention_days < 30 or p_retention_days > 3650 then raise exception 'VALIDATION: retention_days'; end if;
    v_fields := array_append(v_fields, 'retentionDays');
  end if;
  if p_approval_sla_minutes is not null then
    if p_approval_sla_minutes < 5 or p_approval_sla_minutes > 1440 then raise exception 'VALIDATION: approval_sla_minutes'; end if;
    v_fields := array_append(v_fields, 'approvalSlaMinutes');
  end if;
  if p_notification_rules is not null then
    if jsonb_typeof(p_notification_rules) <> 'object' then raise exception 'VALIDATION: notification_rules'; end if;
    v_fields := array_append(v_fields, 'notificationRules');
  end if;
  if p_emergency_escalation_minutes is not null then
    if p_emergency_escalation_minutes < 1 or p_emergency_escalation_minutes > 240 then
      raise exception 'VALIDATION: emergency_escalation_minutes';
    end if;
    v_fields := array_append(v_fields, 'emergencyEscalationMinutes');
  end if;
  if p_return_reminder_lead_minutes is not null then
    if p_return_reminder_lead_minutes < 5 or p_return_reminder_lead_minutes > 240 then
      raise exception 'VALIDATION: return_reminder_lead_minutes';
    end if;
    v_fields := array_append(v_fields, 'returnReminderLeadMinutes');
  end if;

  update public.system_settings
     set grace_minutes = coalesce(p_grace_minutes, grace_minutes),
         max_active_requests = coalesce(p_max_active_requests, max_active_requests),
         emergency_requires_approval = coalesce(p_emergency_requires_approval, emergency_requires_approval),
         retention_days = coalesce(p_retention_days, retention_days),
         approval_sla_minutes = coalesce(p_approval_sla_minutes, approval_sla_minutes),
         notification_rules = case when p_notification_rules is not null
           then notification_rules || p_notification_rules else notification_rules end,
         emergency_escalation_minutes = coalesce(p_emergency_escalation_minutes, emergency_escalation_minutes),
         return_reminder_lead_minutes = coalesce(p_return_reminder_lead_minutes, return_reminder_lead_minutes),
         updated_by = v_actor.id,
         updated_at = now()
   where institution_id = v_inst returning * into v_settings;

  perform private.write_audit(
    v_actor.id, 'settings.update', 'settings', v_inst::text,
    'Institutional settings updated',
    jsonb_build_object('fields', to_jsonb(v_fields))
  );
  return v_settings;
end;
$$;

-- ───────────────────────────── 18. privileges ─────────────────────────────
-- New internal helpers are not callable by API roles.
revoke all on function private.haversine_meters(double precision, double precision, double precision, double precision) from public, anon, authenticated;
revoke all on function private.normalize_warden_responsibilities(jsonb, uuid[]) from public, anon, authenticated;
revoke all on function private.emergency_events_guard() from public, anon, authenticated;
revoke all on function private.exit_requests_guard() from public, anon, authenticated;

-- Public RPCs: revoke from PUBLIC/anon, grant execute to authenticated only.
revoke all on function public.submit_exit_request_v2(text, public.reason_category, text, timestamptz, text, boolean, text, boolean, text) from public, anon;
revoke all on function public.submit_exit_request(text, public.reason_category, text, timestamptz, text, boolean, text, boolean) from public, anon;
revoke all on function public.confirm_return(uuid, integer, jsonb) from public, anon;
revoke all on function public.verify_return(uuid, integer, text, text) from public, anon;
revoke all on function public.emergency_report(text) from public, anon;
revoke all on function public.emergency_report(text, text) from public, anon;
revoke all on function public.emergency_acknowledge(uuid) from public, anon;
revoke all on function public.emergency_resolve(uuid, text) from public, anon;
revoke all on function public.admin_update_warden(uuid, text, text, text, text, uuid[], text, boolean, jsonb) from public, anon;
revoke all on function public.admin_set_warden_responsibilities(uuid, jsonb) from public, anon;
revoke all on function public.admin_update_hostel(uuid, text, text, text, integer, text, text, text, double precision, double precision, integer, integer, integer, text, boolean) from public, anon;
revoke all on function public.admin_update_settings(integer, integer, boolean, integer, integer, jsonb, integer, integer) from public, anon;

grant execute on function public.submit_exit_request_v2(text, public.reason_category, text, timestamptz, text, boolean, text, boolean, text) to authenticated;
grant execute on function public.submit_exit_request(text, public.reason_category, text, timestamptz, text, boolean, text, boolean) to authenticated;
grant execute on function public.confirm_return(uuid, integer, jsonb) to authenticated;
grant execute on function public.verify_return(uuid, integer, text, text) to authenticated;
grant execute on function public.emergency_report(text) to authenticated;
grant execute on function public.emergency_report(text, text) to authenticated;
grant execute on function public.emergency_acknowledge(uuid) to authenticated;
grant execute on function public.emergency_resolve(uuid, text) to authenticated;
grant execute on function public.admin_update_warden(uuid, text, text, text, text, uuid[], text, boolean, jsonb) to authenticated;
grant execute on function public.admin_set_warden_responsibilities(uuid, jsonb) to authenticated;
grant execute on function public.admin_update_hostel(uuid, text, text, text, integer, text, text, text, double precision, double precision, integer, integer, integer, text, boolean) to authenticated;
grant execute on function public.admin_update_settings(integer, integer, boolean, integer, integer, jsonb, integer, integer) to authenticated;

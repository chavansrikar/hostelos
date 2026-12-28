-- HOSTELOS — 0002_functions.sql
-- Security-definer RPCs (set search_path = '') with explicit actor checks.
-- Error contract (SQLSTATE P0001, stable prefixes):
--   FORBIDDEN, INVALID_TRANSITION, VERSION_CONFLICT, DUPLICATE_ACTIVE_REQUEST,
--   VALIDATION: <field>, NOT_AUTHENTICATED, NOT_FOUND

-- ───────────────────────────── internal helpers ─────────────────────────────
create or replace function private.require_actor() returns public.profiles
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid;
  v_profile public.profiles;
begin
  v_uid := auth.uid();
  if v_uid is null then
    raise exception 'NOT_AUTHENTICATED: sign in required';
  end if;
  select * into v_profile from public.profiles where id = v_uid;
  if not found then
    raise exception 'NOT_AUTHENTICATED: no profile for session';
  end if;
  if v_profile.status <> 'active' then
    raise exception 'FORBIDDEN: account is not active';
  end if;
  return v_profile;
end;
$$;

create or replace function private.require_super_admin() returns public.profiles
language plpgsql security definer set search_path = '' as $$
declare
  v_actor public.profiles;
begin
  v_actor := private.require_actor();
  if v_actor.role <> 'super_admin' then
    raise exception 'FORBIDDEN: only a super admin can perform this action';
  end if;
  return v_actor;
end;
$$;

create or replace function private.require_assigned_warden(p_actor_id uuid, p_hostel_id uuid)
returns public.wardens
language plpgsql security definer set search_path = '' as $$
declare
  v_warden public.wardens;
begin
  select * into v_warden
    from public.wardens w
   where w.profile_id = p_actor_id and w.status = 'active';
  if not found then
    raise exception 'FORBIDDEN: active warden profile required';
  end if;
  if not exists (
    select 1 from public.hostel_wardens hw
     where hw.warden_id = v_warden.id and hw.hostel_id = p_hostel_id
  ) then
    raise exception 'FORBIDDEN: warden is not assigned to this hostel';
  end if;
  return v_warden;
end;
$$;

create or replace function private.notify_wardens(
  p_hostel_id uuid, p_type text, p_title text, p_body text, p_link text, p_request_id uuid
) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_recipient uuid;
begin
  for v_recipient in
    select distinct p.id
      from public.hostel_wardens hw
      join public.wardens w on w.id = hw.warden_id
      join public.profiles p on p.id = w.profile_id
     where hw.hostel_id = p_hostel_id
       and w.status = 'active'
       and p.status = 'active'
  loop
    insert into public.notifications
      (recipient_profile_id, type, title, body, link, hostel_id, request_id)
    values
      (v_recipient, p_type, p_title, p_body, p_link, p_hostel_id, p_request_id);
  end loop;
end;
$$;

create or replace function private.notify_super_admins(
  p_type text, p_title text, p_body text, p_link text,
  p_hostel_id uuid, p_request_id uuid, p_exclude_profile_id uuid default null
) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_recipient uuid;
begin
  for v_recipient in
    select p.id from public.profiles p
     where p.role = 'super_admin' and p.status = 'active'
       and (p_exclude_profile_id is null or p.id <> p_exclude_profile_id)
  loop
    insert into public.notifications
      (recipient_profile_id, type, title, body, link, hostel_id, request_id)
    values
      (v_recipient, p_type, p_title, p_body, p_link, p_hostel_id, p_request_id);
  end loop;
end;
$$;

create or replace function private.notify_student(
  p_student_id uuid, p_type text, p_title text, p_body text, p_link text, p_request_id uuid
) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_profile_id uuid;
  v_hostel_id uuid;
begin
  select s.profile_id, s.hostel_id into v_profile_id, v_hostel_id
    from public.students s where s.id = p_student_id;
  if v_profile_id is not null then
    insert into public.notifications
      (recipient_profile_id, type, title, body, link, hostel_id, request_id)
    values
      (v_profile_id, p_type, p_title, p_body, p_link, v_hostel_id, p_request_id);
  end if;
end;
$$;

create or replace function private.student_name_of(p_student_id uuid) returns text
language sql security definer set search_path = '' as $$
  select coalesce(
    (select p.full_name from public.students s join public.profiles p on p.id = s.profile_id
      where s.id = p_student_id),
    'Student');
$$;

create or replace function private.primary_institution_id() returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_id uuid;
begin
  select i.id into v_id from public.institutions i order by i.created_at, i.id limit 1;
  if v_id is null then
    raise exception 'NOT_FOUND: institution not configured';
  end if;
  return v_id;
end;
$$;

create or replace function private.validate_exit_fields(
  p_destination text,
  p_reason_category public.reason_category,
  p_reason_text text,
  p_expected_return_at timestamptz,
  p_notes text,
  p_is_emergency boolean
) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_dest text := btrim(coalesce(p_destination, ''));
  v_reason text := btrim(coalesce(p_reason_text, ''));
  v_notes text := btrim(coalesce(p_notes, ''));
begin
  if char_length(v_dest) < 1 or char_length(v_dest) > 200 then
    raise exception 'VALIDATION: destination';
  end if;
  if p_reason_category is null then
    raise exception 'VALIDATION: reason_category';
  end if;
  if char_length(v_reason) < 3 or char_length(v_reason) > 1000 then
    raise exception 'VALIDATION: reason_text';
  end if;
  if p_expected_return_at is null or p_expected_return_at <= now() then
    raise exception 'VALIDATION: expected_return_at';
  end if;
  if char_length(v_notes) > 500 then
    raise exception 'VALIDATION: notes';
  end if;
  if coalesce(p_is_emergency, false) and char_length(v_reason) < 3 then
    raise exception 'VALIDATION: reason_text';
  end if;
end;
$$;

-- Validates and normalizes the correction patch to the snake_case allow-list.
create or replace function private.normalize_correction_patch(p_changes jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_key text;
  v_text text;
  v_ts timestamptz;
  v_out jsonb := '{}'::jsonb;
begin
  if p_changes is null or jsonb_typeof(p_changes) <> 'object' or p_changes = '{}'::jsonb then
    raise exception 'VALIDATION: proposed_changes';
  end if;
  for v_key in select jsonb_object_keys(p_changes) loop
    if v_key not in ('destination', 'reason_text', 'expected_return_at', 'notes') then
      raise exception 'VALIDATION: proposed_changes';
    end if;
  end loop;

  if p_changes ? 'destination' then
    if jsonb_typeof(p_changes -> 'destination') <> 'string' then
      raise exception 'VALIDATION: destination';
    end if;
    v_text := btrim(p_changes ->> 'destination');
    if char_length(v_text) < 1 or char_length(v_text) > 200 then
      raise exception 'VALIDATION: destination';
    end if;
    v_out := jsonb_set(v_out, '{destination}', to_jsonb(v_text));
  end if;

  if p_changes ? 'reason_text' then
    if jsonb_typeof(p_changes -> 'reason_text') <> 'string' then
      raise exception 'VALIDATION: reason_text';
    end if;
    v_text := btrim(p_changes ->> 'reason_text');
    if char_length(v_text) < 3 or char_length(v_text) > 1000 then
      raise exception 'VALIDATION: reason_text';
    end if;
    v_out := jsonb_set(v_out, '{reason_text}', to_jsonb(v_text));
  end if;

  if p_changes ? 'expected_return_at' then
    if jsonb_typeof(p_changes -> 'expected_return_at') <> 'string' then
      raise exception 'VALIDATION: expected_return_at';
    end if;
    begin
      v_ts := (p_changes ->> 'expected_return_at')::timestamptz;
    exception when others then
      raise exception 'VALIDATION: expected_return_at';
    end;
    v_out := jsonb_set(
      v_out, '{expected_return_at}',
      to_jsonb(to_char(v_ts at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"'))
    );
  end if;

  if p_changes ? 'notes' then
    if jsonb_typeof(p_changes -> 'notes') <> 'string' then
      raise exception 'VALIDATION: notes';
    end if;
    v_text := btrim(p_changes ->> 'notes');
    if char_length(v_text) > 500 then
      raise exception 'VALIDATION: notes';
    end if;
    v_out := jsonb_set(v_out, '{notes}', to_jsonb(v_text));
  end if;

  if v_out = '{}'::jsonb then
    raise exception 'VALIDATION: proposed_changes';
  end if;
  return v_out;
end;
$$;

-- ───────────────────────────── student lifecycle RPCs ─────────────────────────────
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
language plpgsql security definer set search_path = '' as $$
declare
  v_actor public.profiles;
  v_student public.students;
  v_draft public.exit_requests;
  v_req public.exit_requests;
  v_now timestamptz := now();
  v_constraint text;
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
        (student_id, hostel_id, destination, reason_category, reason_text,
         expected_return_at, notes, has_photo_evidence, is_emergency, state,
         version, submitted_at)
      values
        (v_student.id, v_student.hostel_id, btrim(p_destination), p_reason_category,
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
                       'emergency', v_req.is_emergency)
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

create or replace function public.save_exit_draft(
  p_destination text default null,
  p_reason_category public.reason_category default null,
  p_reason_text text default null,
  p_expected_return_at timestamptz default null,
  p_notes text default null,
  p_has_photo boolean default null,
  p_is_emergency boolean default null
) returns public.exit_requests
language plpgsql security definer set search_path = '' as $$
declare
  v_actor public.profiles;
  v_student public.students;
  v_draft public.exit_requests;
  v_req public.exit_requests;
  v_now timestamptz := now();
  v_dest text;
  v_reason text;
  v_notes text;
  v_constraint text;
begin
  v_actor := private.require_actor();
  if v_actor.role <> 'student' then
    raise exception 'FORBIDDEN: only students can save drafts';
  end if;
  select * into v_student from public.students
   where profile_id = v_actor.id and status = 'active';
  if not found then
    raise exception 'FORBIDDEN: only active students can save drafts';
  end if;

  if p_destination is not null then
    v_dest := btrim(p_destination);
    if char_length(v_dest) > 200 then raise exception 'VALIDATION: destination'; end if;
  end if;
  if p_reason_text is not null then
    v_reason := btrim(p_reason_text);
    if char_length(v_reason) > 1000 then raise exception 'VALIDATION: reason_text'; end if;
  end if;
  if p_notes is not null then
    v_notes := btrim(p_notes);
    if char_length(v_notes) > 500 then raise exception 'VALIDATION: notes'; end if;
  end if;
  if coalesce(p_is_emergency, false)
     and char_length(coalesce(v_reason, v_draft.reason_text, '')) < 3 then
    raise exception 'VALIDATION: reason_text';
  end if;

  select * into v_draft from public.exit_requests
   where student_id = v_student.id and state = 'DRAFT'
   for update;

  if found then
    if coalesce(p_is_emergency, v_draft.is_emergency)
       and char_length(coalesce(v_reason, v_draft.reason_text, '')) < 3 then
      raise exception 'VALIDATION: reason_text';
    end if;
    perform set_config('hostelos.lifecycle_write', 'on', true);
    update public.exit_requests
       set destination = coalesce(v_dest, destination),
           reason_category = coalesce(p_reason_category, reason_category),
           reason_text = coalesce(v_reason, reason_text),
           expected_return_at = coalesce(p_expected_return_at, expected_return_at),
           notes = coalesce(v_notes, notes),
           has_photo_evidence = coalesce(p_has_photo, has_photo_evidence),
           is_emergency = coalesce(p_is_emergency, is_emergency),
           version = version + 1,
           updated_at = v_now
     where id = v_draft.id
     returning * into v_req;
    perform set_config('hostelos.lifecycle_write', 'off', true);
  else
    if exists (
      select 1 from public.exit_requests
       where student_id = v_student.id and state not in ('REJECTED', 'CANCELLED', 'RETURNED')
    ) then
      raise exception 'DUPLICATE_ACTIVE_REQUEST: student already has an active exit request';
    end if;
    begin
      insert into public.exit_requests
        (student_id, hostel_id, destination, reason_category, reason_text,
         expected_return_at, notes, has_photo_evidence, is_emergency, state, version)
      values
        (v_student.id, v_student.hostel_id, coalesce(v_dest, ''),
         coalesce(p_reason_category, 'other'::public.reason_category),
         coalesce(v_reason, ''),
         coalesce(p_expected_return_at, v_now + interval '2 hours'),
         coalesce(v_notes, ''), coalesce(p_has_photo, false),
         coalesce(p_is_emergency, false), 'DRAFT', 1)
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
    v_actor.id, 'request.save_draft', 'exit_request', v_req.id::text,
    format('%s saved a draft exit request', v_actor.full_name),
    jsonb_build_object('hostelId', v_req.hostel_id)
  );
  return v_req;
end;
$$;

create or replace function public.resubmit_exit_request(
  p_request_id uuid,
  p_expected_version integer,
  p_destination text,
  p_reason_category public.reason_category,
  p_reason_text text,
  p_expected_return_at timestamptz,
  p_notes text default null,
  p_has_photo boolean default false,
  p_is_emergency boolean default false
) returns public.exit_requests
language plpgsql security definer set search_path = '' as $$
declare
  v_actor public.profiles;
  v_student public.students;
  v_req public.exit_requests;
  v_now timestamptz := now();
begin
  v_actor := private.require_actor();
  select * into v_req from public.exit_requests where id = p_request_id for update;
  if not found then raise exception 'NOT_FOUND: exit request not found'; end if;

  if v_actor.role <> 'student' then
    raise exception 'FORBIDDEN: only the owner student can resubmit this request';
  end if;
  select * into v_student from public.students
   where profile_id = v_actor.id and status = 'active';
  if not found or v_student.id <> v_req.student_id then
    raise exception 'FORBIDDEN: only the owner student can resubmit this request';
  end if;

  if v_req.version <> p_expected_version then
    raise exception 'VERSION_CONFLICT: request was updated; refresh and try again';
  end if;
  if v_req.state <> 'NEEDS_CLARIFICATION' then
    raise exception 'INVALID_TRANSITION: cannot resubmit from %', v_req.state;
  end if;

  perform private.validate_exit_fields(
    p_destination, p_reason_category, p_reason_text, p_expected_return_at, p_notes, p_is_emergency
  );

  perform set_config('hostelos.lifecycle_write', 'on', true);
  update public.exit_requests
     set destination = btrim(p_destination),
         reason_category = p_reason_category,
         reason_text = btrim(p_reason_text),
         expected_return_at = p_expected_return_at,
         notes = btrim(coalesce(p_notes, '')),
         has_photo_evidence = coalesce(p_has_photo, false),
         is_emergency = coalesce(p_is_emergency, false),
         state = 'PENDING',
         version = version + 1,
         submitted_at = v_now,
         updated_at = v_now
   where id = v_req.id
   returning * into v_req;
  perform set_config('hostelos.lifecycle_write', 'off', true);

  perform private.write_audit(
    v_actor.id, 'request.resubmit', 'exit_request', v_req.id::text,
    format('%s answered the warden and resubmitted the request', v_actor.full_name),
    jsonb_build_object('hostelId', v_req.hostel_id)
  );
  perform private.notify_wardens(
    v_req.hostel_id, 'request_resubmitted',
    v_actor.full_name || ' resubmitted a request',
    v_req.reason_category::text || ' · ' || v_req.destination,
    '/warden/going-out', v_req.id
  );
  return v_req;
end;
$$;

create or replace function public.cancel_exit_request(
  p_request_id uuid,
  p_expected_version integer,
  p_reason text default null
) returns public.exit_requests
language plpgsql security definer set search_path = '' as $$
declare
  v_actor public.profiles;
  v_student public.students;
  v_req public.exit_requests;
  v_now timestamptz := now();
  v_reason text := nullif(btrim(coalesce(p_reason, '')), '');
begin
  v_actor := private.require_actor();
  select * into v_req from public.exit_requests where id = p_request_id for update;
  if not found then raise exception 'NOT_FOUND: exit request not found'; end if;

  if v_actor.role <> 'student' then
    raise exception 'FORBIDDEN: only the owner student can cancel this request';
  end if;
  select * into v_student from public.students
   where profile_id = v_actor.id and status = 'active';
  if not found or v_student.id <> v_req.student_id then
    raise exception 'FORBIDDEN: only the owner student can cancel this request';
  end if;

  if v_req.version <> p_expected_version then
    raise exception 'VERSION_CONFLICT: request was updated; refresh and try again';
  end if;
  if v_req.state not in ('DRAFT', 'PENDING', 'NEEDS_CLARIFICATION', 'APPROVED') then
    raise exception 'INVALID_TRANSITION: cannot cancel from %', v_req.state;
  end if;
  if v_reason is not null and char_length(v_reason) > 500 then
    raise exception 'VALIDATION: reason';
  end if;

  perform set_config('hostelos.lifecycle_write', 'on', true);
  update public.exit_requests
     set state = 'CANCELLED',
         cancelled_at = v_now,
         cancel_reason = v_reason,
         version = version + 1,
         updated_at = v_now
   where id = v_req.id
   returning * into v_req;
  perform set_config('hostelos.lifecycle_write', 'off', true);

  perform private.write_audit(
    v_actor.id, 'request.cancel', 'exit_request', v_req.id::text,
    format('%s cancelled an exit request', v_actor.full_name),
    jsonb_build_object('hostelId', v_req.hostel_id)
  );
  perform private.notify_wardens(
    v_req.hostel_id, 'request_cancelled',
    v_actor.full_name || ' cancelled a request',
    v_req.destination || ' · ' || coalesce(v_reason, 'Cancelled by student'),
    '/warden/going-out', v_req.id
  );
  return v_req;
end;
$$;

create or replace function public.decide_exit_request(
  p_request_id uuid,
  p_expected_version integer,
  p_decision text,
  p_note text default null
) returns public.exit_requests
language plpgsql security definer set search_path = '' as $$
declare
  v_actor public.profiles;
  v_warden public.wardens;
  v_req public.exit_requests;
  v_now timestamptz := now();
  v_note text := nullif(btrim(coalesce(p_note, '')), '');
  v_student_name text;
begin
  v_actor := private.require_actor();
  select * into v_req from public.exit_requests where id = p_request_id for update;
  if not found then raise exception 'NOT_FOUND: exit request not found'; end if;

  v_warden := private.require_assigned_warden(v_actor.id, v_req.hostel_id);

  if p_decision is null or p_decision not in ('approve', 'reject', 'clarify') then
    raise exception 'VALIDATION: decision';
  end if;
  if v_req.version <> p_expected_version then
    raise exception 'VERSION_CONFLICT: request was updated; refresh and try again';
  end if;
  if v_req.state <> 'PENDING' then
    raise exception 'INVALID_TRANSITION: cannot % a request in state %', p_decision, v_req.state;
  end if;

  v_student_name := private.student_name_of(v_req.student_id);

  perform set_config('hostelos.lifecycle_write', 'on', true);
  if p_decision = 'approve' then
    update public.exit_requests
       set state = 'APPROVED', decided_at = v_now, decided_by = v_actor.id,
           decision_note = v_note, version = version + 1, updated_at = v_now
     where id = v_req.id returning * into v_req;
    perform set_config('hostelos.lifecycle_write', 'off', true);

    perform private.write_audit(
      v_actor.id, 'request.approve', 'exit_request', v_req.id::text,
      format('%s approved %s''s request', v_actor.full_name, v_student_name),
      jsonb_build_object('hostelId', v_req.hostel_id)
    );
    perform private.notify_student(
      v_req.student_id, 'request_approved', 'Exit request approved',
      v_req.destination || ' · ' ||
        coalesce(v_note, 'Approved. Please confirm at the gate when you leave.'),
      '/student/requests/' || v_req.id::text, v_req.id
    );
  elsif p_decision = 'reject' then
    if v_note is null or char_length(v_note) < 3 then
      raise exception 'VALIDATION: note';
    end if;
    update public.exit_requests
       set state = 'REJECTED', decided_at = v_now, decided_by = v_actor.id,
           decision_note = v_note, version = version + 1, updated_at = v_now
     where id = v_req.id returning * into v_req;
    perform set_config('hostelos.lifecycle_write', 'off', true);

    perform private.write_audit(
      v_actor.id, 'request.reject', 'exit_request', v_req.id::text,
      format('%s rejected %s''s request', v_actor.full_name, v_student_name),
      jsonb_build_object('hostelId', v_req.hostel_id)
    );
    perform private.notify_student(
      v_req.student_id, 'request_rejected', 'Exit request rejected',
      v_req.destination || ' · ' || v_note,
      '/student/requests/' || v_req.id::text, v_req.id
    );
  else
    if v_note is null or char_length(v_note) < 3 then
      raise exception 'VALIDATION: note';
    end if;
    update public.exit_requests
       set state = 'NEEDS_CLARIFICATION', decided_at = v_now, decided_by = v_actor.id,
           clarification_note = v_note, clarification_requested_at = v_now,
           version = version + 1, updated_at = v_now
     where id = v_req.id returning * into v_req;
    perform set_config('hostelos.lifecycle_write', 'off', true);

    perform private.write_audit(
      v_actor.id, 'request.clarify', 'exit_request', v_req.id::text,
      format('%s asked %s for more details', v_actor.full_name, v_student_name),
      jsonb_build_object('hostelId', v_req.hostel_id)
    );
    perform private.notify_student(
      v_req.student_id, 'request_clarification', 'Warden asked a question', v_note,
      '/student/requests/' || v_req.id::text, v_req.id
    );
  end if;
  return v_req;
end;
$$;

create or replace function public.verify_exit(
  p_request_id uuid,
  p_expected_version integer
) returns public.exit_requests
language plpgsql security definer set search_path = '' as $$
declare
  v_actor public.profiles;
  v_warden public.wardens;
  v_req public.exit_requests;
  v_now timestamptz := now();
  v_student_name text;
begin
  v_actor := private.require_actor();
  select * into v_req from public.exit_requests where id = p_request_id for update;
  if not found then raise exception 'NOT_FOUND: exit request not found'; end if;

  v_warden := private.require_assigned_warden(v_actor.id, v_req.hostel_id);

  if v_req.version <> p_expected_version then
    raise exception 'VERSION_CONFLICT: request was updated; refresh and try again';
  end if;
  if v_req.state <> 'APPROVED' then
    raise exception 'INVALID_TRANSITION: cannot verify exit from %', v_req.state;
  end if;

  perform set_config('hostelos.lifecycle_write', 'on', true);
  update public.exit_requests
     set state = 'EXIT_VERIFIED', exited_at = v_now, exited_verified_by = v_actor.id,
         version = version + 1, updated_at = v_now
   where id = v_req.id returning * into v_req;
  perform set_config('hostelos.lifecycle_write', 'off', true);

  insert into public.movement_events
    (request_id, student_id, hostel_id, event_type, actor_profile_id, actor_role,
     occurred_at, note, metadata)
  values
    (v_req.id, v_req.student_id, v_req.hostel_id, 'EXIT_VERIFIED', v_actor.id,
     'warden', v_now, null, jsonb_build_object('source', 'warden-gate'));

  v_student_name := private.student_name_of(v_req.student_id);
  perform private.write_audit(
    v_actor.id, 'movement.verify_exit', 'exit_request', v_req.id::text,
    format('%s confirmed %s went outside', v_actor.full_name, v_student_name),
    jsonb_build_object('hostelId', v_req.hostel_id)
  );
  perform private.notify_student(
    v_req.student_id, 'exit_verified', 'You have left the hostel',
    'Expected back by ' || v_req.expected_return_at::text ||
      '. Confirm your return when you are back.',
    '/student/requests/' || v_req.id::text, v_req.id
  );
  perform private.notify_super_admins(
    'exit_verified', 'Departure verified: ' || v_student_name,
    v_req.destination || ' · ' || v_actor.full_name || ' verified at the gate',
    '/owner/movement', v_req.hostel_id, v_req.id, null
  );
  return v_req;
end;
$$;

create or replace function public.confirm_return(
  p_request_id uuid,
  p_expected_version integer
) returns public.exit_requests
language plpgsql security definer set search_path = '' as $$
declare
  v_actor public.profiles;
  v_student public.students;
  v_req public.exit_requests;
  v_now timestamptz := now();
  v_late boolean;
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

  v_late := (v_req.state = 'OVERDUE' or v_req.overdue_flagged_at is not null);

  perform set_config('hostelos.lifecycle_write', 'on', true);
  update public.exit_requests
     set state = 'RETURN_PENDING', return_confirmed_at = v_now,
         version = version + 1, updated_at = v_now
   where id = v_req.id returning * into v_req;
  perform set_config('hostelos.lifecycle_write', 'off', true);

  insert into public.movement_events
    (request_id, student_id, hostel_id, event_type, actor_profile_id, actor_role,
     occurred_at, note, metadata)
  values
    (v_req.id, v_req.student_id, v_req.hostel_id, 'RETURN_CONFIRMED', v_actor.id,
     'student', v_now, null,
     jsonb_build_object('lateReturn', v_late, 'source', 'student-app'));

  perform private.write_audit(
    v_actor.id, 'request.confirm_return', 'exit_request', v_req.id::text,
    format('%s confirmed they have returned', v_actor.full_name),
    jsonb_build_object('hostelId', v_req.hostel_id, 'lateReturn', v_late)
  );
  perform private.notify_wardens(
    v_req.hostel_id, 'return_confirmed',
    v_actor.full_name || ' says they have returned',
    'Please confirm the return at the gate.', '/warden/coming-back', v_req.id
  );
  return v_req;
end;
$$;

create or replace function public.verify_return(
  p_request_id uuid,
  p_expected_version integer
) returns public.exit_requests
language plpgsql security definer set search_path = '' as $$
declare
  v_actor public.profiles;
  v_warden public.wardens;
  v_req public.exit_requests;
  v_now timestamptz := now();
  v_early boolean;
  v_late boolean;
  v_student_name text;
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

  v_early := (v_now < v_req.expected_return_at);
  v_late := (v_req.state = 'OVERDUE' or v_req.overdue_flagged_at is not null);

  perform set_config('hostelos.lifecycle_write', 'on', true);
  update public.exit_requests
     set state = 'RETURNED', returned_at = v_now, return_verified_by = v_actor.id,
         version = version + 1, updated_at = v_now
   where id = v_req.id returning * into v_req;
  perform set_config('hostelos.lifecycle_write', 'off', true);

  insert into public.movement_events
    (request_id, student_id, hostel_id, event_type, actor_profile_id, actor_role,
     occurred_at, note, metadata)
  values
    (v_req.id, v_req.student_id, v_req.hostel_id, 'RETURN_VERIFIED', v_actor.id,
     'warden', v_now, null,
     jsonb_build_object('earlyReturn', v_early, 'lateReturn', v_late, 'source', 'warden-gate'));

  v_student_name := private.student_name_of(v_req.student_id);
  perform private.write_audit(
    v_actor.id, 'movement.verify_return', 'exit_request', v_req.id::text,
    format('%s confirmed %s returned', v_actor.full_name, v_student_name),
    jsonb_build_object('hostelId', v_req.hostel_id, 'lateReturn', v_late)
  );
  perform private.notify_student(
    v_req.student_id, 'return_verified', 'Return verified',
    'Your warden confirmed your return. Movement closed.',
    '/student/requests/' || v_req.id::text, v_req.id
  );
  return v_req;
end;
$$;

create or replace function public.sweep_overdue() returns integer
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_actor public.profiles;
  v_rec public.exit_requests;
  v_row public.exit_requests;
  v_count integer := 0;
  v_now timestamptz := now();
  v_student_name text;
  v_hostel_name text;
begin
  if v_uid is not null then
    v_actor := private.require_actor();
  elsif coalesce(current_setting('role', true), 'none') in ('authenticated', 'anon') then
    raise exception 'NOT_AUTHENTICATED: sign in required';
  end if;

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
  return v_count;
end;
$$;

-- ───────────────────────────── corrections ─────────────────────────────
create or replace function public.request_correction(
  p_request_id uuid,
  p_reason text,
  p_proposed_changes jsonb
) returns public.correction_requests
language plpgsql security definer set search_path = '' as $$
declare
  v_actor public.profiles;
  v_req public.exit_requests;
  v_patch jsonb;
  v_reason text := btrim(coalesce(p_reason, ''));
  v_allowed boolean := false;
  v_corr public.correction_requests;
  v_keys text[];
  v_student_name text;
begin
  v_actor := private.require_actor();
  select * into v_req from public.exit_requests where id = p_request_id;
  if not found then raise exception 'NOT_FOUND: exit request not found'; end if;

  if v_actor.role = 'super_admin' then
    v_allowed := true;
  elsif v_actor.role = 'warden' then
    v_allowed := exists (
      select 1 from public.wardens w
      join public.hostel_wardens hw on hw.warden_id = w.id
      where w.profile_id = v_actor.id and w.status = 'active'
        and hw.hostel_id = v_req.hostel_id
    );
  elsif v_actor.role = 'student' then
    v_allowed := exists (
      select 1 from public.students s
      where s.profile_id = v_actor.id and s.status = 'active'
        and s.id = v_req.student_id
    );
  end if;
  if not v_allowed then
    raise exception 'FORBIDDEN: you cannot request a correction for this record';
  end if;

  if char_length(v_reason) < 10 or char_length(v_reason) > 1000 then
    raise exception 'VALIDATION: reason';
  end if;
  v_patch := private.normalize_correction_patch(p_proposed_changes);

  insert into public.correction_requests (request_id, requested_by, reason, proposed_changes, status)
  values (v_req.id, v_actor.id, v_reason, v_patch, 'pending')
  returning * into v_corr;

  select array_agg(k order by k) into v_keys from jsonb_object_keys(v_patch) k;
  v_student_name := private.student_name_of(v_req.student_id);
  perform private.write_audit(
    v_actor.id, 'correction.request', 'exit_request', v_req.id::text,
    format('%s requested a correction to %s', v_actor.full_name, array_to_string(v_keys, ', ')),
    jsonb_build_object('correctionId', v_corr.id, 'hostelId', v_req.hostel_id, 'fields', v_keys)
  );
  perform private.notify_super_admins(
    'correction', 'Correction requested by ' || v_actor.full_name,
    v_student_name || ' · ' || array_to_string(v_keys, ', '),
    '/owner/corrections', v_req.hostel_id, v_req.id, v_actor.id
  );
  return v_corr;
end;
$$;

create or replace function public.review_correction(
  p_correction_id uuid,
  p_approve boolean,
  p_note text default null
) returns public.correction_requests
language plpgsql security definer set search_path = '' as $$
declare
  v_actor public.profiles;
  v_corr public.correction_requests;
  v_req public.exit_requests;
  v_patch jsonb;
  v_note text := nullif(btrim(coalesce(p_note, '')), '');
  v_keys text[];
  v_student_name text;
  v_requester_role text;
begin
  v_actor := private.require_super_admin();
  select * into v_corr from public.correction_requests where id = p_correction_id for update;
  if not found then raise exception 'NOT_FOUND: correction request not found'; end if;
  if v_corr.status <> 'pending' then
    raise exception 'INVALID_TRANSITION: correction request was already reviewed';
  end if;
  if v_corr.requested_by = v_actor.id then
    raise exception 'FORBIDDEN: you cannot review your own correction request';
  end if;
  if p_approve is null then
    raise exception 'VALIDATION: approve';
  end if;

  select * into v_req from public.exit_requests where id = v_corr.request_id for update;
  if not found then raise exception 'NOT_FOUND: exit request not found'; end if;

  v_student_name := private.student_name_of(v_req.student_id);
  select p.role into v_requester_role from public.profiles p where p.id = v_corr.requested_by;

  if p_approve then
    v_patch := private.normalize_correction_patch(v_corr.proposed_changes);
    select array_agg(k order by k) into v_keys from jsonb_object_keys(v_patch) k;

    perform set_config('hostelos.lifecycle_write', 'on', true);
    update public.exit_requests
       set corrected_fields = coalesce(corrected_fields, '{}'::jsonb) || v_patch
     where id = v_req.id
     returning * into v_req;
    perform set_config('hostelos.lifecycle_write', 'off', true);

    update public.correction_requests
       set status = 'approved', reviewed_by = v_actor.id, reviewed_at = now(),
           review_note = v_note, updated_at = now()
     where id = v_corr.id returning * into v_corr;

    perform private.write_audit(
      v_actor.id, 'correction.approve', 'exit_request', v_req.id::text,
      format('%s approved a correction to %s', v_actor.full_name, array_to_string(v_keys, ', ')),
      jsonb_build_object('correctionId', v_corr.id, 'hostelId', v_req.hostel_id, 'fields', v_keys)
    );
  else
    update public.correction_requests
       set status = 'rejected', reviewed_by = v_actor.id, reviewed_at = now(),
           review_note = v_note, updated_at = now()
     where id = v_corr.id returning * into v_corr;

    perform private.write_audit(
      v_actor.id, 'correction.reject', 'exit_request', v_req.id::text,
      format('%s rejected a correction request', v_actor.full_name),
      jsonb_build_object('correctionId', v_corr.id, 'hostelId', v_req.hostel_id)
    );
  end if;

  insert into public.notifications
    (recipient_profile_id, type, title, body, link, hostel_id, request_id)
  values (
    v_corr.requested_by, 'correction',
    case when p_approve then 'Correction approved' else 'Correction rejected' end,
    v_student_name || ' · ' || coalesce(
      v_note,
      case when p_approve
        then 'The corrected values are now shown as an audited overlay.'
        else 'No changes were applied.' end),
    case when v_requester_role = 'student'
      then '/student/requests/' || v_req.id::text
      else '/owner/corrections' end,
    v_req.hostel_id, v_req.id
  );
  return v_corr;
end;
$$;

-- ───────────────────────────── admin RPCs (super_admin only) ─────────────────────────────
create or replace function public.admin_create_hostel(
  p_campus_id uuid,
  p_name text,
  p_code text,
  p_hostel_type text default null,
  p_capacity integer default 0,
  p_address text default '',
  p_type text default null
) returns public.hostels
language plpgsql security definer set search_path = '' as $$
declare
  v_actor public.profiles;
  v_name text := btrim(coalesce(p_name, ''));
  v_code text := upper(btrim(coalesce(p_code, '')));
  v_type text := coalesce(nullif(btrim(coalesce(p_hostel_type, '')), ''), btrim(coalesce(p_type, '')));
  v_address text := btrim(coalesce(p_address, ''));
  v_hostel public.hostels;
begin
  v_actor := private.require_super_admin();
  if char_length(v_name) < 2 or char_length(v_name) > 100 then raise exception 'VALIDATION: name'; end if;
  if v_code !~ '^[A-Z0-9-]{2,12}$' then raise exception 'VALIDATION: code'; end if;
  if v_type not in ('boys', 'girls', 'pg', 'staff') then raise exception 'VALIDATION: hostel_type'; end if;
  if p_capacity is null or p_capacity < 1 or p_capacity > 5000 then raise exception 'VALIDATION: capacity'; end if;
  if char_length(v_address) > 200 then raise exception 'VALIDATION: address'; end if;
  if not exists (select 1 from public.campuses where id = p_campus_id) then raise exception 'VALIDATION: campus_id'; end if;
  if exists (select 1 from public.hostels where lower(code) = lower(v_code)) then raise exception 'VALIDATION: code'; end if;

  insert into public.hostels (campus_id, name, code, hostel_type, capacity, address, status)
  values (p_campus_id, v_name, v_code, v_type, p_capacity, v_address, 'active')
  returning * into v_hostel;

  perform private.write_audit(
    v_actor.id, 'hostel.create', 'hostel', v_hostel.id::text,
    format('Hostel created: %s (%s)', v_hostel.name, v_hostel.code),
    jsonb_build_object('capacity', v_hostel.capacity, 'type', v_hostel.hostel_type)
  );
  return v_hostel;
end;
$$;

create or replace function public.admin_update_hostel(
  p_hostel_id uuid,
  p_name text default null,
  p_code text default null,
  p_hostel_type text default null,
  p_capacity integer default null,
  p_address text default null,
  p_status text default null,
  p_type text default null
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

  update public.hostels
     set name = coalesce(v_name, name),
         code = coalesce(v_code, code),
         hostel_type = coalesce(v_type, hostel_type),
         capacity = coalesce(p_capacity, capacity),
         address = coalesce(v_address, address),
         status = coalesce(p_status, status)
   where id = v_hostel.id returning * into v_hostel;

  perform private.write_audit(
    v_actor.id, 'hostel.update', 'hostel', v_hostel.id::text,
    format('Hostel updated: %s (%s)', v_hostel.name, v_hostel.code),
    jsonb_build_object('fields', to_jsonb(v_fields))
  );
  return v_hostel;
end;
$$;

create or replace function public.admin_archive_hostel(
  p_hostel_id uuid,
  p_archived boolean default true
) returns public.hostels
language plpgsql security definer set search_path = '' as $$
declare
  v_actor public.profiles;
  v_hostel public.hostels;
  v_archived boolean := coalesce(p_archived, true);
begin
  v_actor := private.require_super_admin();
  select * into v_hostel from public.hostels where id = p_hostel_id for update;
  if not found then raise exception 'NOT_FOUND: hostel not found'; end if;
  update public.hostels
     set status = case when v_archived then 'archived' else 'active' end
   where id = v_hostel.id returning * into v_hostel;

  perform private.write_audit(
    v_actor.id,
    case when v_archived then 'hostel.archive' else 'hostel.restore' end,
    'hostel', v_hostel.id::text,
    format('%s %s (history kept)', v_hostel.name, case when v_archived then 'archived' else 'restored' end),
    '{}'::jsonb
  );
  return v_hostel;
end;
$$;

create or replace function public.admin_create_warden(
  p_full_name text,
  p_email text,
  p_employee_id text default null,
  p_hostel_ids uuid[] default '{}'::uuid[],
  p_profile_id uuid default null
) returns public.wardens
language plpgsql security definer set search_path = '' as $$
declare
  v_actor public.profiles;
  v_full_name text := btrim(coalesce(p_full_name, ''));
  v_email text := lower(btrim(coalesce(p_email, '')));
  v_emp text := nullif(btrim(coalesce(p_employee_id, '')), '');
  v_hostel_ids uuid[] := coalesce(p_hostel_ids, '{}'::uuid[]);
  v_profile_id uuid;
  v_warden public.wardens;
  v_seq integer;
begin
  v_actor := private.require_super_admin();
  if char_length(v_full_name) < 2 or char_length(v_full_name) > 100 then raise exception 'VALIDATION: full_name'; end if;
  if char_length(v_email) < 3 or char_length(v_email) > 200 or position('@' in v_email) <= 1 then raise exception 'VALIDATION: email'; end if;
  if exists (select 1 from public.profiles where lower(email) = v_email) then raise exception 'VALIDATION: email'; end if;

  if v_emp is null then
    v_seq := 1000 + (select count(*) from public.wardens) + 1;
    v_emp := 'W-' || v_seq::text;
    while exists (select 1 from public.wardens where employee_id = v_emp) loop
      v_seq := v_seq + 1;
      v_emp := 'W-' || v_seq::text;
    end loop;
  else
    if char_length(v_emp) > 40 then raise exception 'VALIDATION: employee_id'; end if;
    if exists (select 1 from public.wardens where employee_id = v_emp) then raise exception 'VALIDATION: employee_id'; end if;
  end if;

  if exists (
    select 1 from unnest(v_hostel_ids) hid
     where not exists (select 1 from public.hostels h where h.id = hid)
  ) then
    raise exception 'VALIDATION: hostel_ids';
  end if;
  select coalesce(array_agg(distinct hid), '{}'::uuid[]) into v_hostel_ids
    from unnest(v_hostel_ids) hid;

  if p_profile_id is null then
    v_profile_id := gen_random_uuid();
  else
    if exists (select 1 from public.profiles where id = p_profile_id) then
      raise exception 'VALIDATION: profile_id';
    end if;
    v_profile_id := p_profile_id;
  end if;

  insert into public.profiles (id, role, full_name, email, phone, status)
  values (v_profile_id, 'warden', v_full_name, v_email, '', 'active');
  insert into public.user_preferences (profile_id) values (v_profile_id)
  on conflict (profile_id) do nothing;

  insert into public.wardens (profile_id, employee_id, status, training_completed)
  values (v_profile_id, v_emp, 'active', false)
  returning * into v_warden;

  insert into public.hostel_wardens (warden_id, hostel_id, assigned_at)
  select v_warden.id, hid, now() from unnest(v_hostel_ids) hid
  on conflict (warden_id, hostel_id) do nothing;

  perform private.write_audit(
    v_actor.id, 'warden.create', 'warden', v_warden.id::text,
    format('Warden created: %s (%s)', v_full_name, v_emp),
    jsonb_build_object('profileId', v_profile_id, 'hostelIds', to_jsonb(v_hostel_ids))
  );
  return v_warden;
end;
$$;

create or replace function public.admin_update_warden(
  p_warden_id uuid,
  p_full_name text default null,
  p_email text default null,
  p_phone text default null,
  p_employee_id text default null,
  p_hostel_ids uuid[] default null,
  p_status text default null,
  p_training_completed boolean default null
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
         training_completed = coalesce(p_training_completed, training_completed)
   where id = v_warden.id returning * into v_warden;

  if p_hostel_ids is not null then
    select coalesce(array_agg(distinct hid), '{}'::uuid[]) into v_hostel_ids
      from unnest(p_hostel_ids) hid;
    delete from public.hostel_wardens
     where warden_id = v_warden.id and not (hostel_id = any(v_hostel_ids));
    insert into public.hostel_wardens (warden_id, hostel_id, assigned_at)
    select v_warden.id, hid, now() from unnest(v_hostel_ids) hid
    on conflict (warden_id, hostel_id) do nothing;
  end if;

  perform private.write_audit(
    v_actor.id, 'warden.update', 'warden', v_warden.id::text,
    format('Warden updated: %s', coalesce(v_name, v_profile.full_name)),
    jsonb_build_object('fields', to_jsonb(v_fields), 'status', v_warden.status,
                       'hostelIds', coalesce(to_jsonb(v_hostel_ids), '[]'::jsonb))
  );
  return v_warden;
end;
$$;

create or replace function public.admin_set_warden_hostels(
  p_warden_id uuid,
  p_hostel_ids uuid[]
) returns public.wardens
language plpgsql security definer set search_path = '' as $$
declare
  v_actor public.profiles;
  v_warden public.wardens;
  v_hostel_ids uuid[] := coalesce(p_hostel_ids, '{}'::uuid[]);
  v_names text;
begin
  v_actor := private.require_super_admin();
  select * into v_warden from public.wardens where id = p_warden_id for update;
  if not found then raise exception 'NOT_FOUND: warden not found'; end if;

  if exists (
    select 1 from unnest(v_hostel_ids) hid
     where not exists (select 1 from public.hostels h where h.id = hid)
  ) then
    raise exception 'VALIDATION: hostel_ids';
  end if;
  select coalesce(array_agg(distinct hid), '{}'::uuid[]) into v_hostel_ids
    from unnest(v_hostel_ids) hid;

  delete from public.hostel_wardens
   where warden_id = v_warden.id and not (hostel_id = any(v_hostel_ids));
  insert into public.hostel_wardens (warden_id, hostel_id, assigned_at)
  select v_warden.id, hid, now() from unnest(v_hostel_ids) hid
  on conflict (warden_id, hostel_id) do nothing;

  select string_agg(h.name, ', ' order by h.name) into v_names
    from public.hostels h where h.id = any(v_hostel_ids);

  perform private.write_audit(
    v_actor.id, 'warden.assign', 'warden', v_warden.id::text,
    format('%s assigned to: %s',
      (select p.full_name from public.profiles p where p.id = v_warden.profile_id),
      coalesce(v_names, 'no hostels')),
    jsonb_build_object('hostelIds', to_jsonb(v_hostel_ids))
  );
  return v_warden;
end;
$$;

create or replace function public.admin_create_student(
  p_full_name text,
  p_roll_no text,
  p_department_id uuid,
  p_year integer default null,
  p_hostel_id uuid default null,
  p_room_id uuid default null,
  p_email text default null,
  p_phone text default '',
  p_profile_id uuid default null,
  p_academic_year integer default null
) returns public.students
language plpgsql security definer set search_path = '' as $$
declare
  v_actor public.profiles;
  v_full_name text := btrim(coalesce(p_full_name, ''));
  v_roll text := upper(btrim(coalesce(p_roll_no, '')));
  v_year integer := coalesce(p_year, p_academic_year);
  v_email text := lower(btrim(coalesce(p_email, '')));
  v_phone text := btrim(coalesce(p_phone, ''));
  v_profile_id uuid;
  v_student public.students;
  v_room_hostel uuid;
begin
  v_actor := private.require_super_admin();
  if char_length(v_full_name) < 2 or char_length(v_full_name) > 100 then raise exception 'VALIDATION: full_name'; end if;
  if char_length(v_roll) < 3 or char_length(v_roll) > 30 then raise exception 'VALIDATION: roll_no'; end if;
  if exists (select 1 from public.students where lower(roll_no) = lower(v_roll)) then raise exception 'VALIDATION: roll_no'; end if;
  if not exists (select 1 from public.departments d where d.id = p_department_id) then raise exception 'VALIDATION: department_id'; end if;
  if v_year is null or v_year < 1 or v_year > 6 then raise exception 'VALIDATION: year'; end if;
  if p_hostel_id is null or not exists (select 1 from public.hostels h where h.id = p_hostel_id) then raise exception 'VALIDATION: hostel_id'; end if;
  if p_room_id is not null then
    select r.hostel_id into v_room_hostel from public.hostel_rooms r where r.id = p_room_id;
    if v_room_hostel is null or v_room_hostel <> p_hostel_id then raise exception 'VALIDATION: room_id'; end if;
  end if;
  if v_email = '' then
    v_email := lower(v_roll) || '@student.hostelos.demo';
  end if;
  if char_length(v_email) < 3 or char_length(v_email) > 200 or position('@' in v_email) <= 1 then raise exception 'VALIDATION: email'; end if;
  if exists (select 1 from public.profiles where lower(email) = v_email) then raise exception 'VALIDATION: email'; end if;
  if char_length(v_phone) > 30 then raise exception 'VALIDATION: phone'; end if;

  if p_profile_id is null then
    v_profile_id := gen_random_uuid();
  else
    if exists (select 1 from public.profiles where id = p_profile_id) then
      raise exception 'VALIDATION: profile_id';
    end if;
    v_profile_id := p_profile_id;
  end if;

  insert into public.profiles (id, role, full_name, email, phone, status)
  values (v_profile_id, 'student', v_full_name, v_email, v_phone, 'active');
  insert into public.user_preferences (profile_id) values (v_profile_id)
  on conflict (profile_id) do nothing;

  insert into public.students
    (profile_id, roll_no, department_id, academic_year, hostel_id, room_id, status, joined_at)
  values
    (v_profile_id, v_roll, p_department_id, v_year, p_hostel_id, p_room_id, 'active', now())
  returning * into v_student;

  perform private.write_audit(
    v_actor.id, 'student.create', 'student', v_student.id::text,
    format('Student created: %s (%s)', v_full_name, v_student.roll_no),
    jsonb_build_object('hostelId', v_student.hostel_id, 'profileId', v_profile_id)
  );
  return v_student;
end;
$$;

create or replace function public.admin_update_student(
  p_student_id uuid,
  p_full_name text default null,
  p_email text default null,
  p_phone text default null,
  p_department_id uuid default null,
  p_year integer default null,
  p_hostel_id uuid default null,
  p_room_id uuid default null,
  p_status text default null,
  p_academic_year integer default null
) returns public.students
language plpgsql security definer set search_path = '' as $$
declare
  v_actor public.profiles;
  v_student public.students;
  v_profile public.profiles;
  v_name text;
  v_email text;
  v_phone text;
  v_year integer := coalesce(p_year, p_academic_year);
  v_hostel_id uuid;
  v_room_id uuid;
  v_room_changed boolean := false;
  v_room_hostel uuid;
  v_fields text[] := '{}';
begin
  v_actor := private.require_super_admin();
  select * into v_student from public.students where id = p_student_id for update;
  if not found then raise exception 'NOT_FOUND: student not found'; end if;
  select * into v_profile from public.profiles where id = v_student.profile_id for update;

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
  if p_department_id is not null then
    if not exists (select 1 from public.departments d where d.id = p_department_id) then raise exception 'VALIDATION: department_id'; end if;
    v_fields := array_append(v_fields, 'departmentId');
  end if;
  if v_year is not null then
    if v_year < 1 or v_year > 6 then raise exception 'VALIDATION: year'; end if;
    v_fields := array_append(v_fields, 'year');
  end if;
  if p_hostel_id is not null then
    if not exists (select 1 from public.hostels h where h.id = p_hostel_id) then raise exception 'VALIDATION: hostel_id'; end if;
    v_fields := array_append(v_fields, 'hostelId');
  end if;
  if p_status is not null then
    if p_status not in ('active', 'inactive') then raise exception 'VALIDATION: status'; end if;
    v_fields := array_append(v_fields, 'status');
  end if;

  v_hostel_id := coalesce(p_hostel_id, v_student.hostel_id);
  if p_room_id is not null then
    select r.hostel_id into v_room_hostel from public.hostel_rooms r where r.id = p_room_id;
    if v_room_hostel is null or v_room_hostel <> v_hostel_id then raise exception 'VALIDATION: room_id'; end if;
    v_room_id := p_room_id;
    v_room_changed := true;
    v_fields := array_append(v_fields, 'roomId');
  elsif p_hostel_id is not null and p_hostel_id <> v_student.hostel_id then
    v_room_id := null;
    v_room_changed := true;
    v_fields := array_append(v_fields, 'roomId');
  end if;

  update public.profiles
     set full_name = coalesce(v_name, full_name),
         email = coalesce(v_email, email),
         phone = coalesce(v_phone, phone),
         status = coalesce(p_status, status)
   where id = v_profile.id;

  update public.students
     set department_id = coalesce(p_department_id, department_id),
         academic_year = coalesce(v_year, academic_year),
         hostel_id = v_hostel_id,
         room_id = case when v_room_changed then v_room_id else room_id end,
         status = coalesce(p_status, status)
   where id = v_student.id returning * into v_student;

  perform private.write_audit(
    v_actor.id, 'student.update', 'student', v_student.id::text,
    format('Student updated: %s', coalesce(v_name, v_profile.full_name)),
    jsonb_build_object('fields', to_jsonb(v_fields))
  );
  return v_student;
end;
$$;

create or replace function public.admin_assign_room(
  p_student_id uuid,
  p_room_id uuid
) returns public.students
language plpgsql security definer set search_path = '' as $$
declare
  v_actor public.profiles;
  v_student public.students;
  v_before uuid;
  v_room_hostel uuid;
  v_label text;
begin
  v_actor := private.require_super_admin();
  select * into v_student from public.students where id = p_student_id for update;
  if not found then raise exception 'NOT_FOUND: student not found'; end if;

  if p_room_id is not null then
    select r.hostel_id, r.room_number into v_room_hostel, v_label
      from public.hostel_rooms r where r.id = p_room_id;
    if v_room_hostel is null or v_room_hostel <> v_student.hostel_id then
      raise exception 'VALIDATION: room_id';
    end if;
  else
    v_label := 'Unassigned';
  end if;
  v_before := v_student.room_id;

  update public.students set room_id = p_room_id where id = v_student.id returning * into v_student;

  perform private.write_audit(
    v_actor.id, 'student.assign_room', 'student', v_student.id::text,
    format('Room for %s set to %s', private.student_name_of(v_student.id), v_label),
    jsonb_build_object('before', v_before, 'after', p_room_id)
  );
  return v_student;
end;
$$;

create or replace function public.admin_update_settings(
  p_grace_minutes integer default null,
  p_max_active_requests integer default null,
  p_emergency_requires_approval boolean default null,
  p_retention_days integer default null,
  p_approval_sla_minutes integer default null,
  p_notification_rules jsonb default null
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

  update public.system_settings
     set grace_minutes = coalesce(p_grace_minutes, grace_minutes),
         max_active_requests = coalesce(p_max_active_requests, max_active_requests),
         emergency_requires_approval = coalesce(p_emergency_requires_approval, emergency_requires_approval),
         retention_days = coalesce(p_retention_days, retention_days),
         approval_sla_minutes = coalesce(p_approval_sla_minutes, approval_sla_minutes),
         notification_rules = case when p_notification_rules is not null
           then notification_rules || p_notification_rules else notification_rules end,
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

create or replace function public.admin_update_institution(
  p_name text default null,
  p_short_name text default null,
  p_timezone text default null,
  p_academic_year text default null,
  p_address text default null
) returns public.institutions
language plpgsql security definer set search_path = '' as $$
declare
  v_actor public.profiles;
  v_inst public.institutions;
  v_name text;
  v_short text;
  v_tz text;
  v_year text;
  v_address text;
  v_fields text[] := '{}';
begin
  v_actor := private.require_super_admin();
  select * into v_inst from public.institutions
   where id = private.primary_institution_id() for update;

  if p_name is not null then
    v_name := btrim(p_name);
    if char_length(v_name) < 2 or char_length(v_name) > 150 then raise exception 'VALIDATION: name'; end if;
    v_fields := array_append(v_fields, 'name');
  end if;
  if p_short_name is not null then
    v_short := btrim(p_short_name);
    if char_length(v_short) < 2 or char_length(v_short) > 20 then raise exception 'VALIDATION: short_name'; end if;
    v_fields := array_append(v_fields, 'shortName');
  end if;
  if p_timezone is not null then
    v_tz := btrim(p_timezone);
    if not exists (select 1 from pg_catalog.pg_timezone_names tz where tz.name = v_tz) then
      raise exception 'VALIDATION: timezone';
    end if;
    v_fields := array_append(v_fields, 'timezone');
  end if;
  if p_academic_year is not null then
    v_year := btrim(p_academic_year);
    if char_length(v_year) < 2 or char_length(v_year) > 20 then raise exception 'VALIDATION: academic_year'; end if;
    v_fields := array_append(v_fields, 'academicYear');
  end if;
  if p_address is not null then
    v_address := btrim(p_address);
    if char_length(v_address) > 300 then raise exception 'VALIDATION: address'; end if;
    v_fields := array_append(v_fields, 'address');
  end if;

  update public.institutions
     set name = coalesce(v_name, name),
         short_name = coalesce(v_short, short_name),
         timezone = coalesce(v_tz, timezone),
         academic_year = coalesce(v_year, academic_year),
         address = coalesce(v_address, address)
   where id = v_inst.id returning * into v_inst;

  perform private.write_audit(
    v_actor.id, 'institution.update', 'institution', v_inst.id::text,
    format('Institution profile updated: %s', v_inst.name),
    jsonb_build_object('fields', to_jsonb(v_fields))
  );
  return v_inst;
end;
$$;

create or replace function public.admin_add_holiday(
  p_name text,
  p_holiday_date date
) returns public.institution_holidays
language plpgsql security definer set search_path = '' as $$
declare
  v_actor public.profiles;
  v_inst uuid;
  v_name text := btrim(coalesce(p_name, ''));
  v_holiday public.institution_holidays;
begin
  v_actor := private.require_super_admin();
  if char_length(v_name) < 2 or char_length(v_name) > 120 then raise exception 'VALIDATION: name'; end if;
  if p_holiday_date is null then raise exception 'VALIDATION: holiday_date'; end if;
  v_inst := private.primary_institution_id();
  if exists (
    select 1 from public.institution_holidays h
     where h.institution_id = v_inst and h.holiday_date = p_holiday_date
       and lower(h.name) = lower(v_name)
  ) then
    raise exception 'VALIDATION: name';
  end if;

  insert into public.institution_holidays (institution_id, name, holiday_date)
  values (v_inst, v_name, p_holiday_date)
  returning * into v_holiday;

  perform private.write_audit(
    v_actor.id, 'holiday.create', 'holiday', v_holiday.id::text,
    format('Holiday added: %s (%s)', v_holiday.name, v_holiday.holiday_date::text),
    '{}'::jsonb
  );
  return v_holiday;
end;
$$;

create or replace function public.admin_remove_holiday(p_holiday_id uuid) returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  v_actor public.profiles;
  v_holiday public.institution_holidays;
begin
  v_actor := private.require_super_admin();
  select * into v_holiday from public.institution_holidays where id = p_holiday_id;
  if not found then raise exception 'NOT_FOUND: holiday not found'; end if;
  delete from public.institution_holidays where id = p_holiday_id;
  perform private.write_audit(
    v_actor.id, 'holiday.remove', 'holiday', v_holiday.id::text,
    format('Holiday removed: %s (%s)', v_holiday.name, v_holiday.holiday_date::text),
    '{}'::jsonb
  );
  return true;
end;
$$;

create or replace function public.admin_announce(
  p_title text,
  p_body text,
  p_hostel_id uuid default null,
  p_pinned boolean default false
) returns public.hostel_announcements
language plpgsql security definer set search_path = '' as $$
declare
  v_actor public.profiles;
  v_title text := btrim(coalesce(p_title, ''));
  v_body text := btrim(coalesce(p_body, ''));
  v_ann public.hostel_announcements;
begin
  v_actor := private.require_super_admin();
  if char_length(v_title) < 3 or char_length(v_title) > 120 then raise exception 'VALIDATION: title'; end if;
  if char_length(v_body) < 5 or char_length(v_body) > 2000 then raise exception 'VALIDATION: body'; end if;
  if p_hostel_id is not null and not exists (select 1 from public.hostels h where h.id = p_hostel_id) then
    raise exception 'VALIDATION: hostel_id';
  end if;

  insert into public.hostel_announcements (hostel_id, title, body, created_by, pinned, published_at)
  values (p_hostel_id, v_title, v_body, v_actor.id, coalesce(p_pinned, false), now())
  returning * into v_ann;

  perform private.write_audit(
    v_actor.id, 'announcement.create', 'announcement', v_ann.id::text,
    format('%s posted announcement: %s', v_actor.full_name, v_ann.title),
    jsonb_build_object('hostelId', p_hostel_id)
  );

  insert into public.notifications (recipient_profile_id, type, title, body, link, hostel_id)
  select p.id, 'announcement', v_ann.title, v_ann.body, '/student/notifications', p_hostel_id
    from public.students s
    join public.profiles p on p.id = s.profile_id
   where s.status = 'active' and p.status = 'active'
     and (p_hostel_id is null or s.hostel_id = p_hostel_id);
  return v_ann;
end;
$$;

-- ───────────────────────────── notifications / preferences / misc ─────────────────────────────
create or replace function public.notification_mark_read(p_notification_id uuid)
returns public.notifications
language plpgsql security definer set search_path = '' as $$
declare
  v_actor public.profiles;
  v_notif public.notifications;
begin
  v_actor := private.require_actor();
  select * into v_notif from public.notifications
   where id = p_notification_id and recipient_profile_id = v_actor.id
   for update;
  if not found then raise exception 'NOT_FOUND: notification not found'; end if;
  if v_notif.read_at is null then
    update public.notifications set read_at = now()
     where id = v_notif.id returning * into v_notif;
  end if;
  return v_notif;
end;
$$;

create or replace function public.notification_mark_all_read() returns integer
language plpgsql security definer set search_path = '' as $$
declare
  v_actor public.profiles;
  v_count integer;
begin
  v_actor := private.require_actor();
  update public.notifications set read_at = now()
   where recipient_profile_id = v_actor.id and read_at is null;
  get diagnostics v_count = row_count;
  return v_count;
end;
$$;

create or replace function public.preferences_update(p_patch jsonb)
returns public.user_preferences
language plpgsql security definer set search_path = '' as $$
declare
  v_actor public.profiles;
  v_prefs public.user_preferences;
  v_key text;
  v_val jsonb;
  v_language text;
  v_warden_mode text;
  v_large_text boolean;
  v_high_contrast boolean;
  v_reduced_motion boolean;
  v_voice_guidance boolean;
  v_audio_feedback boolean;
  v_tutorials text[];
  v_tutorials_changed boolean := false;
begin
  v_actor := private.require_actor();
  if p_patch is null or jsonb_typeof(p_patch) <> 'object' then
    raise exception 'VALIDATION: patch';
  end if;
  insert into public.user_preferences (profile_id) values (v_actor.id)
  on conflict (profile_id) do nothing;
  select * into v_prefs from public.user_preferences where profile_id = v_actor.id for update;

  v_language := v_prefs.language;
  v_warden_mode := v_prefs.warden_mode;
  v_large_text := v_prefs.large_text;
  v_high_contrast := v_prefs.high_contrast;
  v_reduced_motion := v_prefs.reduced_motion;
  v_voice_guidance := v_prefs.voice_guidance;
  v_audio_feedback := v_prefs.audio_feedback;
  v_tutorials := v_prefs.tutorials_seen;

  for v_key, v_val in select key, value from jsonb_each(p_patch) loop
    case v_key
      when 'language' then
        if jsonb_typeof(v_val) <> 'string' or (v_val #>> '{}') not in ('en', 'te', 'hi') then
          raise exception 'VALIDATION: language';
        end if;
        v_language := v_val #>> '{}';
      when 'warden_mode', 'wardenMode' then
        if jsonb_typeof(v_val) <> 'string' or (v_val #>> '{}') not in ('easy', 'advanced') then
          raise exception 'VALIDATION: warden_mode';
        end if;
        v_warden_mode := v_val #>> '{}';
      when 'large_text', 'largeText' then
        if jsonb_typeof(v_val) <> 'boolean' then raise exception 'VALIDATION: large_text'; end if;
        v_large_text := (v_val #>> '{}')::boolean;
      when 'high_contrast', 'highContrast' then
        if jsonb_typeof(v_val) <> 'boolean' then raise exception 'VALIDATION: high_contrast'; end if;
        v_high_contrast := (v_val #>> '{}')::boolean;
      when 'reduced_motion', 'reducedMotion' then
        if jsonb_typeof(v_val) <> 'boolean' then raise exception 'VALIDATION: reduced_motion'; end if;
        v_reduced_motion := (v_val #>> '{}')::boolean;
      when 'voice_guidance', 'voiceGuidance' then
        if jsonb_typeof(v_val) <> 'boolean' then raise exception 'VALIDATION: voice_guidance'; end if;
        v_voice_guidance := (v_val #>> '{}')::boolean;
      when 'audio_feedback', 'audioFeedback' then
        if jsonb_typeof(v_val) <> 'boolean' then raise exception 'VALIDATION: audio_feedback'; end if;
        v_audio_feedback := (v_val #>> '{}')::boolean;
      when 'tutorials_seen', 'tutorialsSeen' then
        if jsonb_typeof(v_val) <> 'array' then raise exception 'VALIDATION: tutorials_seen'; end if;
        if exists (select 1 from jsonb_array_elements(v_val) e where jsonb_typeof(e) <> 'string') then
          raise exception 'VALIDATION: tutorials_seen';
        end if;
        select coalesce(array_agg(distinct x), '{}'::text[]) into v_tutorials
          from jsonb_array_elements_text(v_val) x;
        v_tutorials_changed := true;
      else
        raise exception 'VALIDATION: patch';
    end case;
  end loop;

  update public.user_preferences
     set language = v_language,
         warden_mode = v_warden_mode,
         large_text = v_large_text,
         high_contrast = v_high_contrast,
         reduced_motion = v_reduced_motion,
         voice_guidance = v_voice_guidance,
         audio_feedback = v_audio_feedback,
         tutorials_seen = case when v_tutorials_changed then v_tutorials else tutorials_seen end,
         updated_at = now()
   where profile_id = v_actor.id
   returning * into v_prefs;
  return v_prefs;
end;
$$;

create or replace function public.emergency_report(p_note text default null) returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  v_actor public.profiles;
  v_student public.students;
  v_note text := nullif(btrim(coalesce(p_note, '')), '');
  v_hostel_name text;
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
  select h.name into v_hostel_name from public.hostels h where h.id = v_student.hostel_id;

  perform private.notify_wardens(
    v_student.hostel_id, 'emergency',
    'Emergency help requested: ' || v_actor.full_name,
    coalesce(v_note, 'The student requested emergency help. Please contact them immediately.'),
    '/warden/coming-back', null
  );
  perform private.notify_super_admins(
    'emergency', 'Emergency report: ' || v_actor.full_name,
    coalesce(v_hostel_name, 'Hostel') || ' · ' || coalesce(v_note, 'Student requested help'),
    '/owner/movement', v_student.hostel_id, null, null
  );
  perform private.write_audit(
    v_actor.id, 'emergency.report', 'student', v_student.id::text,
    format('%s raised an emergency help report', v_actor.full_name),
    jsonb_build_object('hostelId', v_student.hostel_id, 'note', v_note)
  );
  return true;
end;
$$;

create or replace function public.record_sign_in() returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  v_actor public.profiles;
begin
  v_actor := private.require_actor();
  perform private.write_audit(
    v_actor.id, 'auth.sign_in', 'profile', v_actor.id::text,
    format('%s signed in', v_actor.full_name), '{}'::jsonb
  );
  return true;
end;
$$;

-- ───────────────────────────── privileges ─────────────────────────────
revoke all on all functions in schema private from public, anon, authenticated;

revoke all on function public.submit_exit_request(text, public.reason_category, text, timestamptz, text, boolean, text, boolean) from public, anon;
revoke all on function public.save_exit_draft(text, public.reason_category, text, timestamptz, text, boolean, boolean) from public, anon;
revoke all on function public.resubmit_exit_request(uuid, integer, text, public.reason_category, text, timestamptz, text, boolean, boolean) from public, anon;
revoke all on function public.cancel_exit_request(uuid, integer, text) from public, anon;
revoke all on function public.decide_exit_request(uuid, integer, text, text) from public, anon;
revoke all on function public.verify_exit(uuid, integer) from public, anon;
revoke all on function public.confirm_return(uuid, integer) from public, anon;
revoke all on function public.verify_return(uuid, integer) from public, anon;
revoke all on function public.sweep_overdue() from public, anon;
revoke all on function public.request_correction(uuid, text, jsonb) from public, anon;
revoke all on function public.review_correction(uuid, boolean, text) from public, anon;
revoke all on function public.admin_create_hostel(uuid, text, text, text, integer, text, text) from public, anon;
revoke all on function public.admin_update_hostel(uuid, text, text, text, integer, text, text, text) from public, anon;
revoke all on function public.admin_archive_hostel(uuid, boolean) from public, anon;
revoke all on function public.admin_create_warden(text, text, text, uuid[], uuid) from public, anon;
revoke all on function public.admin_update_warden(uuid, text, text, text, text, uuid[], text, boolean) from public, anon;
revoke all on function public.admin_set_warden_hostels(uuid, uuid[]) from public, anon;
revoke all on function public.admin_create_student(text, text, uuid, integer, uuid, uuid, text, text, uuid, integer) from public, anon;
revoke all on function public.admin_update_student(uuid, text, text, text, uuid, integer, uuid, uuid, text, integer) from public, anon;
revoke all on function public.admin_assign_room(uuid, uuid) from public, anon;
revoke all on function public.admin_update_settings(integer, integer, boolean, integer, integer, jsonb) from public, anon;
revoke all on function public.admin_update_institution(text, text, text, text, text) from public, anon;
revoke all on function public.admin_add_holiday(text, date) from public, anon;
revoke all on function public.admin_remove_holiday(uuid) from public, anon;
revoke all on function public.admin_announce(text, text, uuid, boolean) from public, anon;
revoke all on function public.notification_mark_read(uuid) from public, anon;
revoke all on function public.notification_mark_all_read() from public, anon;
revoke all on function public.preferences_update(jsonb) from public, anon;
revoke all on function public.emergency_report(text) from public, anon;
revoke all on function public.record_sign_in() from public, anon;

grant execute on function public.submit_exit_request(text, public.reason_category, text, timestamptz, text, boolean, text, boolean) to authenticated;
grant execute on function public.save_exit_draft(text, public.reason_category, text, timestamptz, text, boolean, boolean) to authenticated;
grant execute on function public.resubmit_exit_request(uuid, integer, text, public.reason_category, text, timestamptz, text, boolean, boolean) to authenticated;
grant execute on function public.cancel_exit_request(uuid, integer, text) to authenticated;
grant execute on function public.decide_exit_request(uuid, integer, text, text) to authenticated;
grant execute on function public.verify_exit(uuid, integer) to authenticated;
grant execute on function public.confirm_return(uuid, integer) to authenticated;
grant execute on function public.verify_return(uuid, integer) to authenticated;
grant execute on function public.sweep_overdue() to authenticated;
grant execute on function public.request_correction(uuid, text, jsonb) to authenticated;
grant execute on function public.review_correction(uuid, boolean, text) to authenticated;
grant execute on function public.admin_create_hostel(uuid, text, text, text, integer, text, text) to authenticated;
grant execute on function public.admin_update_hostel(uuid, text, text, text, integer, text, text, text) to authenticated;
grant execute on function public.admin_archive_hostel(uuid, boolean) to authenticated;
grant execute on function public.admin_create_warden(text, text, text, uuid[], uuid) to authenticated;
grant execute on function public.admin_update_warden(uuid, text, text, text, text, uuid[], text, boolean) to authenticated;
grant execute on function public.admin_set_warden_hostels(uuid, uuid[]) to authenticated;
grant execute on function public.admin_create_student(text, text, uuid, integer, uuid, uuid, text, text, uuid, integer) to authenticated;
grant execute on function public.admin_update_student(uuid, text, text, text, uuid, integer, uuid, uuid, text, integer) to authenticated;
grant execute on function public.admin_assign_room(uuid, uuid) to authenticated;
grant execute on function public.admin_update_settings(integer, integer, boolean, integer, integer, jsonb) to authenticated;
grant execute on function public.admin_update_institution(text, text, text, text, text) to authenticated;
grant execute on function public.admin_add_holiday(text, date) to authenticated;
grant execute on function public.admin_remove_holiday(uuid) to authenticated;
grant execute on function public.admin_announce(text, text, uuid, boolean) to authenticated;
grant execute on function public.notification_mark_read(uuid) to authenticated;
grant execute on function public.notification_mark_all_read() to authenticated;
grant execute on function public.preferences_update(jsonb) to authenticated;
grant execute on function public.emergency_report(text) to authenticated;
grant execute on function public.record_sign_in() to authenticated;

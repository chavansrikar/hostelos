-- HOSTELOS — 0006_rpc_parity.sql
-- Bring save_exit_draft and resubmit_exit_request to full parity with the
-- client command contract: academic_subcategory support (already present in
-- submit_exit_request_v2) and correct draft emergency-reason validation.

-- ───────────────────────────── save_exit_draft (8 args) ─────────────────────────────
drop function if exists public.save_exit_draft(text, public.reason_category, text, timestamptz, text, boolean, boolean);
create function public.save_exit_draft(
  p_destination text default null,
  p_reason_category public.reason_category default null,
  p_reason_text text default null,
  p_expected_return_at timestamptz default null,
  p_notes text default null,
  p_has_photo boolean default null,
  p_is_emergency boolean default null,
  p_academic_subcategory text default null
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
  v_sub text := nullif(btrim(coalesce(p_academic_subcategory, '')), '');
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

  if v_sub is not null and v_sub not in
     ('classes', 'project', 'internship', 'workshop', 'exam', 'faculty', 'library_research') then
    raise exception 'VALIDATION: academic_subcategory';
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
           academic_subcategory = coalesce(v_sub, academic_subcategory),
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
    if coalesce(p_is_emergency, false)
       and char_length(coalesce(v_reason, '')) < 3 then
      raise exception 'VALIDATION: reason_text';
    end if;
    if exists (
      select 1 from public.exit_requests
       where student_id = v_student.id and state not in ('REJECTED', 'CANCELLED', 'RETURNED')
    ) then
      raise exception 'DUPLICATE_ACTIVE_REQUEST: student already has an active exit request';
    end if;
    begin
      insert into public.exit_requests
        (student_id, hostel_id, destination, reason_category, academic_subcategory, reason_text,
         expected_return_at, notes, has_photo_evidence, is_emergency, state, version)
      values
        (v_student.id, v_student.hostel_id, coalesce(v_dest, ''),
         coalesce(p_reason_category, 'other'::public.reason_category), v_sub,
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

-- ───────────────────────────── resubmit_exit_request (10 args) ─────────────────────────────
drop function if exists public.resubmit_exit_request(uuid, integer, text, public.reason_category, text, timestamptz, text, boolean, boolean);
create function public.resubmit_exit_request(
  p_request_id uuid,
  p_expected_version integer,
  p_destination text,
  p_reason_category public.reason_category,
  p_reason_text text,
  p_expected_return_at timestamptz,
  p_notes text default null,
  p_has_photo boolean default false,
  p_is_emergency boolean default false,
  p_academic_subcategory text default null
) returns public.exit_requests
language plpgsql security definer set search_path = '' as $$
declare
  v_actor public.profiles;
  v_student public.students;
  v_req public.exit_requests;
  v_now timestamptz := now();
  v_sub text := nullif(btrim(coalesce(p_academic_subcategory, '')), '');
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

  if v_sub is not null and v_sub not in
     ('classes', 'project', 'internship', 'workshop', 'exam', 'faculty', 'library_research') then
    raise exception 'VALIDATION: academic_subcategory';
  end if;

  perform private.validate_exit_fields(
    p_destination, p_reason_category, p_reason_text, p_expected_return_at, p_notes, p_is_emergency
  );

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

-- ───────────────────────────── privileges ─────────────────────────────
revoke all on function public.save_exit_draft(text, public.reason_category, text, timestamptz, text, boolean, boolean, text) from public, anon;
revoke all on function public.resubmit_exit_request(uuid, integer, text, public.reason_category, text, timestamptz, text, boolean, boolean, text) from public, anon;
grant execute on function public.save_exit_draft(text, public.reason_category, text, timestamptz, text, boolean, boolean, text) to authenticated;
grant execute on function public.resubmit_exit_request(uuid, integer, text, public.reason_category, text, timestamptz, text, boolean, boolean, text) to authenticated;

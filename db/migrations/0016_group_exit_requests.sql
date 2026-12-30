-- HOSTELOS — 0016_group_exit_requests.sql
-- Group exit requests: one lead student submits a single request listing up to
-- 5 companions (max 6 students total, same hostel, active, no other active
-- request). One lifecycle for the group, lead-only mutations, companions can
-- read the request + receive mirrored notifications. Wardens see clear group
-- info. Additive migration: legacy RPC names keep working as wrappers.

-- ───────────────────────────── 1. membership table ─────────────────────────────
create table if not exists public.exit_request_members (
  request_id uuid not null references public.exit_requests(id) on delete cascade,
  student_id uuid not null references public.students(id) on delete restrict,
  is_lead boolean not null default false,
  added_at timestamptz not null default now(),
  primary key (request_id, student_id)
);
create unique index if not exists one_lead_per_exit_request
  on public.exit_request_members (request_id) where is_lead;
create index if not exists exit_request_members_student_idx
  on public.exit_request_members (student_id, request_id);

-- Backfill every existing request with its lead membership row.
insert into public.exit_request_members (request_id, student_id, is_lead, added_at)
select r.id, r.student_id, true, coalesce(r.submitted_at, r.created_at)
  from public.exit_requests r
on conflict (request_id, student_id) do nothing;

-- Every new exit request automatically gets its lead member row.
create or replace function private.seed_exit_request_lead_member() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.exit_request_members (request_id, student_id, is_lead, added_at)
  values (new.id, new.student_id, true, coalesce(new.created_at, now()))
  on conflict (request_id, student_id) do nothing;
  return new;
end;
$$;
drop trigger if exists seed_exit_request_lead_member on public.exit_requests;
create trigger seed_exit_request_lead_member
  after insert on public.exit_requests
  for each row execute function private.seed_exit_request_lead_member();

-- Hard cap: at most 6 students (lead + 5 companions) per request.
create or replace function private.exit_request_members_limit() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if exists (
    select 1
      from public.exit_request_members m
     where m.request_id in (select request_id from new_rows)
     group by m.request_id
    having count(*) > 6
  ) then
    raise exception 'VALIDATION: member_ids: a group can have at most 6 students including the lead';
  end if;
  return null;
end;
$$;
drop trigger if exists exit_request_members_limit on public.exit_request_members;
create trigger exit_request_members_limit
  after insert on public.exit_request_members
  referencing new table as new_rows
  for each statement execute function private.exit_request_members_limit();

-- ───────────────────────────── 2. RLS helpers ─────────────────────────────
create or replace function private.is_exit_request_member(p_request_id uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1
      from public.exit_request_members m
      join public.students s on s.id = m.student_id
      join public.profiles p on p.id = s.profile_id
     where m.request_id = p_request_id
       and s.profile_id = auth.uid()
       and s.status = 'active'
       and p.status = 'active'
  );
$$;

create or replace function private.can_read_exit_request(p_request_id uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select private.is_active_user() and (
    private.is_super_admin()
    or private.is_monitor()
    or private.is_exit_request_member(p_request_id)
    or exists (
      select 1 from public.exit_requests r
       where r.id = p_request_id
         and (private.is_student_owner(r.student_id)
              or private.is_warden_for_hostel(r.hostel_id))
    )
  );
$$;

-- ───────────────────────────── 3. RLS policies ─────────────────────────────
alter table public.exit_request_members enable row level security;
revoke all on public.exit_request_members from public, anon, authenticated;
grant select on public.exit_request_members to authenticated;
grant all on public.exit_request_members to service_role;

drop policy if exists exit_request_members_select on public.exit_request_members;
create policy exit_request_members_select on public.exit_request_members
  for select to authenticated
  using (private.can_read_exit_request(request_id));

-- exit_requests: companions (members) can read their group request.
drop policy if exists exit_requests_select on public.exit_requests;
create policy exit_requests_select on public.exit_requests
  for select to authenticated
  using (
    private.is_active_user() and (
      private.is_super_admin()
      or private.is_monitor()
      or private.is_student_owner(student_id)
      or private.is_warden_for_hostel(hostel_id)
      or private.is_exit_request_member(id)
    )
  );

-- movement_events: companions can read the shared timeline.
drop policy if exists movement_events_select on public.movement_events;
create policy movement_events_select on public.movement_events
  for select to authenticated
  using (
    private.is_active_user() and (
      private.is_super_admin()
      or private.is_monitor()
      or private.is_student_owner(student_id)
      or private.is_warden_for_hostel(hostel_id)
      or private.is_exit_request_member(request_id)
    )
  );

-- ───────────────────────────── 4. internal helpers ─────────────────────────────
create or replace function private.student_has_active_participation(
  p_student_id uuid,
  p_exclude_request_id uuid default null
) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.exit_requests r
     where r.student_id = p_student_id
       and r.state not in ('REJECTED', 'CANCELLED', 'RETURNED')
       and (p_exclude_request_id is null or r.id <> p_exclude_request_id)
  ) or exists (
    select 1 from public.exit_request_members m
      join public.exit_requests r on r.id = m.request_id
     where m.student_id = p_student_id
       and r.state not in ('REJECTED', 'CANCELLED', 'RETURNED')
       and (p_exclude_request_id is null or r.id <> p_exclude_request_id)
  );
$$;

-- Validates companions for a group request: active students, same hostel,
-- not already in another active request as lead or member. Locks participant
-- student rows in a deterministic order before re-checking.
create or replace function private.validate_group_member_ids(
  p_lead_student_id uuid,
  p_request_id uuid,
  p_member_ids uuid[]
) returns uuid[]
language plpgsql security definer set search_path = '' as $$
declare
  v_ids uuid[];
  v_member uuid;
  v_other public.students;
  v_lead_hostel uuid;
begin
  if p_member_ids is null or coalesce(array_length(p_member_ids, 1), 0) = 0 then
    return '{}'::uuid[];
  end if;
  if exists (select 1 from unnest(p_member_ids) x where x is null) then
    raise exception 'VALIDATION: member_ids';
  end if;
  select array_agg(distinct x order by x) into v_ids from unnest(p_member_ids) x;
  if array_length(v_ids, 1) > 5 then
    raise exception 'VALIDATION: member_ids: a group can have at most 6 students including the lead';
  end if;
  if p_lead_student_id = any(v_ids) then
    raise exception 'VALIDATION: member_ids: the lead cannot be listed as a companion';
  end if;

  select s.hostel_id into v_lead_hostel
    from public.students s
    join public.profiles p on p.id = s.profile_id
   where s.id = p_lead_student_id and s.status = 'active' and p.status = 'active';
  if not found then
    raise exception 'FORBIDDEN: only active students can add group members';
  end if;

  perform 1
    from public.students s
   where s.id = any(array_append(v_ids, p_lead_student_id))
   order by s.id
   for update;

  foreach v_member in array v_ids loop
    select s.* into v_other
      from public.students s
      join public.profiles p on p.id = s.profile_id
     where s.id = v_member
       and s.status = 'active'
       and p.status = 'active';
    if not found then
      raise exception 'VALIDATION: member_ids: companion must be an active student';
    end if;
    if v_other.hostel_id <> v_lead_hostel then
      raise exception 'VALIDATION: member_ids: companions must belong to the same hostel';
    end if;
    if private.student_has_active_participation(v_member, p_request_id) then
      raise exception 'VALIDATION: member_ids: companion already has an active exit request';
    end if;
  end loop;
  return v_ids;
end;
$$;

-- Keeps exit_request_members in sync. p_preserve_when_null=true keeps existing
-- companions when p_member_ids is null (draft/resubmit preserve semantics).
create or replace function private.sync_group_members(
  p_request_id uuid,
  p_lead_student_id uuid,
  p_member_ids uuid[],
  p_preserve_when_null boolean
) returns uuid[]
language plpgsql security definer set search_path = '' as $$
declare
  v_ids uuid[];
begin
  insert into public.exit_request_members (request_id, student_id, is_lead, added_at)
  values (p_request_id, p_lead_student_id, true, now())
  on conflict (request_id, student_id) do nothing;

  if p_preserve_when_null and p_member_ids is null then
    select coalesce(array_agg(student_id order by student_id), '{}'::uuid[])
      into v_ids
      from public.exit_request_members
     where request_id = p_request_id and is_lead = false;
  else
    v_ids := private.validate_group_member_ids(
      p_lead_student_id, p_request_id, coalesce(p_member_ids, '{}'::uuid[])
    );
    delete from public.exit_request_members
     where request_id = p_request_id
       and is_lead = false
       and not (student_id = any(v_ids));
    insert into public.exit_request_members (request_id, student_id, is_lead, added_at)
    select p_request_id, x, false, now() from unnest(v_ids) x
    on conflict (request_id, student_id) do nothing;
  end if;
  return v_ids;
end;
$$;

create or replace function private.notify_request_members(
  p_request_id uuid,
  p_lead_student_id uuid,
  p_type text,
  p_title text,
  p_body text,
  p_link text
) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_member uuid;
begin
  for v_member in
    select m.student_id
      from public.exit_request_members m
      join public.students s on s.id = m.student_id
      join public.profiles p on p.id = s.profile_id
     where m.request_id = p_request_id
       and m.is_lead = false
       and m.student_id <> p_lead_student_id
       and s.status = 'active'
       and p.status = 'active'
     order by m.student_id
  loop
    perform private.notify_student(v_member, p_type, p_title, p_body, p_link, p_request_id);
  end loop;
end;
$$;

-- Mirror notifications addressed to the lead student profile onto companions.
create or replace function private.mirror_request_notification() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_lead_profile uuid;
  v_member record;
begin
  if pg_trigger_depth() > 1 or new.request_id is null then
    return new;
  end if;
  select s.profile_id into v_lead_profile
    from public.exit_requests r
    join public.students s on s.id = r.student_id
   where r.id = new.request_id;
  if v_lead_profile is null or new.recipient_profile_id <> v_lead_profile then
    return new;
  end if;
  for v_member in
    select distinct s.profile_id
      from public.exit_request_members m
      join public.students s on s.id = m.student_id
      join public.profiles p on p.id = s.profile_id
     where m.request_id = new.request_id
       and m.is_lead = false
       and p.status = 'active'
  loop
    if v_member.profile_id <> new.recipient_profile_id then
      insert into public.notifications
        (recipient_profile_id, type, title, body, link, hostel_id, request_id)
      values
        (v_member.profile_id, new.type, new.title, new.body, new.link,
         new.hostel_id, new.request_id);
    end if;
  end loop;
  return new;
end;
$$;
drop trigger if exists mirror_request_notification on public.notifications;
create trigger mirror_request_notification
  after insert on public.notifications
  for each row execute function private.mirror_request_notification();

-- ───────────────────────────── 5. save_exit_draft_v2 ─────────────────────────────
drop function if exists public.save_exit_draft_v2(text, public.reason_category, text, timestamptz, text, boolean, boolean, text, uuid[]);
create function public.save_exit_draft_v2(
  p_destination text default null,
  p_reason_category public.reason_category default null,
  p_reason_text text default null,
  p_expected_return_at timestamptz default null,
  p_notes text default null,
  p_has_photo boolean default null,
  p_is_emergency boolean default null,
  p_academic_subcategory text default null,
  p_member_ids uuid[] default null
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
  v_members uuid[] := '{}'::uuid[];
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
    v_members := private.sync_group_members(v_draft.id, v_student.id, p_member_ids, true);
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
    if private.student_has_active_participation(v_student.id, null) then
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
    v_members := private.sync_group_members(v_req.id, v_student.id, p_member_ids, false);
  end if;

  perform private.write_audit(
    v_actor.id, 'request.save_draft', 'exit_request', v_req.id::text,
    format('%s saved a draft exit request', v_actor.full_name),
    jsonb_build_object('hostelId', v_req.hostel_id, 'memberIds', to_jsonb(v_members),
                       'groupSize', 1 + coalesce(array_length(v_members, 1), 0))
  );
  return v_req;
end;
$$;

-- Legacy wrapper: preserves existing companions unless p_member_ids provided.
drop function if exists public.save_exit_draft(text, public.reason_category, text, timestamptz, text, boolean, boolean, text);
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
language sql security definer set search_path = '' as $$
  select public.save_exit_draft_v2(
    p_destination, p_reason_category, p_reason_text, p_expected_return_at,
    p_notes, p_has_photo, p_is_emergency, p_academic_subcategory, null
  );
$$;

-- ───────────────────────────── 6. submit_exit_request_v3 ─────────────────────────────
drop function if exists public.submit_exit_request_v3(text, public.reason_category, text, timestamptz, text, boolean, text, boolean, text, uuid[]);
create function public.submit_exit_request_v3(
  p_destination text,
  p_reason_category public.reason_category,
  p_reason_text text,
  p_expected_return_at timestamptz,
  p_notes text default null,
  p_has_photo boolean default false,
  p_notes_private text default null,
  p_is_emergency boolean default false,
  p_academic_subcategory text default null,
  p_member_ids uuid[] default '{}'::uuid[]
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
  v_members uuid[] := '{}'::uuid[];
  v_group_size integer := 1;
  v_warden_title text;
  v_warden_body text;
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
    v_members := private.sync_group_members(v_draft.id, v_student.id, coalesce(p_member_ids, '{}'::uuid[]), false);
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
    if private.student_has_active_participation(v_student.id, null) then
      raise exception 'DUPLICATE_ACTIVE_REQUEST: student already has an active exit request';
    end if;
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
    v_members := private.sync_group_members(v_req.id, v_student.id, coalesce(p_member_ids, '{}'::uuid[]), false);
  end if;

  v_group_size := 1 + coalesce(array_length(v_members, 1), 0);
  if v_group_size > 1 then
    v_warden_title := 'New group exit request: ' || v_actor.full_name || ' +' || (v_group_size - 1);
    v_warden_body := v_req.reason_category::text || ' · ' || v_req.destination
      || ' · group of ' || v_group_size;
  else
    v_warden_title := 'New exit request: ' || v_actor.full_name;
    v_warden_body := v_req.reason_category::text || ' · ' || v_req.destination;
  end if;

  perform private.write_audit(
    v_actor.id, 'request.submit', 'exit_request', v_req.id::text,
    format('%s submitted an exit request to %s', v_actor.full_name, v_req.destination),
    jsonb_build_object('category', v_req.reason_category, 'hostelId', v_req.hostel_id,
                       'emergency', v_req.is_emergency, 'academicSubcategory', v_req.academic_subcategory,
                       'memberIds', to_jsonb(v_members), 'groupSize', v_group_size)
  );
  perform private.notify_wardens(
    v_req.hostel_id, 'request_submitted', v_warden_title, v_warden_body,
    '/warden/going-out', v_req.id
  );
  if v_req.is_emergency then
    perform private.notify_wardens(
      v_req.hostel_id, 'emergency',
      'Emergency exit request: ' || v_actor.full_name,
      v_req.reason_text
        || case when v_group_size > 1 then ' · group of ' || v_group_size else '' end,
      '/warden/going-out', v_req.id
    );
  end if;
  if v_group_size > 1 then
    perform private.notify_request_members(
      v_req.id, v_student.id, 'request_submitted',
      'Added to group exit request',
      v_actor.full_name || ' added you to a group exit request to ' || v_req.destination
        || ' (group of ' || v_group_size || ').',
      '/student/requests/' || v_req.id::text
    );
  end if;
  return v_req;
end;
$$;

-- Legacy v2 9-arg wrapper keeps working with no companions.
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
language sql security definer set search_path = '' as $$
  select public.submit_exit_request_v3(
    p_destination, p_reason_category, p_reason_text, p_expected_return_at,
    p_notes, p_has_photo, p_notes_private, p_is_emergency, p_academic_subcategory,
    '{}'::uuid[]
  );
$$;

-- ───────────────────────────── 7. resubmit_exit_request_v2 ─────────────────────────────
drop function if exists public.resubmit_exit_request_v2(uuid, integer, text, public.reason_category, text, timestamptz, text, boolean, boolean, text, uuid[]);
create function public.resubmit_exit_request_v2(
  p_request_id uuid,
  p_expected_version integer,
  p_destination text,
  p_reason_category public.reason_category,
  p_reason_text text,
  p_expected_return_at timestamptz,
  p_notes text default null,
  p_has_photo boolean default false,
  p_is_emergency boolean default false,
  p_academic_subcategory text default null,
  p_member_ids uuid[] default null
) returns public.exit_requests
language plpgsql security definer set search_path = '' as $$
declare
  v_actor public.profiles;
  v_student public.students;
  v_req public.exit_requests;
  v_now timestamptz := now();
  v_sub text := nullif(btrim(coalesce(p_academic_subcategory, '')), '');
  v_members uuid[] := '{}'::uuid[];
  v_group_size integer := 1;
  v_warden_title text;
  v_warden_body text;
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

  v_members := private.sync_group_members(v_req.id, v_student.id, p_member_ids, true);
  v_group_size := 1 + coalesce(array_length(v_members, 1), 0);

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

  if v_group_size > 1 then
    v_warden_title := v_actor.full_name || ' resubmitted a group request (+' || (v_group_size - 1) || ')';
    v_warden_body := v_req.reason_category::text || ' · ' || v_req.destination
      || ' · group of ' || v_group_size;
  else
    v_warden_title := v_actor.full_name || ' resubmitted a request';
    v_warden_body := v_req.reason_category::text || ' · ' || v_req.destination;
  end if;

  perform private.write_audit(
    v_actor.id, 'request.resubmit', 'exit_request', v_req.id::text,
    format('%s answered the warden and resubmitted the request', v_actor.full_name),
    jsonb_build_object('hostelId', v_req.hostel_id, 'memberIds', to_jsonb(v_members),
                       'groupSize', v_group_size)
  );
  perform private.notify_wardens(
    v_req.hostel_id, 'request_resubmitted', v_warden_title, v_warden_body,
    '/warden/going-out', v_req.id
  );
  if v_group_size > 1 then
    perform private.notify_request_members(
      v_req.id, v_student.id, 'request_resubmitted',
      'Group exit request updated',
      v_actor.full_name || ' updated the group exit request to ' || v_req.destination
        || ' (group of ' || v_group_size || ').',
      '/student/requests/' || v_req.id::text
    );
  end if;
  return v_req;
end;
$$;

-- Legacy resubmit 10-arg wrapper preserves existing companions.
drop function if exists public.resubmit_exit_request(uuid, integer, text, public.reason_category, text, timestamptz, text, boolean, boolean, text);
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
language sql security definer set search_path = '' as $$
  select public.resubmit_exit_request_v2(
    p_request_id, p_expected_version, p_destination, p_reason_category,
    p_reason_text, p_expected_return_at, p_notes, p_has_photo, p_is_emergency,
    p_academic_subcategory, null
  );
$$;

-- ───────────────────────────── 8. mate search ─────────────────────────────
drop function if exists public.search_exit_request_mates(text);
create function public.search_exit_request_mates(p_query text default '')
returns table (id uuid, full_name text, roll_no text, room_number text)
language plpgsql stable security definer set search_path = '' as $$
declare
  v_actor public.profiles;
  v_student public.students;
  v_query text := btrim(coalesce(p_query, ''));
  v_pattern text;
begin
  v_actor := private.require_actor();
  if v_actor.role <> 'student' then
    raise exception 'FORBIDDEN: only students can search for group members';
  end if;
  select * into v_student from public.students s
   where s.profile_id = v_actor.id and s.status = 'active';
  if not found then
    raise exception 'FORBIDDEN: only active students can search for group members';
  end if;
  if char_length(v_query) > 100 then
    raise exception 'VALIDATION: query';
  end if;
  v_pattern := '%' || replace(replace(replace(v_query, '\', '\\'), '%', '\%'), '_', '\_') || '%';
  return query
  select s.id, p.full_name, s.roll_no, coalesce(r.room_number, '')
    from public.students s
    join public.profiles p on p.id = s.profile_id
    left join public.hostel_rooms r on r.id = s.room_id
   where s.hostel_id = v_student.hostel_id
     and s.status = 'active'
     and p.status = 'active'
     and s.id <> v_student.id
     and not private.student_has_active_participation(s.id, null)
     and (v_query = ''
          or p.full_name ilike v_pattern escape '\'
          or s.roll_no ilike v_pattern escape '\'
          or coalesce(r.room_number, '') ilike v_pattern escape '\')
   order by p.full_name, s.roll_no, s.id
   limit 20;
end;
$$;

-- ───────────────────────────── 8b. member display view ─────────────────────────────
-- Exposes companion display info (name/roll/room) for every request the caller
-- can read. Needed because students cannot select other students' profiles
-- under RLS; enforces the same can_read_exit_request predicate as the table.
create or replace function public.exit_request_members_view()
returns table (
  request_id uuid,
  student_id uuid,
  full_name text,
  roll_no text,
  room_number text,
  is_lead boolean,
  added_at timestamptz
)
language sql stable security definer set search_path = '' as $$
  select m.request_id, m.student_id, p.full_name, s.roll_no,
         coalesce(r.room_number, ''), m.is_lead, m.added_at
    from public.exit_request_members m
    join public.students s on s.id = m.student_id
    join public.profiles p on p.id = s.profile_id
    left join public.hostel_rooms r on r.id = s.room_id
   where private.can_read_exit_request(m.request_id)
   order by m.request_id, m.is_lead desc, m.added_at, m.student_id;
$$;

-- ───────────────────────────── 9. privileges ─────────────────────────────
revoke all on function private.is_exit_request_member(uuid) from public, anon, authenticated;
revoke all on function private.can_read_exit_request(uuid) from public, anon, authenticated;
grant execute on function private.is_exit_request_member(uuid) to authenticated;
grant execute on function private.can_read_exit_request(uuid) to authenticated;

revoke all on function private.student_has_active_participation(uuid, uuid) from public, anon, authenticated;
revoke all on function private.validate_group_member_ids(uuid, uuid, uuid[]) from public, anon, authenticated;
revoke all on function private.sync_group_members(uuid, uuid, uuid[], boolean) from public, anon, authenticated;
revoke all on function private.notify_request_members(uuid, uuid, text, text, text, text) from public, anon, authenticated;
revoke all on function private.seed_exit_request_lead_member() from public, anon, authenticated;
revoke all on function private.exit_request_members_limit() from public, anon, authenticated;
revoke all on function private.mirror_request_notification() from public, anon, authenticated;

revoke all on function public.save_exit_draft_v2(text, public.reason_category, text, timestamptz, text, boolean, boolean, text, uuid[]) from public, anon;
revoke all on function public.save_exit_draft(text, public.reason_category, text, timestamptz, text, boolean, boolean, text) from public, anon;
revoke all on function public.submit_exit_request_v3(text, public.reason_category, text, timestamptz, text, boolean, text, boolean, text, uuid[]) from public, anon;
revoke all on function public.submit_exit_request_v2(text, public.reason_category, text, timestamptz, text, boolean, text, boolean, text) from public, anon;
revoke all on function public.resubmit_exit_request_v2(uuid, integer, text, public.reason_category, text, timestamptz, text, boolean, boolean, text, uuid[]) from public, anon;
revoke all on function public.resubmit_exit_request(uuid, integer, text, public.reason_category, text, timestamptz, text, boolean, boolean, text) from public, anon;
revoke all on function public.search_exit_request_mates(text) from public, anon;
revoke all on function public.exit_request_members_view() from public, anon;

grant execute on function public.save_exit_draft_v2(text, public.reason_category, text, timestamptz, text, boolean, boolean, text, uuid[]) to authenticated;
grant execute on function public.save_exit_draft(text, public.reason_category, text, timestamptz, text, boolean, boolean, text) to authenticated;
grant execute on function public.submit_exit_request_v3(text, public.reason_category, text, timestamptz, text, boolean, text, boolean, text, uuid[]) to authenticated;
grant execute on function public.submit_exit_request_v2(text, public.reason_category, text, timestamptz, text, boolean, text, boolean, text) to authenticated;
grant execute on function public.resubmit_exit_request_v2(uuid, integer, text, public.reason_category, text, timestamptz, text, boolean, boolean, text, uuid[]) to authenticated;
grant execute on function public.resubmit_exit_request(uuid, integer, text, public.reason_category, text, timestamptz, text, boolean, boolean, text) to authenticated;
grant execute on function public.search_exit_request_mates(text) to authenticated;
grant execute on function public.exit_request_members_view() to authenticated;
grant execute on function public.exit_request_members_view() to service_role;

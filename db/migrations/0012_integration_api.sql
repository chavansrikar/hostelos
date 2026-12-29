-- HOSTELOS — 0012_integration_api.sql
-- Read-only institutional integration API RPCs (ERP/SIS exports).
-- These functions are granted ONLY to service_role; anon and authenticated
-- have no execute privilege. The Next.js handlers under /api/v1/integration/*
-- authenticate with API keys from INTEGRATION_API_KEYS and run inside a
-- `set local role service_role` transaction.
--
-- Endpoints are read-only exports:
--   integration_students(query, hostelId, status, limit, offset)
--   integration_requests(state, hostelId, from, to, limit, offset)
--   integration_summary()

-- ───────────────────────────── students export ─────────────────────────────
create or replace function public.integration_students(
  p_query text default null,
  p_hostel_id uuid default null,
  p_status text default null,
  p_limit integer default 100,
  p_offset integer default 0
) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_query text := nullif(btrim(coalesce(p_query, '')), '');
  v_status text := nullif(lower(btrim(coalesce(p_status, ''))), '');
  v_limit integer := coalesce(p_limit, 100);
  v_offset integer := coalesce(p_offset, 0);
  v_result jsonb;
begin
  if v_limit < 1 or v_limit > 500 then
    raise exception 'VALIDATION: limit must be between 1 and 500';
  end if;
  if v_offset < 0 then
    raise exception 'VALIDATION: offset must be 0 or greater';
  end if;
  if v_status is not null and v_status not in ('active', 'inactive') then
    raise exception 'VALIDATION: unknown student status';
  end if;

  with filtered as (
    select s.id,
           s.profile_id,
           s.roll_no,
           p.full_name,
           p.email,
           p.phone,
           d.name as department_name,
           d.code as department_code,
           s.academic_year,
           h.id as hostel_id,
           h.code as hostel_code,
           h.name as hostel_name,
           r.id as room_id,
           r.room_number,
           s.status,
           s.joined_at
      from public.students s
      join public.profiles p on p.id = s.profile_id
      join public.departments d on d.id = s.department_id
      join public.hostels h on h.id = s.hostel_id
      left join public.hostel_rooms r on r.id = s.room_id
     where (v_status is null or s.status = v_status)
       and (p_hostel_id is null or s.hostel_id = p_hostel_id)
       and (v_query is null
            or s.roll_no ilike '%' || v_query || '%'
            or p.full_name ilike '%' || v_query || '%'
            or p.email ilike '%' || v_query || '%')
  ), page as (
    select * from filtered order by roll_no asc limit v_limit offset v_offset
  )
  select jsonb_build_object(
    'items', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', id,
        'profileId', profile_id,
        'rollNo', roll_no,
        'fullName', full_name,
        'email', email,
        'phone', phone,
        'department', department_name,
        'departmentCode', department_code,
        'academicYear', academic_year,
        'hostelId', hostel_id,
        'hostelCode', hostel_code,
        'hostelName', hostel_name,
        'roomId', room_id,
        'roomNumber', room_number,
        'status', status,
        'joinedAt', joined_at
      ) order by roll_no asc)
      from page
    ), '[]'::jsonb),
    'total', (select count(*) from filtered),
    'limit', v_limit,
    'offset', v_offset
  ) into v_result;

  return v_result;
end;
$$;

-- ───────────────────────────── requests export ─────────────────────────────
create or replace function public.integration_requests(
  p_state text default null,
  p_hostel_id uuid default null,
  p_from timestamptz default null,
  p_to timestamptz default null,
  p_limit integer default 100,
  p_offset integer default 0
) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_state text := nullif(upper(btrim(coalesce(p_state, ''))), '');
  v_limit integer := coalesce(p_limit, 100);
  v_offset integer := coalesce(p_offset, 0);
  v_result jsonb;
begin
  if v_limit < 1 or v_limit > 500 then
    raise exception 'VALIDATION: limit must be between 1 and 500';
  end if;
  if v_offset < 0 then
    raise exception 'VALIDATION: offset must be 0 or greater';
  end if;
  if v_state is not null and v_state not in (
    'DRAFT', 'PENDING', 'NEEDS_CLARIFICATION', 'APPROVED', 'REJECTED',
    'CANCELLED', 'EXIT_VERIFIED', 'RETURN_PENDING', 'RETURNED', 'OVERDUE'
  ) then
    raise exception 'VALIDATION: unknown request state';
  end if;
  if p_from is not null and p_to is not null and p_from > p_to then
    raise exception 'VALIDATION: from must be before to';
  end if;

  with filtered as (
    select r.id,
           r.student_id,
           s.roll_no,
           p.full_name as student_name,
           r.hostel_id,
           h.code as hostel_code,
           r.destination,
           r.reason_category,
           r.reason_text,
           r.expected_return_at,
           r.state,
           r.version,
           r.is_emergency,
           r.submitted_at,
           r.decided_at,
           r.exited_at,
           r.return_confirmed_at,
           r.returned_at,
           r.overdue_flagged_at,
           r.created_at,
           r.updated_at
      from public.exit_requests r
      join public.students s on s.id = r.student_id
      join public.profiles p on p.id = s.profile_id
      join public.hostels h on h.id = r.hostel_id
     where (v_state is null or r.state::text = v_state)
       and (p_hostel_id is null or r.hostel_id = p_hostel_id)
       and (p_from is null or r.created_at >= p_from)
       and (p_to is null or r.created_at <= p_to)
  ), page as (
    select * from filtered order by created_at desc, id desc limit v_limit offset v_offset
  )
  select jsonb_build_object(
    'items', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', id,
        'studentId', student_id,
        'rollNo', roll_no,
        'studentName', student_name,
        'hostelId', hostel_id,
        'hostelCode', hostel_code,
        'destination', destination,
        'reasonCategory', reason_category,
        'reasonText', reason_text,
        'expectedReturnAt', expected_return_at,
        'state', state,
        'version', version,
        'isEmergency', is_emergency,
        'submittedAt', submitted_at,
        'decidedAt', decided_at,
        'exitedAt', exited_at,
        'returnConfirmedAt', return_confirmed_at,
        'returnedAt', returned_at,
        'overdueFlaggedAt', overdue_flagged_at,
        'createdAt', created_at,
        'updatedAt', updated_at
      ) order by created_at desc, id desc)
      from page
    ), '[]'::jsonb),
    'total', (select count(*) from filtered),
    'limit', v_limit,
    'offset', v_offset
  ) into v_result;

  return v_result;
end;
$$;

-- ───────────────────────────── summary ─────────────────────────────
create or replace function public.integration_summary() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'generatedAt', now(),
    'institution', (
      select jsonb_build_object('name', i.name, 'shortName', i.short_name, 'timezone', i.timezone)
        from public.institutions i
       order by i.created_at asc
       limit 1
    ),
    'students', jsonb_build_object(
      'total', (select count(*) from public.students),
      'active', (select count(*) from public.students where status = 'active')
    ),
    'hostels', jsonb_build_object(
      'total', (select count(*) from public.hostels),
      'active', (select count(*) from public.hostels where status = 'active')
    ),
    'requests', jsonb_build_object(
      'total', (select count(*) from public.exit_requests),
      'active', (select count(*) from public.exit_requests
                  where state not in ('RETURNED', 'REJECTED', 'CANCELLED')),
      'overdue', (select count(*) from public.exit_requests where state = 'OVERDUE'),
      'byState', coalesce((
        select jsonb_object_agg(state_text, cnt)
          from (
            select state::text as state_text, count(*) as cnt
              from public.exit_requests
             group by state
          ) t
      ), '{}'::jsonb)
    ),
    'issues', jsonb_build_object(
      'open', (select count(*) from public.issue_reports where status = 'open'),
      'triaged', (select count(*) from public.issue_reports where status = 'triaged'),
      'resolved', (select count(*) from public.issue_reports where status = 'resolved'),
      'closed', (select count(*) from public.issue_reports where status = 'closed')
    ),
    'updates', jsonb_build_object(
      'published', (select count(*) from public.site_updates where status = 'published'),
      'draft', (select count(*) from public.site_updates where status = 'draft')
    )
  );
$$;

-- ───────────────────────────── privileges ─────────────────────────────
revoke all on function public.integration_students(text, uuid, text, integer, integer) from public, anon, authenticated;
revoke all on function public.integration_requests(text, uuid, timestamptz, timestamptz, integer, integer) from public, anon, authenticated;
revoke all on function public.integration_summary() from public, anon, authenticated;

grant execute on function public.integration_students(text, uuid, text, integer, integer) to service_role;
grant execute on function public.integration_requests(text, uuid, timestamptz, timestamptz, integer, integer) to service_role;
grant execute on function public.integration_summary() to service_role;

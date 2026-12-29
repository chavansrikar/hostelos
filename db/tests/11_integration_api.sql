-- 11_integration_api.sql — DB-28: read-only integration API RPCs.
-- Only service_role can execute the integration_* RPCs; anon/authenticated are
-- denied. Exports return bounded, whitelisted JSON with filters/pagination.
\set ON_ERROR_STOP on
begin;

-- ───────────────────────────── fixtures ─────────────────────────────
insert into public.institutions (id, name, short_name, timezone) values
  ('b1000000-0000-0000-0000-000000000001', 'Integration Institute', 'INTI', 'Asia/Kolkata');

insert into public.campuses (id, institution_id, name) values
  ('b1000000-0000-0000-0000-000000000011', 'b1000000-0000-0000-0000-000000000001', 'Main Campus');

insert into public.departments (id, institution_id, code, name) values
  ('b1000000-0000-0000-0000-000000000021', 'b1000000-0000-0000-0000-000000000001', 'CSE', 'Computer Science');

insert into public.hostels (id, campus_id, name, code, hostel_type, capacity) values
  ('b1000000-0000-0000-0000-000000000031', 'b1000000-0000-0000-0000-000000000011', 'Integration Boys Hostel', 'IH1', 'boys', 100),
  ('b1000000-0000-0000-0000-000000000032', 'b1000000-0000-0000-0000-000000000011', 'Integration Girls Hostel', 'IH2', 'girls', 100);

insert into public.hostel_buildings (id, hostel_id, name) values
  ('b1000000-0000-0000-0000-000000000041', 'b1000000-0000-0000-0000-000000000031', 'Block A');
insert into public.hostel_floors (id, building_id, name, level) values
  ('b1000000-0000-0000-0000-000000000051', 'b1000000-0000-0000-0000-000000000041', 'Ground', 0);
insert into public.hostel_rooms (id, hostel_id, floor_id, room_number, capacity) values
  ('b1000000-0000-0000-0000-000000000061', 'b1000000-0000-0000-0000-000000000031', 'b1000000-0000-0000-0000-000000000051', 'A-101', 3);

insert into public.profiles (id, role, full_name, email, phone) values
  ('b1000000-0000-0000-0000-000000000101', 'student', 'Ananya Rao', 'ananya@integration.test', '+910000000001'),
  ('b1000000-0000-0000-0000-000000000102', 'student', 'Bharat Kumar', 'bharat@integration.test', '+910000000002');

insert into public.students (id, profile_id, roll_no, department_id, academic_year, hostel_id, room_id, status) values
  ('b1000000-0000-0000-0000-000000000201', 'b1000000-0000-0000-0000-000000000101', 'INT-001', 'b1000000-0000-0000-0000-000000000021', 2, 'b1000000-0000-0000-0000-000000000031', 'b1000000-0000-0000-0000-000000000061', 'active'),
  ('b1000000-0000-0000-0000-000000000202', 'b1000000-0000-0000-0000-000000000102', 'INT-002', 'b1000000-0000-0000-0000-000000000021', 3, 'b1000000-0000-0000-0000-000000000032', null, 'inactive');

insert into public.exit_requests (id, student_id, hostel_id, destination, reason_category, reason_text, expected_return_at, state, version, submitted_at, created_at) values
  ('b1000000-0000-0000-0000-000000000301', 'b1000000-0000-0000-0000-000000000201', 'b1000000-0000-0000-0000-000000000031', 'Home town', 'family', 'Family visit for the weekend', now() + interval '2 days', 'PENDING', 1, now() - interval '1 hour', now() - interval '1 hour'),
  ('b1000000-0000-0000-0000-000000000302', 'b1000000-0000-0000-0000-000000000202', 'b1000000-0000-0000-0000-000000000032', 'Clinic', 'medical', 'Dental appointment', now() + interval '1 day', 'RETURNED', 4, now() - interval '1 day', now() - interval '1 day');

insert into public.issue_reports (id, kind, title, description, category, status) values
  ('b1000000-0000-0000-0000-000000000401', 'issue', 'Integration issue', 'An open issue for summary counts.', 'bug', 'open'),
  ('b1000000-0000-0000-0000-000000000402', 'suggestion', 'Integration suggestion', 'A triaged suggestion for summary counts.', 'feature', 'triaged');

insert into public.site_updates (id, title, body, kind, status, published_at) values
  ('b1000000-0000-0000-0000-000000000501', 'Integration published update', 'A published update for summary counts.', 'fix', 'published', now()),
  ('b1000000-0000-0000-0000-000000000502', 'Integration draft update', 'A draft update for summary counts.', 'improvement', 'draft', null);

-- ───────────────────────────── privileges ─────────────────────────────
do $$
begin
  if has_function_privilege('anon', 'public.integration_students(text, uuid, text, integer, integer)', 'EXECUTE') then
    raise exception 'ASSERT FAILED: anon can execute integration_students';
  end if;
  if has_function_privilege('authenticated', 'public.integration_students(text, uuid, text, integer, integer)', 'EXECUTE') then
    raise exception 'ASSERT FAILED: authenticated can execute integration_students';
  end if;
  if has_function_privilege('anon', 'public.integration_requests(text, uuid, timestamptz, timestamptz, integer, integer)', 'EXECUTE') then
    raise exception 'ASSERT FAILED: anon can execute integration_requests';
  end if;
  if has_function_privilege('authenticated', 'public.integration_requests(text, uuid, timestamptz, timestamptz, integer, integer)', 'EXECUTE') then
    raise exception 'ASSERT FAILED: authenticated can execute integration_requests';
  end if;
  if has_function_privilege('anon', 'public.integration_summary()', 'EXECUTE') then
    raise exception 'ASSERT FAILED: anon can execute integration_summary';
  end if;
  if has_function_privilege('authenticated', 'public.integration_summary()', 'EXECUTE') then
    raise exception 'ASSERT FAILED: authenticated can execute integration_summary';
  end if;
  if not has_function_privilege('service_role', 'public.integration_students(text, uuid, text, integer, integer)', 'EXECUTE') then
    raise exception 'ASSERT FAILED: service_role cannot execute integration_students';
  end if;
  if not has_function_privilege('service_role', 'public.integration_requests(text, uuid, timestamptz, timestamptz, integer, integer)', 'EXECUTE') then
    raise exception 'ASSERT FAILED: service_role cannot execute integration_requests';
  end if;
  if not has_function_privilege('service_role', 'public.integration_summary()', 'EXECUTE') then
    raise exception 'ASSERT FAILED: service_role cannot execute integration_summary';
  end if;
end $$;

set local role anon;
select tests.expect_error($$select public.integration_students()$$, '');
select tests.expect_error($$select public.integration_requests()$$, '');
select tests.expect_error($$select public.integration_summary()$$, '');
reset role;

set local role authenticated;
select tests.expect_error($$select public.integration_students()$$, '');
select tests.expect_error($$select public.integration_requests()$$, '');
select tests.expect_error($$select public.integration_summary()$$, '');
reset role;

-- ───────────────────────────── exports as service_role ─────────────────────────────
set local role service_role;

select tests.assert_true(
  public.integration_students() ->> 'total' = '2',
  'students export returns both fixture students');
select tests.assert_true(
  jsonb_array_length(public.integration_students() -> 'items') = 2,
  'students export lists both items');
select tests.assert_true(
  (public.integration_students() -> 'items' -> 0 ->> 'rollNo') = 'INT-001'
  and (public.integration_students() -> 'items' -> 0 ->> 'hostelCode') = 'IH1'
  and (public.integration_students() -> 'items' -> 0 ->> 'roomNumber') = 'A-101',
  'students export includes whitelisted scope fields');

select tests.assert_true(
  (public.integration_students(null, null, 'active') ->> 'total') = '1'
  and (public.integration_students(null, null, 'active') -> 'items' -> 0 ->> 'rollNo') = 'INT-001',
  'students export filters by status');
select tests.assert_true(
  (public.integration_students('ananya') ->> 'total') = '1',
  'students export search matches name case-insensitively');
select tests.assert_true(
  (public.integration_students(null, 'b1000000-0000-0000-0000-000000000032', null, 10, 0) -> 'items' -> 0 ->> 'rollNo') = 'INT-002',
  'students export filters by hostel');
select tests.assert_true(
  (public.integration_students(null, null, null, 1, 1) -> 'items' -> 0 ->> 'rollNo') = 'INT-002',
  'students export paginates with limit and offset');

select tests.assert_true(
  (public.integration_requests() ->> 'total') = '2'
  and jsonb_array_length(public.integration_requests() -> 'items') = 2,
  'requests export lists all fixture requests');
select tests.assert_true(
  (public.integration_requests('pending') ->> 'total') = '1'
  and (public.integration_requests('pending') -> 'items' -> 0 ->> 'state') = 'PENDING'
  and (public.integration_requests('pending') -> 'items' -> 0 ->> 'rollNo') = 'INT-001',
  'requests export filters by state (case-insensitive)');
select tests.assert_true(
  (public.integration_requests(null, 'b1000000-0000-0000-0000-000000000032') -> 'items' -> 0 ->> 'id') = 'b1000000-0000-0000-0000-000000000302',
  'requests export filters by hostel');
select tests.assert_true(
  (public.integration_requests(null, null, now() - interval '2 hours', null) ->> 'total') = '1',
  'requests export filters by from date');
select tests.assert_true(
  (public.integration_requests(null, null, null, now() - interval '2 hours') ->> 'total') = '1',
  'requests export filters by to date');

select tests.assert_true(
  (public.integration_summary() -> 'institution' ->> 'shortName') = 'INTI'
  and (public.integration_summary() -> 'students' ->> 'total') = '2'
  and (public.integration_summary() -> 'students' ->> 'active') = '1'
  and (public.integration_summary() -> 'hostels' ->> 'total') = '2'
  and (public.integration_summary() -> 'requests' ->> 'total') = '2'
  and (public.integration_summary() -> 'requests' -> 'byState' ->> 'PENDING') = '1'
  and (public.integration_summary() -> 'issues' ->> 'open') = '1'
  and (public.integration_summary() -> 'updates' ->> 'published') = '1'
  and (public.integration_summary() -> 'updates' ->> 'draft') = '1',
  'summary reports institution, students, hostels, requests, issues and updates counts');

select tests.expect_error($$select public.integration_students(null, null, null, 0, 0)$$, 'VALIDATION');
select tests.expect_error($$select public.integration_students(null, null, null, 501, 0)$$, 'VALIDATION');
select tests.expect_error($$select public.integration_students(null, null, null, 10, -1)$$, 'VALIDATION');
select tests.expect_error($$select public.integration_students(null, null, 'archived')$$, 'VALIDATION');
select tests.expect_error($$select public.integration_requests('UNKNOWN')$$, 'VALIDATION');
select tests.expect_error($$select public.integration_requests(null, null, now(), now() - interval '1 day')$$, 'VALIDATION');
select tests.expect_error($$select public.integration_requests(null, null, null, null, 0, 0)$$, 'VALIDATION');

reset role;
rollback;
\echo 'PASS 11_integration_api.sql'

-- 13_assistant_monitor.sql — assistant monitor (semi-admin) + hostel staff.
-- Owner creates/toggles monitors; monitors create hostels, assign/generate
-- wardens and manage hostel staff; owner-only and manager-only boundaries hold.
\set ON_ERROR_STOP on
begin;

-- ───────────────────────────── fixtures (as postgres) ─────────────────────────────
insert into public.institutions (id, name, short_name, timezone) values
  ('d1000000-0000-0000-0000-000000000001', 'Monitor Institute', 'MI', 'Asia/Kolkata');
insert into public.campuses (id, institution_id, name) values
  ('d1000000-0000-0000-0000-000000000011', 'd1000000-0000-0000-0000-000000000001', 'Main Campus');
insert into public.departments (id, institution_id, code, name) values
  ('d1000000-0000-0000-0000-000000000021', 'd1000000-0000-0000-0000-000000000001', 'CSE', 'Computer Science');
insert into public.hostels (id, campus_id, name, code, hostel_type, capacity) values
  ('d1000000-0000-0000-0000-000000000031', 'd1000000-0000-0000-0000-000000000011', 'Existing Hostel', 'EXH', 'boys', 80);
insert into public.profiles (id, role, full_name, email, status) values
  ('d1000000-0000-0000-0000-000000000101', 'super_admin', 'Owner Monitor', 'owner@monitor.test', 'active'),
  ('d1000000-0000-0000-0000-000000000102', 'monitor', 'Monitor One', 'monitor1@monitor.test', 'active'),
  ('d1000000-0000-0000-0000-000000000103', 'warden', 'Warden One', 'warden1@monitor.test', 'active'),
  ('d1000000-0000-0000-0000-000000000104', 'student', 'Student One', 'student1@monitor.test', 'active'),
  ('d1000000-0000-0000-0000-000000000105', 'student', 'Student Two', 'student2@monitor.test', 'active');
insert into public.wardens (id, profile_id, employee_id, status, training_completed) values
  ('d1000000-0000-0000-0000-000000000201', 'd1000000-0000-0000-0000-000000000103', 'W-9001', 'active', true);
insert into public.hostel_wardens (warden_id, hostel_id) values
  ('d1000000-0000-0000-0000-000000000201', 'd1000000-0000-0000-0000-000000000031');
insert into public.students (id, profile_id, roll_no, department_id, academic_year, hostel_id, status) values
  ('d1000000-0000-0000-0000-000000000301', 'd1000000-0000-0000-0000-000000000104', 'MI-001', 'd1000000-0000-0000-0000-000000000021', 2, 'd1000000-0000-0000-0000-000000000031', 'active'),
  ('d1000000-0000-0000-0000-000000000302', 'd1000000-0000-0000-0000-000000000105', 'MI-002', 'd1000000-0000-0000-0000-000000000021', 1, 'd1000000-0000-0000-0000-000000000031', 'active');

-- ───────────────────────────── schema + privileges ─────────────────────────────
do $$
begin
  if not exists (
    select 1 from information_schema.tables
     where table_schema = 'public' and table_name = 'staff_members'
  ) then
    raise exception 'ASSERT FAILED: staff_members table missing';
  end if;
  if not (select relrowsecurity from pg_class where oid = 'public.staff_members'::regclass) then
    raise exception 'ASSERT FAILED: staff_members RLS not enabled';
  end if;
  if not has_table_privilege('authenticated', 'public.staff_members', 'SELECT') then
    raise exception 'ASSERT FAILED: authenticated lacks select on staff_members';
  end if;
  if has_table_privilege('anon', 'public.staff_members', 'SELECT') then
    raise exception 'ASSERT FAILED: anon has select on staff_members';
  end if;
  if has_table_privilege('authenticated', 'public.staff_members', 'INSERT')
     or has_table_privilege('authenticated', 'public.staff_members', 'UPDATE')
     or has_table_privilege('authenticated', 'public.staff_members', 'DELETE') then
    raise exception 'ASSERT FAILED: authenticated has direct write on staff_members';
  end if;
  if has_function_privilege('anon', 'public.manager_create_hostel(uuid, text, text, text, integer, text, text)', 'EXECUTE') then
    raise exception 'ASSERT FAILED: anon can execute manager_create_hostel';
  end if;
  if not has_function_privilege('authenticated', 'public.manager_create_hostel(uuid, text, text, text, integer, text, text)', 'EXECUTE') then
    raise exception 'ASSERT FAILED: authenticated cannot execute manager_create_hostel';
  end if;
  if not has_function_privilege('authenticated', 'public.admin_create_monitor(text, text, text, uuid)', 'EXECUTE') then
    raise exception 'ASSERT FAILED: authenticated cannot execute admin_create_monitor';
  end if;
end $$;

-- ───────────────────────────── anon denied ─────────────────────────────
set local role anon;
select tests.expect_error($$select public.admin_create_monitor('Anon Monitor', 'anon@monitor.test')$$, 'permission denied');
select tests.expect_error($$select public.manager_create_hostel('d1000000-0000-0000-0000-000000000011', 'Anon Hostel', 'ANH', 'boys', 10)$$, 'permission denied');
select tests.expect_error($$select public.manager_create_staff('d1000000-0000-0000-0000-000000000031', 'Anon Staff', 'cook')$$, 'permission denied');
reset role;

-- ───────────────────────────── owner-only monitor management ─────────────────────────────
set local role authenticated;
select set_config('request.jwt.claim.sub', 'd1000000-0000-0000-0000-000000000101', false); -- owner
select tests.assert_true(
  (select (public.admin_create_monitor('New Monitor', 'new.monitor@monitor.test', '+91 00000 11111',
     'd1000000-0000-0000-0000-000000000106'::uuid)).role) = 'monitor',
  'owner creates assistant monitor');
select tests.assert_true(
  exists (select 1 from public.profiles where id = 'd1000000-0000-0000-0000-000000000106'
            and role = 'monitor' and status = 'active'),
  'new monitor profile persisted');
select tests.expect_error(
  $$select public.admin_create_monitor('Duplicate Monitor', 'monitor1@monitor.test')$$,
  'VALIDATION');
select tests.assert_true(
  (select (public.admin_set_monitor_status('d1000000-0000-0000-0000-000000000106', 'inactive')).status) = 'inactive',
  'owner deactivates assistant monitor');
select tests.assert_true(
  (select (public.admin_set_monitor_status('d1000000-0000-0000-0000-000000000106', 'active')).status) = 'active',
  'owner reactivates assistant monitor');
select tests.expect_error(
  $$select public.admin_set_monitor_status('d1000000-0000-0000-0000-000000000103', 'inactive')$$,
  'NOT_FOUND');
reset role;

-- monitor attempt to create another monitor / use owner-only RPCs is denied
set local role authenticated;
select set_config('request.jwt.claim.sub', 'd1000000-0000-0000-0000-000000000102', false); -- monitor
select tests.expect_error($$select public.admin_create_monitor('Rogue Monitor', 'rogue@monitor.test')$$, 'FORBIDDEN');
select tests.expect_error($$select public.admin_set_monitor_status('d1000000-0000-0000-0000-000000000106', 'inactive')$$, 'FORBIDDEN');
select tests.expect_error($$select public.admin_update_settings(30)$$, 'FORBIDDEN');
select tests.expect_error($$select public.admin_announce('Monitor notice', 'Monitor should not announce')$$, 'FORBIDDEN');
reset role;

-- ───────────────────────────── monitor operations ─────────────────────────────
set local role authenticated;
select set_config('request.jwt.claim.sub', 'd1000000-0000-0000-0000-000000000102', false); -- monitor

with created as (
  select public.manager_create_hostel(
    'd1000000-0000-0000-0000-000000000011', 'Monitor Block', 'MNB', 'girls', 120,
    'North Campus', 'girls') as h
)
select tests.assert_true(
  (select (h).code = 'MNB' and (h).status = 'active' and (h).capacity = 120 from created),
  'monitor creates hostel');

with created as (
  select public.manager_update_hostel(
    (select id from public.hostels where code = 'MNB'),
    'Monitor Block Updated', null, null, 150) as h
)
select tests.assert_true(
  (select (h).name = 'Monitor Block Updated' and (h).capacity = 150 from created),
  'monitor updates hostel');

do $$
declare
  v_hostel uuid;
  v_existing uuid := 'd1000000-0000-0000-0000-000000000031';
begin
  select id into v_hostel from public.hostels where code = 'MNB';
  perform public.manager_set_warden_hostels('d1000000-0000-0000-0000-000000000201', array[v_existing, v_hostel]);
end $$;
select tests.assert_true(
  (select count(*) from public.hostel_wardens
    where warden_id = 'd1000000-0000-0000-0000-000000000201') = 2,
  'monitor assigns existing warden to hostel');

with created as (
  select public.manager_generate_warden(
    (select id from public.hostels where code = 'MNB'),
    'd1000000-0000-0000-0000-000000000107'::uuid,
    'd1000000-0000-0000-0000-000000000202'::uuid) as w
)
select tests.assert_true(
  (select (w).id = 'd1000000-0000-0000-0000-000000000202'::uuid from created),
  'monitor-generated warden adopts client id');
select tests.assert_true(
  exists (select 1 from public.profiles where id = 'd1000000-0000-0000-0000-000000000107'
            and role = 'warden' and email = 'warden.mnb.1@hostelos.demo'),
  'generated warden email follows pattern');
select tests.assert_true(
  (select count(*) from public.hostel_wardens
    where warden_id = 'd1000000-0000-0000-0000-000000000202'
      and hostel_id = (select id from public.hostels where code = 'MNB')) = 1,
  'generated warden assigned to hostel');
with generated as (
  select public.manager_generate_warden((select id from public.hostels where code = 'MNB')) as w
)
select tests.assert_true(
  (select (w).profile_id is not null from generated),
  'monitor generates second warden');
select tests.assert_true(
  exists (select 1 from public.profiles where email = 'warden.mnb.2@hostelos.demo' and role = 'warden'),
  'second generated warden email increments');

-- staff create/generate/update/assign
with created as (
  select public.manager_create_staff(
    'd1000000-0000-0000-0000-000000000031', 'Staff One', 'cook', null, '+91 00000 22222',
    'd1000000-0000-0000-0000-000000000401'::uuid) as s
)
select tests.assert_true(
  (select (s).id = 'd1000000-0000-0000-0000-000000000401'::uuid
      and (s).role = 'cook' and (s).status = 'active' and (s).employee_id like 'S-%' from created),
  'monitor creates staff member with auto employee id');
select tests.expect_error(
  $$select public.manager_create_staff('d1000000-0000-0000-0000-000000000031', 'Staff Dup', 'cook', 'S-1001')$$,
  'VALIDATION');
select tests.expect_error(
  $$select public.manager_create_staff('d1000000-0000-0000-0000-000000000031', 'Bad Role', 'pilot')$$,
  'VALIDATION');

with generated as (
  select public.manager_generate_staff(
    (select id from public.hostels where code = 'MNB'), 'security',
    'd1000000-0000-0000-0000-000000000402'::uuid) as s
)
select tests.assert_true(
  (select (s).role = 'security' and (s).employee_id like 'S-%'
      and (s).hostel_id = (select id from public.hostels where code = 'MNB') from generated),
  'monitor generates staff member for hostel');

with updated as (
  select public.manager_update_staff(
    'd1000000-0000-0000-0000-000000000401'::uuid,
    'Staff One Updated', 'caretaker', null, null, 'inactive', null) as s
)
select tests.assert_true(
  (select (s).full_name = 'Staff One Updated' and (s).role = 'caretaker' and (s).status = 'inactive' from updated),
  'monitor updates staff member');

with assigned as (
  select public.manager_assign_staff(
    'd1000000-0000-0000-0000-000000000401'::uuid,
    (select id from public.hostels where code = 'MNB')) as s
)
select tests.assert_true(
  (select (s).hostel_id = (select id from public.hostels where code = 'MNB') from assigned),
  'monitor reassigns staff member');

-- archive/restore hostel
select tests.assert_true(
  (public.manager_archive_hostel((select id from public.hostels where code = 'MNB'), true)).status = 'archived',
  'monitor archives hostel');
select tests.assert_true(
  (public.manager_archive_hostel((select id from public.hostels where code = 'MNB'), false)).status = 'active',
  'monitor restores hostel');

-- reset warden access works for managers
select tests.assert_true(
  public.manager_reset_warden_access('d1000000-0000-0000-0000-000000000202'),
  'monitor resets warden access');
reset role;

-- ───────────────────────────── non-managers denied manager RPCs ─────────────────────────────
set local role authenticated;
select set_config('request.jwt.claim.sub', 'd1000000-0000-0000-0000-000000000103', false); -- warden
select tests.expect_error(
  $$select public.manager_create_hostel('d1000000-0000-0000-0000-000000000011', 'Warden Hostel', 'WDH', 'boys', 10)$$,
  'FORBIDDEN');
select tests.expect_error(
  $$select public.manager_create_staff('d1000000-0000-0000-0000-000000000031', 'Warden Staff', 'cook')$$,
  'FORBIDDEN');
select tests.expect_error(
  $$select public.manager_generate_warden('d1000000-0000-0000-0000-000000000031')$$,
  'FORBIDDEN');
select set_config('request.jwt.claim.sub', 'd1000000-0000-0000-0000-000000000104', false); -- student
select tests.expect_error(
  $$select public.manager_assign_staff('d1000000-0000-0000-0000-000000000401', 'd1000000-0000-0000-0000-000000000031')$$,
  'FORBIDDEN');
reset role;

-- ───────────────────────────── RLS + direct writes ─────────────────────────────
set local role authenticated;
select set_config('request.jwt.claim.sub', 'd1000000-0000-0000-0000-000000000102', false); -- monitor
select tests.assert_true(
  (select count(*) from public.staff_members) >= 2,
  'monitor sees staff rows through RLS');
select set_config('request.jwt.claim.sub', 'd1000000-0000-0000-0000-000000000101', false); -- owner
select tests.assert_true(
  (select count(*) from public.staff_members) >= 2,
  'owner sees staff rows through RLS');
select set_config('request.jwt.claim.sub', 'd1000000-0000-0000-0000-000000000103', false); -- warden
select tests.assert_true(
  (select count(*) from public.staff_members) = 0,
  'warden cannot see staff rows');
select set_config('request.jwt.claim.sub', 'd1000000-0000-0000-0000-000000000104', false); -- student
select tests.assert_true(
  (select count(*) from public.staff_members) = 0,
  'student cannot see staff rows');
select tests.expect_error(
  $$insert into public.staff_members (hostel_id, full_name, role, employee_id)
    values ('d1000000-0000-0000-0000-000000000031', 'Direct Staff', 'cook', 'S-9999')$$,
  'permission denied');
reset role;

-- ───────────────────────────── audit trail ─────────────────────────────
select tests.assert_true(
  exists (select 1 from public.administrative_audit_logs where action = 'monitor.create'),
  'monitor.create audited');
select tests.assert_true(
  exists (select 1 from public.administrative_audit_logs where action = 'monitor.status'),
  'monitor.status audited');
select tests.assert_true(
  exists (select 1 from public.administrative_audit_logs where action = 'hostel.create'),
  'hostel.create audited');
select tests.assert_true(
  exists (select 1 from public.administrative_audit_logs where action = 'warden.generate'),
  'warden.generate audited');
select tests.assert_true(
  exists (select 1 from public.administrative_audit_logs where action = 'staff.generate'),
  'staff.generate audited');
select tests.assert_true(
  exists (select 1 from public.administrative_audit_logs where action = 'staff.assign'),
  'staff.assign audited');

rollback;
\echo 'PASS 13_assistant_monitor.sql (assistant monitor + hostel staff RPCs, RLS, audit)'

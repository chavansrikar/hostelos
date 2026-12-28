-- 05_append_only_audit.sql — DB-14: append-only triggers on movement_events and
-- administrative_audit_logs (even for superuser/service_role), plus audit
-- attribution across a complete workflow.
\set ON_ERROR_STOP on
begin;

-- ───────────────────────────── fixtures (as postgres) ─────────────────────────────
insert into public.institutions (id, name, short_name, timezone) values
  ('10000000-0000-0000-0000-000000000001', 'Test Institute', 'TI', 'Asia/Kolkata');
insert into public.system_settings (institution_id) values
  ('10000000-0000-0000-0000-000000000001');
insert into public.campuses (id, institution_id, name) values
  ('20000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000001', 'Main Campus');
insert into public.departments (id, institution_id, code, name) values
  ('30000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000001', 'CSE', 'Computer Science');
insert into public.hostels (id, campus_id, name, code, hostel_type, capacity) values
  ('40000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000001', 'Hostel A', 'HSTA', 'boys', 100);

insert into public.profiles (id, role, full_name, email, status) values
  ('a0000000-0000-0000-0000-000000000001', 'super_admin', 'Owner One', 'owner@test.edu', 'active'),
  ('a0000000-0000-0000-0000-000000000002', 'warden', 'Warden A', 'warden.a@test.edu', 'active'),
  ('c0000000-0000-0000-0000-000000000001', 'student', 'Student One', 's1@test.edu', 'active');

insert into public.wardens (id, profile_id, employee_id, status) values
  ('b0000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000002', 'EMP-WA', 'active');
insert into public.hostel_wardens (warden_id, hostel_id) values
  ('b0000000-0000-0000-0000-000000000001', '40000000-0000-0000-0000-000000000001');
insert into public.students (id, profile_id, roll_no, department_id, academic_year, hostel_id) values
  ('d0000000-0000-0000-0000-000000000001', 'c0000000-0000-0000-0000-000000000001', 'ROLL01',
   '30000000-0000-0000-0000-000000000001', 2, '40000000-0000-0000-0000-000000000001');

-- run a full workflow through RPCs so audit logs and movement events exist
set local role authenticated;
select set_config('request.jwt.claim.sub', 'c0000000-0000-0000-0000-000000000001', false);
select id as req_id from public.submit_exit_request(
  'Home', 'personal', 'Going home for the weekend', now() + interval '1 day', 'Audit trail test'
) \gset
select public.record_sign_in();
reset role;

set local role authenticated;
select set_config('request.jwt.claim.sub', 'a0000000-0000-0000-0000-000000000002', false);
select id as req_id from public.decide_exit_request(:'req_id', 1, 'approve', 'Approved') \gset
select id as req_id from public.verify_exit(:'req_id', 2) \gset
reset role;

set local role authenticated;
select set_config('request.jwt.claim.sub', 'c0000000-0000-0000-0000-000000000001', false);
select id as req_id from public.confirm_return(:'req_id', 3) \gset
reset role;

set local role authenticated;
select set_config('request.jwt.claim.sub', 'a0000000-0000-0000-0000-000000000002', false);
select id as req_id from public.verify_return(:'req_id', 4) \gset
reset role;

select set_config('request.jwt.claim.sub', '', false);

-- ───────────────────────────── audit attribution ─────────────────────────────
select tests.assert_true(
  (select count(*) from public.exit_requests where id = :'req_id' and state = 'RETURNED' and version = 5) = 1,
  'workflow completed for audit/append-only fixtures');

select tests.assert_true(
  (select array_agg(action order by id)
     from public.administrative_audit_logs
    where entity_id = :'req_id' and entity_type = 'exit_request')
  = array['request.submit', 'request.approve', 'movement.verify_exit',
          'request.confirm_return', 'movement.verify_return']::text[],
  'workflow writes one audit row per transition in order');

select tests.assert_true(
  (select count(*) from public.administrative_audit_logs
    where entity_id = :'req_id'
      and ((action = 'request.submit' and actor_profile_id = 'c0000000-0000-0000-0000-000000000001' and actor_role = 'student')
        or (action = 'request.approve' and actor_profile_id = 'a0000000-0000-0000-0000-000000000002' and actor_role = 'warden')
        or (action = 'movement.verify_exit' and actor_profile_id = 'a0000000-0000-0000-0000-000000000002' and actor_role = 'warden')
        or (action = 'request.confirm_return' and actor_profile_id = 'c0000000-0000-0000-0000-000000000001' and actor_role = 'student')
        or (action = 'movement.verify_return' and actor_profile_id = 'a0000000-0000-0000-0000-000000000002' and actor_role = 'warden'))
      and actor_name in ('Student One', 'Warden A')
      and char_length(summary) > 0) = 5,
  'audit logs attribute actor id, role and name for every workflow step');

select tests.assert_true(
  exists (select 1 from public.administrative_audit_logs
           where action = 'auth.sign_in'
             and entity_type = 'profile'
             and entity_id = 'c0000000-0000-0000-0000-000000000001'
             and actor_profile_id = 'c0000000-0000-0000-0000-000000000001'
             and actor_role = 'student'),
  'record_sign_in writes audit log with actor attribution');

select tests.assert_true(
  (select count(*) from public.movement_events where request_id = :'req_id') = 3
  and exists (select 1 from public.movement_events
               where request_id = :'req_id' and event_type = 'EXIT_VERIFIED'
                 and actor_profile_id = 'a0000000-0000-0000-0000-000000000002'
                 and actor_role = 'warden')
  and exists (select 1 from public.movement_events
               where request_id = :'req_id' and event_type = 'RETURN_CONFIRMED'
                 and actor_profile_id = 'c0000000-0000-0000-0000-000000000001'
                 and actor_role = 'student')
  and exists (select 1 from public.movement_events
               where request_id = :'req_id' and event_type = 'RETURN_VERIFIED'
                 and actor_profile_id = 'a0000000-0000-0000-0000-000000000002'
                 and actor_role = 'warden'),
  'movement events have actor attribution for each verified movement');

-- ───────────────────────────── DB-14: append-only for superuser (postgres) ─────────────────────────────
select tests.expect_error(
  format('update public.movement_events set note = %L where request_id = %L', 'tampered', :'req_id'::uuid),
  'APPEND_ONLY_VIOLATION');
select tests.expect_error(
  format('delete from public.movement_events where request_id = %L', :'req_id'::uuid),
  'APPEND_ONLY_VIOLATION');
select tests.expect_error(
  format('update public.administrative_audit_logs set summary = %L where entity_id = %L', 'tampered', :'req_id'),
  'APPEND_ONLY_VIOLATION');
select tests.expect_error(
  format('delete from public.administrative_audit_logs where entity_id = %L', :'req_id'),
  'APPEND_ONLY_VIOLATION');
select tests.expect_error('truncate public.movement_events', 'APPEND_ONLY_VIOLATION');
select tests.expect_error('truncate public.administrative_audit_logs', 'APPEND_ONLY_VIOLATION');

-- failed mutations left the append-only rows intact
select tests.assert_true(
  (select count(*) from public.movement_events where request_id = :'req_id') = 3
  and not exists (select 1 from public.movement_events where note = 'tampered'),
  'movement events unchanged after rejected update/delete');
select tests.assert_true(
  (select count(*) from public.administrative_audit_logs where entity_id = :'req_id') = 5
  and not exists (select 1 from public.administrative_audit_logs where summary = 'tampered'),
  'audit logs unchanged after rejected update/delete');

-- ───────────────────────────── DB-14: service_role (bypassrls) is also append-only ─────────────────────────────
set local role service_role;
select tests.expect_error(
  $$update public.movement_events set note = 'service tamper'$$,
  'APPEND_ONLY_VIOLATION');
select tests.expect_error(
  $$delete from public.movement_events$$,
  'APPEND_ONLY_VIOLATION');
select tests.expect_error(
  $$truncate public.movement_events$$,
  'APPEND_ONLY_VIOLATION');
select tests.expect_error(
  $$update public.administrative_audit_logs set summary = 'service tamper'$$,
  'APPEND_ONLY_VIOLATION');
select tests.expect_error(
  $$delete from public.administrative_audit_logs$$,
  'APPEND_ONLY_VIOLATION');
select tests.expect_error(
  $$truncate public.administrative_audit_logs$$,
  'APPEND_ONLY_VIOLATION');
reset role;

-- ───────────────────────────── DB-14: authenticated super_admin cannot mutate either ─────────────────────────────
set local role authenticated;
select set_config('request.jwt.claim.sub', 'a0000000-0000-0000-0000-000000000001', false);
select tests.expect_error(
  format('update public.movement_events set note = %L where request_id = %L', 'tampered', :'req_id'::uuid),
  'permission denied');
select tests.expect_error(
  format('delete from public.movement_events where request_id = %L', :'req_id'::uuid),
  'permission denied');
select tests.expect_error(
  format('update public.administrative_audit_logs set summary = %L where entity_id = %L', 'tampered', :'req_id'),
  'permission denied');
select tests.expect_error(
  format('delete from public.administrative_audit_logs where entity_id = %L', :'req_id'),
  'permission denied');
reset role;

select tests.assert_true(
  (select count(*) from public.movement_events where request_id = :'req_id') = 3
  and (select count(*) from public.administrative_audit_logs where entity_id = :'req_id') = 5,
  'append-only tables remain intact after all mutation attempts');

rollback;
\echo 'PASS 05_append_only_audit.sql (DB-14)'

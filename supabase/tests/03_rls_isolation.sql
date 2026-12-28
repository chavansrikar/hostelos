-- 03_rls_isolation.sql — DB-08..DB-13: student/warden/super-admin RLS isolation,
-- direct write denial, deactivated accounts, separation of duties.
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
  ('40000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000001', 'Hostel A', 'HSTA', 'boys', 100),
  ('40000000-0000-0000-0000-000000000002', '20000000-0000-0000-0000-000000000001', 'Hostel B', 'HSTB', 'girls', 80);

insert into public.profiles (id, role, full_name, email, status) values
  ('a0000000-0000-0000-0000-000000000001', 'super_admin', 'Owner One', 'owner@test.edu', 'active'),
  ('a0000000-0000-0000-0000-000000000002', 'warden', 'Warden A', 'warden.a@test.edu', 'active'),
  ('a0000000-0000-0000-0000-000000000003', 'warden', 'Warden B', 'warden.b@test.edu', 'active'),
  ('a0000000-0000-0000-0000-000000000004', 'warden', 'Warden Unassigned', 'warden.u@test.edu', 'active'),
  ('a0000000-0000-0000-0000-000000000005', 'warden', 'Warden Inactive', 'warden.i@test.edu', 'inactive'),
  ('a0000000-0000-0000-0000-000000000006', 'warden', 'Warden Suspended', 'warden.s@test.edu', 'active'),
  ('c0000000-0000-0000-0000-000000000001', 'student', 'Student One', 's1@test.edu', 'active'),
  ('c0000000-0000-0000-0000-000000000002', 'student', 'Student Two', 's2@test.edu', 'active'),
  ('c0000000-0000-0000-0000-000000000003', 'student', 'Student Three', 's3@test.edu', 'active'),
  ('c0000000-0000-0000-0000-000000000004', 'student', 'Student Four', 's4@test.edu', 'active');

insert into public.wardens (id, profile_id, employee_id, status) values
  ('b0000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000002', 'EMP-WA', 'active'),
  ('b0000000-0000-0000-0000-000000000002', 'a0000000-0000-0000-0000-000000000003', 'EMP-WB', 'active'),
  ('b0000000-0000-0000-0000-000000000003', 'a0000000-0000-0000-0000-000000000004', 'EMP-WU', 'active'),
  ('b0000000-0000-0000-0000-000000000004', 'a0000000-0000-0000-0000-000000000005', 'EMP-WI', 'inactive'),
  ('b0000000-0000-0000-0000-000000000005', 'a0000000-0000-0000-0000-000000000006', 'EMP-WS', 'inactive');

insert into public.hostel_wardens (warden_id, hostel_id) values
  ('b0000000-0000-0000-0000-000000000001', '40000000-0000-0000-0000-000000000001'),
  ('b0000000-0000-0000-0000-000000000002', '40000000-0000-0000-0000-000000000002'),
  ('b0000000-0000-0000-0000-000000000004', '40000000-0000-0000-0000-000000000001'),
  ('b0000000-0000-0000-0000-000000000005', '40000000-0000-0000-0000-000000000001');

insert into public.students (id, profile_id, roll_no, department_id, academic_year, hostel_id) values
  ('d0000000-0000-0000-0000-000000000001', 'c0000000-0000-0000-0000-000000000001', 'ROLL01',
   '30000000-0000-0000-0000-000000000001', 2, '40000000-0000-0000-0000-000000000001'),
  ('d0000000-0000-0000-0000-000000000002', 'c0000000-0000-0000-0000-000000000002', 'ROLL02',
   '30000000-0000-0000-0000-000000000001', 2, '40000000-0000-0000-0000-000000000001'),
  ('d0000000-0000-0000-0000-000000000003', 'c0000000-0000-0000-0000-000000000003', 'ROLL03',
   '30000000-0000-0000-0000-000000000001', 3, '40000000-0000-0000-0000-000000000002'),
  ('d0000000-0000-0000-0000-000000000004', 'c0000000-0000-0000-0000-000000000004', 'ROLL04',
   '30000000-0000-0000-0000-000000000001', 1, '40000000-0000-0000-0000-000000000001');

insert into public.student_guardians (id, student_id, name, relation, phone, consent_to_notify) values
  ('d1000000-0000-0000-0000-000000000001', 'd0000000-0000-0000-0000-000000000001', 'Parent One', 'father', '9000000001', true),
  ('d1000000-0000-0000-0000-000000000002', 'd0000000-0000-0000-0000-000000000002', 'Parent Two', 'mother', '9000000002', true),
  ('d1000000-0000-0000-0000-000000000003', 'd0000000-0000-0000-0000-000000000003', 'Parent Three', 'father', '9000000003', false);

insert into public.exit_requests (id, student_id, hostel_id, destination, reason_category, reason_text,
  expected_return_at, state, version, submitted_at, decided_at, exited_at, returned_at,
  decided_by, exited_verified_by, return_verified_by)
values
  ('e3000000-0000-0000-0000-000000000001', 'd0000000-0000-0000-0000-000000000001',
   '40000000-0000-0000-0000-000000000001', 'Home', 'personal', 'Weekend visit',
   now() + interval '1 day', 'PENDING', 1, now() - interval '1 hour', null, null, null,
   null, null, null),
  ('e3000000-0000-0000-0000-000000000002', 'd0000000-0000-0000-0000-000000000002',
   '40000000-0000-0000-0000-000000000001', 'Hospital', 'medical', 'Dental appointment',
   now() - interval '1 day', 'RETURNED', 5, now() - interval '3 days', now() - interval '3 days',
   now() - interval '2 days', now() - interval '1 day',
   'a0000000-0000-0000-0000-000000000002', 'a0000000-0000-0000-0000-000000000002',
   'a0000000-0000-0000-0000-000000000002'),
  ('e3000000-0000-0000-0000-000000000003', 'd0000000-0000-0000-0000-000000000003',
   '40000000-0000-0000-0000-000000000002', 'Home', 'family', 'Family function',
   now() + interval '2 days', 'PENDING', 1, now() - interval '30 minutes', null, null, null,
   null, null, null);

insert into public.movement_events (id, request_id, student_id, hostel_id, event_type,
  actor_profile_id, actor_role, occurred_at, metadata)
values
  ('e6000000-0000-0000-0000-000000000001', 'e3000000-0000-0000-0000-000000000002',
   'd0000000-0000-0000-0000-000000000002', '40000000-0000-0000-0000-000000000001',
   'EXIT_VERIFIED', 'a0000000-0000-0000-0000-000000000002', 'warden', now() - interval '2 days', '{}'::jsonb),
  ('e6000000-0000-0000-0000-000000000002', 'e3000000-0000-0000-0000-000000000003',
   'd0000000-0000-0000-0000-000000000003', '40000000-0000-0000-0000-000000000002',
   'EXIT_VERIFIED', 'a0000000-0000-0000-0000-000000000003', 'warden', now() - interval '10 minutes', '{}'::jsonb);

insert into public.correction_requests (id, request_id, requested_by, reason, proposed_changes, status) values
  ('e4000000-0000-0000-0000-000000000001', 'e3000000-0000-0000-0000-000000000002',
   'c0000000-0000-0000-0000-000000000002', 'Destination was recorded incorrectly by the gate',
   '{"destination":"City Hospital"}'::jsonb, 'pending');

insert into public.administrative_audit_logs (actor_profile_id, actor_role, actor_name, action, entity_type, entity_id, summary)
values (null, 'system', 'System', 'seed.test', 'system', 'fixture', 'seeded audit row');

insert into public.notifications (id, recipient_profile_id, type, title, body, request_id) values
  ('e5000000-0000-0000-0000-000000000001', 'c0000000-0000-0000-0000-000000000001', 'request_submitted', 'Submitted', 'For student one', 'e3000000-0000-0000-0000-000000000001'),
  ('e5000000-0000-0000-0000-000000000002', 'c0000000-0000-0000-0000-000000000002', 'request_approved', 'Approved', 'For student two', 'e3000000-0000-0000-0000-000000000002'),
  ('e5000000-0000-0000-0000-000000000003', 'c0000000-0000-0000-0000-000000000003', 'request_submitted', 'Submitted', 'For student three', 'e3000000-0000-0000-0000-000000000003'),
  ('e5000000-0000-0000-0000-000000000004', 'a0000000-0000-0000-0000-000000000002', 'request_submitted', 'New request', 'For warden A', 'e3000000-0000-0000-0000-000000000001'),
  ('e5000000-0000-0000-0000-000000000005', 'a0000000-0000-0000-0000-000000000001', 'admin', 'Admin notice', 'For owner', null);

-- ───────────────────────────── DB-08 + DB-09: student isolation ─────────────────────────────
set local role authenticated;
select set_config('request.jwt.claim.sub', 'c0000000-0000-0000-0000-000000000001', false);

select tests.assert_true(
  (select count(*) from public.exit_requests) = 1
  and exists (select 1 from public.exit_requests where id = 'e3000000-0000-0000-0000-000000000001'),
  'DB-08 student sees only own exit request');
select tests.assert_true(
  (select count(*) from public.movement_events) = 0,
  'DB-08 student sees no movement events for requests not their own');
select tests.assert_true(
  (select count(*) from public.students) = 1
  and exists (select 1 from public.students where id = 'd0000000-0000-0000-0000-000000000001'),
  'DB-08 student sees only own student row');
select tests.assert_true(
  (select count(*) from public.profiles) = 1
  and exists (select 1 from public.profiles where id = 'c0000000-0000-0000-0000-000000000001'),
  'DB-09 student sees only own profile');
select tests.assert_true(
  (select count(*) from public.student_guardians) = 1
  and exists (select 1 from public.student_guardians where id = 'd1000000-0000-0000-0000-000000000001'),
  'DB-09 student sees only own guardian rows');
select tests.assert_true(
  (select count(*) from public.notifications) = 1
  and exists (select 1 from public.notifications where recipient_profile_id = 'c0000000-0000-0000-0000-000000000001'),
  'DB-09 student sees only own notifications');
select tests.assert_true(
  (select count(*) from public.user_preferences) = 1
  and exists (select 1 from public.user_preferences where profile_id = 'c0000000-0000-0000-0000-000000000001'),
  'student sees only own preferences');
select tests.assert_true(
  (select count(*) from public.correction_requests where request_id = 'e3000000-0000-0000-0000-000000000002') = 0,
  'student cannot read correction for another student request');
select tests.assert_true(
  (select count(*) from public.profiles where id = 'c0000000-0000-0000-0000-000000000002') = 0,
  'student cannot read another student profile');
select tests.assert_true(
  (select count(*) from public.student_guardians where student_id = 'd0000000-0000-0000-0000-000000000002') = 0,
  'student cannot read another student guardians');
select tests.assert_true(
  (select count(*) from public.notifications where recipient_profile_id = 'c0000000-0000-0000-0000-000000000002') = 0,
  'student cannot read another student notifications');
select tests.assert_true(
  (select count(*) from public.administrative_audit_logs) = 0,
  'student cannot read audit logs');
select tests.assert_true(
  (select count(*) from public.exit_requests where id = 'e3000000-0000-0000-0000-000000000003') = 0,
  'student cannot read another hostel request');

-- student2 owns request 2 and its correction
select set_config('request.jwt.claim.sub', 'c0000000-0000-0000-0000-000000000002', false);
select tests.assert_true(
  (select count(*) from public.exit_requests) = 1
  and (select count(*) from public.movement_events) = 1
  and (select count(*) from public.movement_events where request_id = 'e3000000-0000-0000-0000-000000000002') = 1
  and (select count(*) from public.correction_requests) = 1,
  'DB-08 student sees own events and correction requests');
reset role;

-- ───────────────────────────── DB-10: warden isolation & RPC FORBIDDEN ─────────────────────────────
set local role authenticated;
select set_config('request.jwt.claim.sub', 'a0000000-0000-0000-0000-000000000002', false);
select tests.assert_true(
  (select count(*) from public.exit_requests) = 2
  and not exists (select 1 from public.exit_requests where id = 'e3000000-0000-0000-0000-000000000003'),
  'DB-10 warden A sees requests only for assigned hostel');
select tests.assert_true(
  (select count(*) from public.movement_events) = 1
  and exists (select 1 from public.movement_events where id = 'e6000000-0000-0000-0000-000000000001'),
  'DB-10 warden A sees movement events only for assigned hostel');
select tests.assert_true(
  (select count(*) from public.students) = 3
  and not exists (select 1 from public.students where id = 'd0000000-0000-0000-0000-000000000003'),
  'DB-10 warden A sees students only in assigned hostel');
select tests.assert_true(
  (select count(*) from public.correction_requests) = 1
  and exists (select 1 from public.correction_requests where id = 'e4000000-0000-0000-0000-000000000001'),
  'DB-10 warden A sees correction requests for assigned hostel only');
select tests.assert_true(
  (select count(*) from public.profiles) = 4
  and exists (select 1 from public.profiles where id = 'a0000000-0000-0000-0000-000000000002')
  and exists (select 1 from public.profiles where id = 'c0000000-0000-0000-0000-000000000001')
  and not exists (select 1 from public.profiles where id = 'c0000000-0000-0000-0000-000000000003')
  and not exists (select 1 from public.profiles where id = 'a0000000-0000-0000-0000-000000000001'),
  'DB-10 warden A sees own profile and assigned-hostel students only');
select tests.assert_true(
  (select count(*) from public.student_guardians) = 0,
  'warden cannot read guardian contact records');
select tests.assert_true(
  (select count(*) from public.notifications) = 1
  and exists (select 1 from public.notifications where id = 'e5000000-0000-0000-0000-000000000004'),
  'warden sees only own notifications');
select tests.assert_true(
  (select count(*) from public.administrative_audit_logs) = 0,
  'warden cannot read audit logs');

-- warden A cannot act on hostel B request (r3)
select tests.expect_error(
  $$select public.decide_exit_request('e3000000-0000-0000-0000-000000000003', 1, 'approve', 'nope')$$,
  'FORBIDDEN');
-- warden A can decide on own hostel request r1
select tests.assert_true(
  (select (public.decide_exit_request('e3000000-0000-0000-0000-000000000001', 1, 'approve', 'ok')).state) = 'APPROVED',
  'DB-10 assigned warden can act on own hostel request');

-- warden B sees only hostel B
select set_config('request.jwt.claim.sub', 'a0000000-0000-0000-0000-000000000003', false);
select tests.assert_true(
  (select count(*) from public.exit_requests) = 1
  and exists (select 1 from public.exit_requests where id = 'e3000000-0000-0000-0000-000000000003')
  and (select count(*) from public.movement_events) = 1
  and (select count(*) from public.students) = 1,
  'DB-10 warden B sees only assigned hostel B data');
select tests.expect_error(
  $$select public.decide_exit_request('e3000000-0000-0000-0000-000000000001', 1, 'approve', 'nope')$$,
  'FORBIDDEN');

-- unassigned warden sees nothing and cannot call workflow RPCs
select set_config('request.jwt.claim.sub', 'a0000000-0000-0000-0000-000000000004', false);
select tests.assert_true(
  (select count(*) from public.exit_requests) = 0
  and (select count(*) from public.movement_events) = 0
  and (select count(*) from public.students) = 0,
  'DB-10 unassigned warden sees no workflow/student data');
select tests.expect_error(
  $$select public.decide_exit_request('e3000000-0000-0000-0000-000000000003', 1, 'approve', 'nope')$$,
  'FORBIDDEN');
select tests.expect_error(
  $$select public.verify_exit('e3000000-0000-0000-0000-000000000003', 1)$$,
  'FORBIDDEN');
select tests.expect_error(
  $$select public.verify_return('e3000000-0000-0000-0000-000000000002', 5)$$,
  'FORBIDDEN');
reset role;

-- ───────────────────────────── DB-11: direct writes denied for authenticated ─────────────────────────────
set local role authenticated;
select set_config('request.jwt.claim.sub', 'a0000000-0000-0000-0000-000000000001', false);
select tests.expect_error(
  $$insert into public.exit_requests (student_id, hostel_id, destination, reason_category, reason_text, expected_return_at, state)
    values ('d0000000-0000-0000-0000-000000000001', '40000000-0000-0000-0000-000000000001', 'Home', 'personal', 'Direct insert attempt', now() + interval '1 day', 'PENDING')$$,
  'permission denied');
select tests.expect_error(
  $$update public.exit_requests set destination = 'Hacked' where id = 'e3000000-0000-0000-0000-000000000001'$$,
  'permission denied');
select tests.expect_error(
  $$delete from public.exit_requests where id = 'e3000000-0000-0000-0000-000000000001'$$,
  'permission denied');
select tests.expect_error(
  $$insert into public.movement_events (request_id, student_id, hostel_id, event_type, actor_role)
    values ('e3000000-0000-0000-0000-000000000001', 'd0000000-0000-0000-0000-000000000001',
            '40000000-0000-0000-0000-000000000001', 'EXIT_VERIFIED', 'warden')$$,
  'permission denied');
select tests.expect_error(
  $$update public.movement_events set note = 'tampered' where id = 'e6000000-0000-0000-0000-000000000001'$$,
  'permission denied');
select tests.expect_error(
  $$delete from public.movement_events where id = 'e6000000-0000-0000-0000-000000000001'$$,
  'permission denied');
select tests.expect_error(
  $$insert into public.administrative_audit_logs (actor_role, actor_name, action, entity_type, entity_id)
    values ('super_admin', 'Fake', 'fake.action', 'system', 'fake')$$,
  'permission denied');
select tests.expect_error(
  $$update public.administrative_audit_logs set summary = 'tampered' where action = 'seed.test'$$,
  'permission denied');
select tests.expect_error(
  $$delete from public.administrative_audit_logs where action = 'seed.test'$$,
  'permission denied');
select tests.expect_error(
  $$insert into public.correction_requests (request_id, requested_by, reason, proposed_changes)
    values ('e3000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000001', 'Direct correction insert attempt', '{"destination":"X"}'::jsonb)$$,
  'permission denied');
select tests.expect_error(
  $$update public.notifications set title = 'Hacked' where id = 'e5000000-0000-0000-0000-000000000005'$$,
  'permission denied');
select tests.expect_error(
  $$insert into public.notifications (recipient_profile_id, type, title)
    values ('a0000000-0000-0000-0000-000000000001', 'admin', 'Fake')$$,
  'permission denied');
select tests.expect_error(
  $$delete from public.notifications where id = 'e5000000-0000-0000-0000-000000000005'$$,
  'permission denied');
reset role;

-- ───────────────────────────── DB-12: deactivated warden denied read + RPC ─────────────────────────────
set local role authenticated;
select set_config('request.jwt.claim.sub', 'a0000000-0000-0000-0000-000000000005', false);
select tests.assert_true(
  (select count(*) from public.exit_requests) = 0
  and (select count(*) from public.movement_events) = 0
  and (select count(*) from public.students) = 0
  and (select count(*) from public.profiles) = 0
  and (select count(*) from public.notifications) = 0
  and (select count(*) from public.hostels) = 0
  and (select count(*) from public.user_preferences) = 0,
  'DB-12 deactivated warden profile reads nothing');
select tests.expect_error(
  $$select public.decide_exit_request('e3000000-0000-0000-0000-000000000003', 1, 'approve', 'nope')$$,
  'FORBIDDEN');
select tests.expect_error(
  $$select public.verify_exit('e3000000-0000-0000-0000-000000000003', 1)$$,
  'FORBIDDEN');

-- active profile but suspended warden record: sees no workflow data and RPC denied
select set_config('request.jwt.claim.sub', 'a0000000-0000-0000-0000-000000000006', false);
select tests.assert_true(
  (select count(*) from public.exit_requests) = 0
  and (select count(*) from public.students) = 0,
  'suspended warden sees no workflow data');
select tests.expect_error(
  $$select public.decide_exit_request('e3000000-0000-0000-0000-000000000003', 1, 'approve', 'nope')$$,
  'FORBIDDEN');
reset role;

-- ───────────────────────────── DB-13: super admin reads all, workflow actions forbidden ─────────────────────────────
set local role authenticated;
select set_config('request.jwt.claim.sub', 'a0000000-0000-0000-0000-000000000001', false);
select tests.assert_true(
  (select count(*) from public.exit_requests) = 3
  and (select count(*) from public.movement_events) = 2
  and (select count(*) from public.students) = 4
  and (select count(*) from public.student_guardians) = 3
  and (select count(*) from public.profiles) >= 10
  and (select count(*) from public.correction_requests) = 1
  and (select count(*) from public.administrative_audit_logs) >= 1,
  'DB-13 super admin can read all institutional data including audit logs');
select tests.assert_true(
  (select count(*) from public.notifications) = 1
  and exists (select 1 from public.notifications where recipient_profile_id = 'a0000000-0000-0000-0000-000000000001'),
  'super admin notifications are own-only');
select tests.assert_true(
  (select count(*) from public.user_preferences) = 1,
  'super admin preferences are own-only');

select tests.expect_error(
  $$select public.decide_exit_request('e3000000-0000-0000-0000-000000000003', 1, 'approve', 'nope')$$,
  'FORBIDDEN');
select tests.expect_error(
  $$select public.verify_exit('e3000000-0000-0000-0000-000000000003', 1)$$,
  'FORBIDDEN');
select tests.expect_error(
  $$select public.verify_return('e3000000-0000-0000-0000-000000000002', 5)$$,
  'FORBIDDEN');
select tests.expect_error(
  $$select public.confirm_return('e3000000-0000-0000-0000-000000000003', 1)$$,
  'FORBIDDEN');
select tests.expect_error(
  $$select public.cancel_exit_request('e3000000-0000-0000-0000-000000000003', 1, 'nope')$$,
  'FORBIDDEN');
select tests.expect_error(
  $$select public.submit_exit_request('Home', 'personal', 'Owner trying to submit', now() + interval '1 day')$$,
  'FORBIDDEN');
select tests.expect_error(
  $$update public.exit_requests set destination = 'Owner edit' where id = 'e3000000-0000-0000-0000-000000000003'$$,
  'permission denied');
reset role;

rollback;
\echo 'PASS 03_rls_isolation.sql (DB-08..DB-13)'

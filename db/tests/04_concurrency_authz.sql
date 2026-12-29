-- 04_concurrency_authz.sql — DB-16..DB-18 plus separation-of-duties, version
-- conflict ordering, unauthenticated handling, profiles_guard, admin RPC authz.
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
  ('c0000000-0000-0000-0000-000000000001', 'student', 'Student One', 's1@test.edu', 'active'),
  ('c0000000-0000-0000-0000-000000000002', 'student', 'Student Two', 's2@test.edu', 'active'),
  ('c0000000-0000-0000-0000-000000000003', 'student', 'Student Three', 's3@test.edu', 'active'),
  ('c0000000-0000-0000-0000-000000000004', 'student', 'Student Inactive', 's4@test.edu', 'inactive');

insert into public.wardens (id, profile_id, employee_id, status) values
  ('b0000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000002', 'EMP-WA', 'active'),
  ('b0000000-0000-0000-0000-000000000002', 'a0000000-0000-0000-0000-000000000003', 'EMP-WB', 'active'),
  ('b0000000-0000-0000-0000-000000000003', 'a0000000-0000-0000-0000-000000000004', 'EMP-WU', 'active');

insert into public.hostel_wardens (warden_id, hostel_id) values
  ('b0000000-0000-0000-0000-000000000001', '40000000-0000-0000-0000-000000000001'),
  ('b0000000-0000-0000-0000-000000000002', '40000000-0000-0000-0000-000000000002');

insert into public.students (id, profile_id, roll_no, department_id, academic_year, hostel_id) values
  ('d0000000-0000-0000-0000-000000000001', 'c0000000-0000-0000-0000-000000000001', 'ROLL01',
   '30000000-0000-0000-0000-000000000001', 2, '40000000-0000-0000-0000-000000000001'),
  ('d0000000-0000-0000-0000-000000000002', 'c0000000-0000-0000-0000-000000000002', 'ROLL02',
   '30000000-0000-0000-0000-000000000001', 2, '40000000-0000-0000-0000-000000000001'),
  ('d0000000-0000-0000-0000-000000000003', 'c0000000-0000-0000-0000-000000000003', 'ROLL03',
   '30000000-0000-0000-0000-000000000001', 3, '40000000-0000-0000-0000-000000000002'),
  ('d0000000-0000-0000-0000-000000000004', 'c0000000-0000-0000-0000-000000000004', 'ROLL04',
   '30000000-0000-0000-0000-000000000001', 1, '40000000-0000-0000-0000-000000000001');

insert into public.exit_requests (id, student_id, hostel_id, destination, reason_category, reason_text,
  expected_return_at, state, version, submitted_at, decided_at, decided_by)
values
  ('e7000000-0000-0000-0000-000000000001', 'd0000000-0000-0000-0000-000000000001',
   '40000000-0000-0000-0000-000000000001', 'Home', 'personal', 'Approved request for verify_exit tests',
   now() + interval '1 day', 'APPROVED', 2, now() - interval '1 hour', now() - interval '30 minutes',
   'a0000000-0000-0000-0000-000000000002'),
  ('e7000000-0000-0000-0000-000000000002', 'd0000000-0000-0000-0000-000000000002',
   '40000000-0000-0000-0000-000000000001', 'Home', 'personal', 'Pending request for decide tests',
   now() + interval '1 day', 'PENDING', 1, now() - interval '10 minutes', null, null),
  ('e7000000-0000-0000-0000-000000000003', 'd0000000-0000-0000-0000-000000000003',
   '40000000-0000-0000-0000-000000000002', 'Home', 'family', 'Pending request in hostel B',
   now() + interval '1 day', 'PENDING', 1, now() - interval '5 minutes', null, null);

-- ───────────────────────────── DB-16: verify_exit authz ─────────────────────────────
set local role authenticated;

-- non-assigned warden B (hostel B) cannot verify hostel A request
select set_config('request.jwt.claim.sub', 'a0000000-0000-0000-0000-000000000003', false);
select tests.expect_error(
  $$select public.verify_exit('e7000000-0000-0000-0000-000000000001', 2)$$,
  'FORBIDDEN');
-- unassigned warden
select set_config('request.jwt.claim.sub', 'a0000000-0000-0000-0000-000000000004', false);
select tests.expect_error(
  $$select public.verify_exit('e7000000-0000-0000-0000-000000000001', 2)$$,
  'FORBIDDEN');
-- super admin separation of duties
select set_config('request.jwt.claim.sub', 'a0000000-0000-0000-0000-000000000001', false);
select tests.expect_error(
  $$select public.verify_exit('e7000000-0000-0000-0000-000000000001', 2)$$,
  'FORBIDDEN');
select tests.expect_error(
  $$select public.decide_exit_request('e7000000-0000-0000-0000-000000000002', 1, 'approve', 'nope')$$,
  'FORBIDDEN');
select tests.expect_error(
  $$select public.verify_return('e7000000-0000-0000-0000-000000000001', 2)$$,
  'FORBIDDEN');
select tests.expect_error(
  $$select public.confirm_return('e7000000-0000-0000-0000-000000000001', 2)$$,
  'FORBIDDEN');
select tests.expect_error(
  $$select public.cancel_exit_request('e7000000-0000-0000-0000-000000000002', 1, 'nope')$$,
  'FORBIDDEN');
select tests.expect_error(
  $$select public.resubmit_exit_request('e7000000-0000-0000-0000-000000000002', 1, 'Home', 'personal', 'Trying as owner', now() + interval '1 day')$$,
  'FORBIDDEN');
select tests.expect_error(
  $$select public.submit_exit_request('Home', 'personal', 'Owner trying to submit', now() + interval '1 day')$$,
  'FORBIDDEN');
select tests.expect_error(
  $$select public.save_exit_draft('Owner trying draft')$$,
  'FORBIDDEN');
-- student cannot verify exit
select set_config('request.jwt.claim.sub', 'c0000000-0000-0000-0000-000000000001', false);
select tests.expect_error(
  $$select public.verify_exit('e7000000-0000-0000-0000-000000000001', 2)$$,
  'FORBIDDEN');
select tests.expect_error(
  $$select public.decide_exit_request('e7000000-0000-0000-0000-000000000001', 2, 'approve', 'nope')$$,
  'FORBIDDEN');
-- inactive warden profile
select set_config('request.jwt.claim.sub', 'a0000000-0000-0000-0000-000000000005', false);
select tests.expect_error(
  $$select public.verify_exit('e7000000-0000-0000-0000-000000000001', 2)$$,
  'FORBIDDEN');
-- assigned warden: wrong version first, then success
select set_config('request.jwt.claim.sub', 'a0000000-0000-0000-0000-000000000002', false);
select tests.expect_error(
  $$select public.verify_exit('e7000000-0000-0000-0000-000000000001', 1)$$,
  'VERSION_CONFLICT');
select tests.assert_true(
  (select (public.verify_exit('e7000000-0000-0000-0000-000000000001', 2)).state) = 'EXIT_VERIFIED',
  'DB-16 assigned warden can verify exit');
-- verify_return by non-assigned warden / super admin forbidden
select set_config('request.jwt.claim.sub', 'a0000000-0000-0000-0000-000000000003', false);
select tests.expect_error(
  $$select public.verify_return('e7000000-0000-0000-0000-000000000001', 3)$$,
  'FORBIDDEN');
select set_config('request.jwt.claim.sub', 'a0000000-0000-0000-0000-000000000001', false);
select tests.expect_error(
  $$select public.verify_return('e7000000-0000-0000-0000-000000000001', 3)$$,
  'FORBIDDEN');
reset role;

-- ───────────────────────────── DB-18: sequential decide with same version ─────────────────────────────
set local role authenticated;
select set_config('request.jwt.claim.sub', 'a0000000-0000-0000-0000-000000000002', false);
select tests.assert_true(
  (select (public.decide_exit_request('e7000000-0000-0000-0000-000000000002', 1, 'approve', 'First decision wins')).state) = 'APPROVED',
  'DB-18 first decide succeeds');
select tests.expect_error(
  $$select public.decide_exit_request('e7000000-0000-0000-0000-000000000002', 1, 'approve', 'Second stale decision')$$,
  'VERSION_CONFLICT');
reset role;
select tests.assert_true(
  (select state = 'APPROVED' and version = 2
      and decision_note = 'First decision wins'
     from public.exit_requests where id = 'e7000000-0000-0000-0000-000000000002'),
  'DB-18 second stale decide leaves request unchanged');
select tests.assert_true(
  (select count(*) from public.administrative_audit_logs
    where action = 'request.approve' and entity_id = 'e7000000-0000-0000-0000-000000000002') = 1,
  'DB-18 only one approve audit row');

-- version check precedes state check
set local role authenticated;
select set_config('request.jwt.claim.sub', 'a0000000-0000-0000-0000-000000000002', false);
select tests.expect_error(
  $$select public.decide_exit_request('e7000000-0000-0000-0000-000000000002', 1, 'reject', 'stale and wrong state')$$,
  'VERSION_CONFLICT');
select tests.expect_error(
  $$select public.decide_exit_request('e7000000-0000-0000-0000-000000000002', 2, 'reject', 'wrong state')$$,
  'INVALID_TRANSITION');
reset role;

-- ───────────────────────────── DB-17: approval is not exit ─────────────────────────────
set local role authenticated;
select set_config('request.jwt.claim.sub', 'c0000000-0000-0000-0000-000000000002', false);
select tests.expect_error(
  $$select public.confirm_return('e7000000-0000-0000-0000-000000000002', 2)$$,
  'INVALID_TRANSITION');
select tests.assert_true(
  (select state = 'APPROVED' and version = 2 from public.exit_requests
    where id = 'e7000000-0000-0000-0000-000000000002'),
  'DB-17 confirm_return from APPROVED rejected and row unchanged');
-- student cannot verify_return either
select tests.expect_error(
  $$select public.verify_return('e7000000-0000-0000-0000-000000000002', 2)$$,
  'FORBIDDEN');
reset role;

set local role authenticated;
select set_config('request.jwt.claim.sub', 'a0000000-0000-0000-0000-000000000002', false);
select tests.expect_error(
  $$select public.verify_return('e7000000-0000-0000-0000-000000000002', 2)$$,
  'INVALID_TRANSITION');
reset role;

-- ───────────────────────────── non-owner & wrong-actor guards on pending request ─────────────────────────────
set local role authenticated;
select set_config('request.jwt.claim.sub', 'c0000000-0000-0000-0000-000000000001', false);
-- student1 does not own request 3 (student3)
select tests.expect_error(
  $$select public.resubmit_exit_request('e7000000-0000-0000-0000-000000000003', 1, 'Home', 'family', 'Trying to resubmit', now() + interval '1 day')$$,
  'FORBIDDEN');
select tests.expect_error(
  $$select public.cancel_exit_request('e7000000-0000-0000-0000-000000000003', 1, 'nope')$$,
  'FORBIDDEN');
select tests.expect_error(
  $$select public.confirm_return('e7000000-0000-0000-0000-000000000003', 1)$$,
  'FORBIDDEN');
-- student cannot decide
select tests.expect_error(
  $$select public.decide_exit_request('e7000000-0000-0000-0000-000000000003', 1, 'approve', 'nope')$$,
  'FORBIDDEN');

-- owner student3: version check precedes state check for resubmit
select set_config('request.jwt.claim.sub', 'c0000000-0000-0000-0000-000000000003', false);
select tests.expect_error(
  $$select public.resubmit_exit_request('e7000000-0000-0000-0000-000000000003', 0, 'Home', 'family', 'Trying to resubmit', now() + interval '1 day')$$,
  'VERSION_CONFLICT');
select tests.expect_error(
  $$select public.resubmit_exit_request('e7000000-0000-0000-0000-000000000003', 1, 'Home', 'family', 'Trying to resubmit', now() + interval '1 day')$$,
  'INVALID_TRANSITION');
select tests.expect_error(
  $$select public.confirm_return('e7000000-0000-0000-0000-000000000003', 1)$$,
  'INVALID_TRANSITION');
reset role;

-- warden B decides request 3; invalid decision validated
set local role authenticated;
select set_config('request.jwt.claim.sub', 'a0000000-0000-0000-0000-000000000003', false);
select tests.expect_error(
  $$select public.decide_exit_request('e7000000-0000-0000-0000-000000000003', 1, 'bogus', 'x')$$,
  'VALIDATION: decision');
select tests.assert_true(
  (select (public.decide_exit_request('e7000000-0000-0000-0000-000000000003', 1, 'approve', 'Approved by B')).version) = 2,
  'warden B approves hostel B request');
reset role;

-- ───────────────────────────── profiles_guard & column/RLS restrictions ─────────────────────────────
set local role authenticated;
select set_config('request.jwt.claim.sub', 'c0000000-0000-0000-0000-000000000001', false);
-- non-sensitive self-service update succeeds
update public.profiles set full_name = 'Student One Updated', phone = '1234567890'
 where id = 'c0000000-0000-0000-0000-000000000001';
-- sensitive self changes are blocked by trigger
select tests.expect_error(
  $$update public.profiles set role = 'super_admin' where id = 'c0000000-0000-0000-0000-000000000001'$$,
  'FORBIDDEN');
select tests.expect_error(
  $$update public.profiles set status = 'inactive' where id = 'c0000000-0000-0000-0000-000000000001'$$,
  'FORBIDDEN');
select tests.expect_error(
  $$update public.profiles set email = 'hacked@test.edu' where id = 'c0000000-0000-0000-0000-000000000001'$$,
  'FORBIDDEN');
-- cannot update another profile (RLS filters the row out)
update public.profiles set phone = '0000000000' where id = 'c0000000-0000-0000-0000-000000000002';
reset role;
select tests.assert_true(
  (select full_name = 'Student One Updated' and phone = '1234567890'
      and role = 'student' and status = 'active' and email = 's1@test.edu'
     from public.profiles where id = 'c0000000-0000-0000-0000-000000000001'),
  'profiles_guard allows self full_name/phone but blocks role/status/email changes');
select tests.assert_true(
  (select phone = '' from public.profiles where id = 'c0000000-0000-0000-0000-000000000002'),
  'student cannot update another profile');

-- warden cannot self-escalate role either
set local role authenticated;
select set_config('request.jwt.claim.sub', 'a0000000-0000-0000-0000-000000000003', false);
select tests.expect_error(
  $$update public.profiles set role = 'super_admin' where id = 'a0000000-0000-0000-0000-000000000003'$$,
  'FORBIDDEN');
-- student cannot update another user's preferences (RLS filters)
select set_config('request.jwt.claim.sub', 'c0000000-0000-0000-0000-000000000001', false);
update public.user_preferences set language = 'te' where profile_id = 'c0000000-0000-0000-0000-000000000002';
reset role;
select tests.assert_true(
  (select language = 'en' from public.user_preferences where profile_id = 'c0000000-0000-0000-0000-000000000002'),
  'student cannot update another profile preferences');

-- ───────────────────────────── inactive profile & unauthenticated ─────────────────────────────
set local role authenticated;
select set_config('request.jwt.claim.sub', 'c0000000-0000-0000-0000-000000000004', false);
select tests.assert_true(
  (select count(*) from public.exit_requests) = 0
  and (select count(*) from public.profiles) = 0
  and (select count(*) from public.students) = 0
  and (select count(*) from public.user_preferences) = 0,
  'inactive student profile reads nothing');
select tests.expect_error(
  $$select public.submit_exit_request('Home', 'personal', 'Inactive student trying', now() + interval '1 day')$$,
  'FORBIDDEN');
select tests.expect_error(
  $$select public.save_exit_draft('Inactive student draft')$$,
  'FORBIDDEN');

-- no JWT subject -> NOT_AUTHENTICATED
select set_config('request.jwt.claim.sub', '', false);
select tests.expect_error(
  $$select public.submit_exit_request('Home', 'personal', 'No session', now() + interval '1 day')$$,
  'NOT_AUTHENTICATED');
select tests.expect_error(
  $$select public.sweep_overdue()$$,
  'NOT_AUTHENTICATED');
select tests.expect_error(
  $$select public.notification_mark_all_read()$$,
  'NOT_AUTHENTICATED');
select tests.expect_error(
  $$select public.admin_announce('Title', 'Some announcement body')$$,
  'NOT_AUTHENTICATED');

-- malformed subject resolves to null uid (no invalid uuid cast error)
select set_config('request.jwt.claim.sub', 'not-a-uuid', false);
select tests.assert_true(auth.uid() is null, 'malformed JWT subject resolves to NULL');
select tests.expect_error(
  $$select public.decide_exit_request('e7000000-0000-0000-0000-000000000002', 2, 'approve')$$,
  'NOT_AUTHENTICATED');

-- unknown subject uuid -> NOT_AUTHENTICATED (no profile)
select set_config('request.jwt.claim.sub', 'ffffffff-ffff-ffff-ffff-ffffffffffff', false);
select tests.assert_true(
  auth.uid() = 'ffffffff-ffff-ffff-ffff-ffffffffffff'::uuid,
  'unknown UUID subject is preserved by auth.uid()');
select tests.expect_error(
  $$select public.record_sign_in()$$,
  'NOT_AUTHENTICATED');

-- JSON claims fallback: request.jwt.claims with sub works when claim.sub is empty
select set_config('request.jwt.claim.sub', '', false);
select set_config('request.jwt.claims', '{"sub":"c0000000-0000-0000-0000-000000000001","role":"authenticated"}', false);
select tests.assert_true(
  auth.uid() = 'c0000000-0000-0000-0000-000000000001'::uuid,
  'auth.uid() falls back to request.jwt.claims JSON sub');
select set_config('request.jwt.claims', '', false);
reset role;

-- anon has no EXECUTE on RPCs
set local role anon;
select tests.expect_error(
  $$select public.sweep_overdue()$$,
  'permission denied');
select tests.expect_error(
  $$select public.submit_exit_request('Home', 'personal', 'Anon trying', now() + interval '1 day')$$,
  'permission denied');
reset role;

-- ───────────────────────────── admin RPCs require super_admin ─────────────────────────────
set local role authenticated;
select set_config('request.jwt.claim.sub', 'a0000000-0000-0000-0000-000000000002', false);
select tests.expect_error(
  $$select public.admin_create_hostel('20000000-0000-0000-0000-000000000001', 'Hostel C', 'HSTC', 'boys', 50)$$,
  'FORBIDDEN');
select tests.expect_error(
  $$select public.admin_update_settings(30)$$,
  'FORBIDDEN');
select tests.expect_error(
  $$select public.admin_announce('Notice title', 'Notice body text')$$,
  'FORBIDDEN');
select tests.expect_error(
  $$select public.admin_create_warden('New Warden', 'new.warden@test.edu')$$,
  'FORBIDDEN');
select tests.expect_error(
  $$select public.admin_add_holiday('Holiday', current_date)$$,
  'FORBIDDEN');

select set_config('request.jwt.claim.sub', 'c0000000-0000-0000-0000-000000000001', false);
select tests.expect_error(
  $$select public.admin_update_institution(p_name => 'Hacked Institute')$$,
  'FORBIDDEN');
select tests.expect_error(
  $$select public.admin_remove_holiday('00000000-0000-0000-0000-000000000000')$$,
  'FORBIDDEN');
reset role;

rollback;
\echo 'PASS 04_concurrency_authz.sql (DB-16..DB-18)'

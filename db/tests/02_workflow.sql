-- 02_workflow.sql — DB-02..DB-07: workflow happy path, validation, transitions,
-- versions, duplicate prevention, reject/clarify/resubmit/cancel/draft, overdue sweep.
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
insert into public.hostel_buildings (id, hostel_id, name) values
  ('41000000-0000-0000-0000-000000000001', '40000000-0000-0000-0000-000000000001', 'Block A');
insert into public.hostel_floors (id, building_id, name, level) values
  ('42000000-0000-0000-0000-000000000001', '41000000-0000-0000-0000-000000000001', 'Ground', 0);
insert into public.hostel_rooms (id, hostel_id, floor_id, room_number, capacity) values
  ('43000000-0000-0000-0000-000000000001', '40000000-0000-0000-0000-000000000001',
   '42000000-0000-0000-0000-000000000001', 'A-101', 3);

insert into public.profiles (id, role, full_name, email, status) values
  ('a0000000-0000-0000-0000-000000000001', 'super_admin', 'Owner One', 'owner@test.edu', 'active'),
  ('a0000000-0000-0000-0000-000000000002', 'warden', 'Warden A', 'warden.a@test.edu', 'active'),
  ('a0000000-0000-0000-0000-000000000003', 'warden', 'Warden B', 'warden.b@test.edu', 'active'),
  ('a0000000-0000-0000-0000-000000000004', 'warden', 'Warden Unassigned', 'warden.u@test.edu', 'active'),
  ('a0000000-0000-0000-0000-000000000005', 'warden', 'Warden Inactive', 'warden.i@test.edu', 'inactive'),
  ('c0000000-0000-0000-0000-000000000001', 'student', 'Student One', 's1@test.edu', 'active'),
  ('c0000000-0000-0000-0000-000000000002', 'student', 'Student Two', 's2@test.edu', 'active'),
  ('c0000000-0000-0000-0000-000000000003', 'student', 'Student Three', 's3@test.edu', 'active'),
  ('c0000000-0000-0000-0000-000000000004', 'student', 'Student Four', 's4@test.edu', 'active');

insert into public.wardens (id, profile_id, employee_id, status) values
  ('b0000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000002', 'EMP-WA', 'active'),
  ('b0000000-0000-0000-0000-000000000002', 'a0000000-0000-0000-0000-000000000003', 'EMP-WB', 'active'),
  ('b0000000-0000-0000-0000-000000000003', 'a0000000-0000-0000-0000-000000000004', 'EMP-WU', 'active'),
  ('b0000000-0000-0000-0000-000000000004', 'a0000000-0000-0000-0000-000000000005', 'EMP-WI', 'inactive');

insert into public.hostel_wardens (warden_id, hostel_id) values
  ('b0000000-0000-0000-0000-000000000001', '40000000-0000-0000-0000-000000000001'),
  ('b0000000-0000-0000-0000-000000000002', '40000000-0000-0000-0000-000000000002'),
  ('b0000000-0000-0000-0000-000000000004', '40000000-0000-0000-0000-000000000001');

insert into public.students (id, profile_id, roll_no, department_id, academic_year, hostel_id, room_id) values
  ('d0000000-0000-0000-0000-000000000001', 'c0000000-0000-0000-0000-000000000001', 'ROLL01',
   '30000000-0000-0000-0000-000000000001', 2, '40000000-0000-0000-0000-000000000001',
   '43000000-0000-0000-0000-000000000001'),
  ('d0000000-0000-0000-0000-000000000002', 'c0000000-0000-0000-0000-000000000002', 'ROLL02',
   '30000000-0000-0000-0000-000000000001', 2, '40000000-0000-0000-0000-000000000001', null),
  ('d0000000-0000-0000-0000-000000000003', 'c0000000-0000-0000-0000-000000000003', 'ROLL03',
   '30000000-0000-0000-0000-000000000001', 3, '40000000-0000-0000-0000-000000000002', null),
  ('d0000000-0000-0000-0000-000000000004', 'c0000000-0000-0000-0000-000000000004', 'ROLL04',
   '30000000-0000-0000-0000-000000000001', 1, '40000000-0000-0000-0000-000000000001', null);

-- ───────────────────────────── DB-02 validation + happy path ─────────────────────────────
set local role authenticated;
select set_config('request.jwt.claim.sub', 'c0000000-0000-0000-0000-000000000001', false);

select tests.expect_error($$select public.submit_exit_request('', 'personal', 'Valid reason', now() + interval '1 day')$$, 'VALIDATION: destination');
select tests.expect_error($$select public.submit_exit_request(repeat('x', 201), 'personal', 'Valid reason', now() + interval '1 day')$$, 'VALIDATION: destination');
select tests.expect_error($$select public.submit_exit_request('Home', 'personal', 'ab', now() + interval '1 day')$$, 'VALIDATION: reason_text');
select tests.expect_error($$select public.submit_exit_request('Home', 'personal', 'Valid reason', now() - interval '1 minute')$$, 'VALIDATION: expected_return_at');
select tests.expect_error($$select public.submit_exit_request('Home', 'personal', 'Valid reason', now() + interval '1 day', repeat('n', 501))$$, 'VALIDATION: notes');
reset role;

select tests.assert_true(
  (select count(*) from public.exit_requests where student_id = 'd0000000-0000-0000-0000-000000000001') = 0,
  'validation failures must not insert an exit request');

-- submit happy path
set local role authenticated;
select set_config('request.jwt.claim.sub', 'c0000000-0000-0000-0000-000000000001', false);
select id as req1_id from public.submit_exit_request(
  'Home', 'personal', 'Going home for the weekend', now() + interval '1 day',
  'Leave by 6pm', false, 'private note', false
) \gset
-- DB-05 duplicate active submit + draft while active
select tests.expect_error(
  $$select public.submit_exit_request('Home 2', 'personal', 'Another request', now() + interval '2 days')$$,
  'DUPLICATE_ACTIVE_REQUEST');
select tests.expect_error(
  $$select public.save_exit_draft('Draft destination')$$,
  'DUPLICATE_ACTIVE_REQUEST');
reset role;

select tests.assert_true(
  (select state = 'PENDING' and version = 1
      and hostel_id = '40000000-0000-0000-0000-000000000001'
      and destination = 'Home' and reason_text = 'Going home for the weekend'
      and notes = 'Leave by 6pm' and submitted_at is not null and decided_at is null
     from public.exit_requests where id = :'req1_id'),
  'submit creates PENDING v1 request in the student hostel');
select tests.assert_true(
  exists (select 1 from public.administrative_audit_logs
           where action = 'request.submit' and entity_id = :'req1_id'
             and actor_profile_id = 'c0000000-0000-0000-0000-000000000001' and actor_role = 'student'),
  'submit writes audit log with student actor');
select tests.assert_true(
  exists (select 1 from public.notifications
           where recipient_profile_id = 'a0000000-0000-0000-0000-000000000002'
             and type = 'request_submitted' and request_id = :'req1_id'),
  'submit notifies assigned hostel warden');
select tests.assert_true(
  not exists (select 1 from public.movement_events where request_id = :'req1_id'),
  'submitting does not create a movement event');

-- approve (stale version -> conflict, then approve)
set local role authenticated;
select set_config('request.jwt.claim.sub', 'a0000000-0000-0000-0000-000000000002', false);
select tests.expect_error(
  format('select public.decide_exit_request(%L, 0, %L)', :'req1_id'::uuid, 'approve'),
  'VERSION_CONFLICT');
select id as req1_id from public.decide_exit_request(:'req1_id', 1, 'approve', 'Approved, stay safe') \gset
reset role;

select tests.assert_true(
  (select state = 'APPROVED' and version = 2
      and decided_at is not null
      and decided_by = 'a0000000-0000-0000-0000-000000000002'
      and decision_note = 'Approved, stay safe'
     from public.exit_requests where id = :'req1_id'),
  'approve transitions PENDING -> APPROVED and bumps version');
select tests.assert_true(
  exists (select 1 from public.administrative_audit_logs
           where action = 'request.approve' and entity_id = :'req1_id'
             and actor_profile_id = 'a0000000-0000-0000-0000-000000000002'),
  'approve writes audit log');
select tests.assert_true(
  exists (select 1 from public.notifications
           where recipient_profile_id = 'c0000000-0000-0000-0000-000000000001'
             and type = 'request_approved' and request_id = :'req1_id'),
  'approve notifies student');
select tests.assert_true(
  not exists (select 1 from public.movement_events where request_id = :'req1_id'),
  'approval is not physical departure (no movement event yet)');

-- verify exit
set local role authenticated;
select set_config('request.jwt.claim.sub', 'a0000000-0000-0000-0000-000000000002', false);
select tests.expect_error(
  format('select public.verify_exit(%L, 1)', :'req1_id'::uuid),
  'VERSION_CONFLICT');
select id as req1_id from public.verify_exit(:'req1_id', 2) \gset
reset role;

select tests.assert_true(
  (select state = 'EXIT_VERIFIED' and version = 3 and exited_at is not null
      and exited_verified_by = 'a0000000-0000-0000-0000-000000000002'
     from public.exit_requests where id = :'req1_id'),
  'verify_exit transitions APPROVED -> EXIT_VERIFIED');
select tests.assert_true(
  exists (select 1 from public.movement_events
           where request_id = :'req1_id' and event_type = 'EXIT_VERIFIED'
             and actor_profile_id = 'a0000000-0000-0000-0000-000000000002'
             and actor_role = 'warden' and metadata ->> 'source' = 'warden-gate'),
  'verify_exit appends EXIT_VERIFIED movement event');
select tests.assert_true(
  exists (select 1 from public.administrative_audit_logs
           where action = 'movement.verify_exit' and entity_id = :'req1_id'),
  'verify_exit writes audit log');
select tests.assert_true(
  exists (select 1 from public.notifications
           where recipient_profile_id = 'c0000000-0000-0000-0000-000000000001'
             and type = 'exit_verified' and request_id = :'req1_id'),
  'verify_exit notifies student');
select tests.assert_true(
  exists (select 1 from public.notifications
           where recipient_profile_id = 'a0000000-0000-0000-0000-000000000001'
             and type = 'exit_verified' and request_id = :'req1_id'),
  'verify_exit notifies super admin');

-- confirm return
set local role authenticated;
select set_config('request.jwt.claim.sub', 'c0000000-0000-0000-0000-000000000001', false);
select tests.expect_error(
  format('select public.confirm_return(%L, 2)', :'req1_id'::uuid),
  'VERSION_CONFLICT');
select id as req1_id from public.confirm_return(:'req1_id', 3) \gset
reset role;

select tests.assert_true(
  (select state = 'RETURN_PENDING' and version = 4 and return_confirmed_at is not null
     from public.exit_requests where id = :'req1_id'),
  'confirm_return transitions EXIT_VERIFIED -> RETURN_PENDING');
select tests.assert_true(
  exists (select 1 from public.movement_events
           where request_id = :'req1_id' and event_type = 'RETURN_CONFIRMED'
             and actor_profile_id = 'c0000000-0000-0000-0000-000000000001'
             and actor_role = 'student'
             and metadata ->> 'lateReturn' = 'false'
             and metadata ->> 'source' = 'student-app'),
  'confirm_return appends RETURN_CONFIRMED movement event');
select tests.assert_true(
  exists (select 1 from public.administrative_audit_logs
           where action = 'request.confirm_return' and entity_id = :'req1_id'),
  'confirm_return writes audit log');
select tests.assert_true(
  exists (select 1 from public.notifications
           where recipient_profile_id = 'a0000000-0000-0000-0000-000000000002'
             and type = 'return_confirmed' and request_id = :'req1_id'),
  'confirm_return notifies warden');

-- verify return
set local role authenticated;
select set_config('request.jwt.claim.sub', 'a0000000-0000-0000-0000-000000000002', false);
select tests.expect_error(
  format('select public.verify_return(%L, 3)', :'req1_id'::uuid),
  'VERSION_CONFLICT');
select id as req1_id from public.verify_return(:'req1_id', 4) \gset
reset role;

select tests.assert_true(
  (select state = 'RETURNED' and version = 5 and returned_at is not null
      and returned_at >= exited_at
      and return_verified_by = 'a0000000-0000-0000-0000-000000000002'
     from public.exit_requests where id = :'req1_id'),
  'verify_return transitions RETURN_PENDING -> RETURNED');
select tests.assert_true(
  exists (select 1 from public.movement_events
           where request_id = :'req1_id' and event_type = 'RETURN_VERIFIED'
             and actor_profile_id = 'a0000000-0000-0000-0000-000000000002'
             and actor_role = 'warden'
             and metadata ->> 'earlyReturn' = 'true'
             and metadata ->> 'lateReturn' = 'false'
             and metadata ->> 'source' = 'warden-gate'),
  'verify_return appends RETURN_VERIFIED event with early/late metadata');
select tests.assert_true(
  exists (select 1 from public.administrative_audit_logs
           where action = 'movement.verify_return' and entity_id = :'req1_id'),
  'verify_return writes audit log');
select tests.assert_true(
  exists (select 1 from public.notifications
           where recipient_profile_id = 'c0000000-0000-0000-0000-000000000001'
             and type = 'return_verified' and request_id = :'req1_id'),
  'verify_return notifies student');

-- ───────────────────────────── DB-03/DB-04 invalid transitions & stale versions ─────────────────────────────
set local role authenticated;
select set_config('request.jwt.claim.sub', 'c0000000-0000-0000-0000-000000000002', false);
select id as req2_id from public.submit_exit_request(
  'Guardian home', 'family', 'Family visit this weekend', now() + interval '1 day'
) \gset
-- cannot confirm return before physical exit
select tests.expect_error(format('select public.confirm_return(%L, 1)', :'req2_id'::uuid), 'INVALID_TRANSITION');
reset role;

set local role authenticated;
select set_config('request.jwt.claim.sub', 'a0000000-0000-0000-0000-000000000002', false);
select tests.expect_error(format('select public.verify_exit(%L, 1)', :'req2_id'::uuid), 'INVALID_TRANSITION');
select tests.expect_error(format('select public.decide_exit_request(%L, 1, %L)', :'req2_id'::uuid, 'maybe'), 'VALIDATION: decision');
select id as req2_id from public.decide_exit_request(:'req2_id', 1, 'approve', 'ok') \gset
-- second decision on APPROVED
select tests.expect_error(format('select public.decide_exit_request(%L, 2, %L)', :'req2_id'::uuid, 'approve'), 'INVALID_TRANSITION');
-- stale version
select tests.expect_error(format('select public.verify_exit(%L, 1)', :'req2_id'::uuid), 'VERSION_CONFLICT');
select tests.expect_error(format('select public.verify_return(%L, 2)', :'req2_id'::uuid), 'INVALID_TRANSITION');
select id as req2_id from public.verify_exit(:'req2_id', 2) \gset
reset role;

set local role authenticated;
select set_config('request.jwt.claim.sub', 'c0000000-0000-0000-0000-000000000002', false);
-- resubmit only valid from NEEDS_CLARIFICATION
select tests.expect_error(
  format('select public.resubmit_exit_request(%L, 3, %L, %L, %L, now() + interval %L)',
         :'req2_id'::uuid, 'Home', 'personal', 'Trying to resubmit', '1 day'),
  'INVALID_TRANSITION');
select tests.expect_error(format('select public.confirm_return(%L, 2)', :'req2_id'::uuid), 'VERSION_CONFLICT');
select id as req2_id from public.confirm_return(:'req2_id', 3) \gset
reset role;

set local role authenticated;
select set_config('request.jwt.claim.sub', 'a0000000-0000-0000-0000-000000000002', false);
select tests.expect_error(format('select public.verify_return(%L, 3)', :'req2_id'::uuid), 'VERSION_CONFLICT');
select id as req2_id from public.verify_return(:'req2_id', 4) \gset
-- verify_return on RETURNED is invalid
select tests.expect_error(format('select public.verify_return(%L, 5)', :'req2_id'::uuid), 'INVALID_TRANSITION');
-- verify_return directly from EXIT_VERIFIED is covered below with student4
reset role;

set local role authenticated;
select set_config('request.jwt.claim.sub', 'c0000000-0000-0000-0000-000000000002', false);
select tests.expect_error(format('select public.confirm_return(%L, 5)', :'req2_id'::uuid), 'INVALID_TRANSITION');
select tests.expect_error(format('select public.cancel_exit_request(%L, 5, %L)', :'req2_id'::uuid, 'nope'), 'INVALID_TRANSITION');
reset role;

-- verify_return direct from EXIT_VERIFIED (no student return confirmation needed when warden verifies at gate)
reset role;
insert into public.exit_requests (id, student_id, hostel_id, destination, reason_category, reason_text,
  expected_return_at, state, version, submitted_at, decided_at, exited_at, exited_verified_by)
values ('e2000000-0000-0000-0000-000000000001', 'd0000000-0000-0000-0000-000000000002',
  '40000000-0000-0000-0000-000000000001', 'Library', 'academic', 'Late study session',
  now() + interval '4 hours', 'EXIT_VERIFIED', 3, now() - interval '2 hours',
  now() - interval '2 hours', now() - interval '1 hour', 'a0000000-0000-0000-0000-000000000002');
set local role authenticated;
select set_config('request.jwt.claim.sub', 'a0000000-0000-0000-0000-000000000002', false);
select id as direct_id from public.verify_return('e2000000-0000-0000-0000-000000000001', 3) \gset
reset role;
select tests.assert_true(
  (select state = 'RETURNED' and version = 4 from public.exit_requests where id = 'e2000000-0000-0000-0000-000000000001'),
  'verify_return is allowed directly from EXIT_VERIFIED');

-- ───────────────────────────── DB-06 reject/clarify/resubmit/cancel ─────────────────────────────
set local role authenticated;
select set_config('request.jwt.claim.sub', 'c0000000-0000-0000-0000-000000000003', false);
select id as req3_id from public.submit_exit_request(
  'City mall', 'shopping', 'Buying textbooks', now() + interval '8 hours'
) \gset
reset role;

set local role authenticated;
select set_config('request.jwt.claim.sub', 'a0000000-0000-0000-0000-000000000003', false);
-- reject/clarify require a note
select tests.expect_error(format('select public.decide_exit_request(%L, 1, %L, null)', :'req3_id'::uuid, 'reject'), 'VALIDATION: note');
select tests.expect_error(format('select public.decide_exit_request(%L, 1, %L, %L)', :'req3_id'::uuid, 'clarify', '  '), 'VALIDATION: note');
select id as req3_id from public.decide_exit_request(:'req3_id', 1, 'reject', 'Not allowed during exams') \gset
reset role;
select tests.assert_true(
  (select state = 'REJECTED' and version = 2 and decided_at is not null
      and decision_note = 'Not allowed during exams'
      and decided_by = 'a0000000-0000-0000-0000-000000000003'
     from public.exit_requests where id = :'req3_id'),
  'reject requires note and sets REJECTED');
select tests.assert_true(
  exists (select 1 from public.notifications
           where recipient_profile_id = 'c0000000-0000-0000-0000-000000000003'
             and type = 'request_rejected' and request_id = :'req3_id'),
  'reject notifies student');
select tests.assert_true(
  exists (select 1 from public.administrative_audit_logs
           where action = 'request.reject' and entity_id = :'req3_id'),
  'reject writes audit log');

-- rejected is terminal for that row; student can submit a fresh request
set local role authenticated;
select set_config('request.jwt.claim.sub', 'c0000000-0000-0000-0000-000000000003', false);
select tests.expect_error(
  format('select public.resubmit_exit_request(%L, 2, %L, %L, %L, now() + interval %L)',
         :'req3_id'::uuid, 'City mall', 'shopping', 'Buying textbooks again', '8 hours'),
  'INVALID_TRANSITION');
select id as req3b_id from public.submit_exit_request(
  'City mall', 'shopping', 'Buying textbooks again', now() + interval '8 hours'
) \gset
reset role;

set local role authenticated;
select set_config('request.jwt.claim.sub', 'a0000000-0000-0000-0000-000000000003', false);
select id as req3b_id from public.decide_exit_request(:'req3b_id', 1, 'clarify', 'Please mention who you are going with') \gset
reset role;
select tests.assert_true(
  (select state = 'NEEDS_CLARIFICATION' and version = 2
      and clarification_note = 'Please mention who you are going with'
      and clarification_requested_at is not null
     from public.exit_requests where id = :'req3b_id'),
  'clarify requires note and sets NEEDS_CLARIFICATION');
select tests.assert_true(
  exists (select 1 from public.notifications
           where recipient_profile_id = 'c0000000-0000-0000-0000-000000000003'
             and type = 'request_clarification' and request_id = :'req3b_id'),
  'clarify notifies student');
select tests.assert_true(
  exists (select 1 from public.administrative_audit_logs
           where action = 'request.clarify' and entity_id = :'req3b_id'),
  'clarify writes audit log');

set local role authenticated;
select set_config('request.jwt.claim.sub', 'c0000000-0000-0000-0000-000000000003', false);
select tests.expect_error(
  format('select public.resubmit_exit_request(%L, 1, %L, %L, %L, now() + interval %L)',
         :'req3b_id'::uuid, 'City mall with friend', 'shopping', 'Buying textbooks with a friend', '8 hours'),
  'VERSION_CONFLICT');
select id as req3b_id from public.resubmit_exit_request(
  :'req3b_id', 2, 'City mall with friend', 'shopping', 'Buying textbooks with a friend',
  now() + interval '8 hours', 'Going with roommate', false, false
) \gset
reset role;
select tests.assert_true(
  (select state = 'PENDING' and version = 3
      and destination = 'City mall with friend'
      and reason_text = 'Buying textbooks with a friend'
     from public.exit_requests where id = :'req3b_id'),
  'resubmit transitions NEEDS_CLARIFICATION -> PENDING with changed fields');
select tests.assert_true(
  exists (select 1 from public.notifications
           where recipient_profile_id = 'a0000000-0000-0000-0000-000000000003'
             and type = 'request_resubmitted' and request_id = :'req3b_id'),
  'resubmit notifies warden');
select tests.assert_true(
  exists (select 1 from public.administrative_audit_logs
           where action = 'request.resubmit' and entity_id = :'req3b_id'),
  'resubmit writes audit log');

set local role authenticated;
select set_config('request.jwt.claim.sub', 'a0000000-0000-0000-0000-000000000003', false);
select id as req3b_id from public.decide_exit_request(:'req3b_id', 3, 'approve', 'Approved') \gset
reset role;

set local role authenticated;
select set_config('request.jwt.claim.sub', 'c0000000-0000-0000-0000-000000000003', false);
select tests.expect_error(format('select public.cancel_exit_request(%L, 3, %L)', :'req3b_id'::uuid, 'Plans changed'), 'VERSION_CONFLICT');
select id as req3b_id from public.cancel_exit_request(:'req3b_id', 4, 'Plans changed') \gset
select tests.expect_error(format('select public.cancel_exit_request(%L, 5, %L)', :'req3b_id'::uuid, 'Again'), 'INVALID_TRANSITION');
reset role;
select tests.assert_true(
  (select state = 'CANCELLED' and version = 5 and cancelled_at is not null
      and cancel_reason = 'Plans changed'
     from public.exit_requests where id = :'req3b_id'),
  'cancel transitions APPROVED -> CANCELLED with reason');
select tests.assert_true(
  exists (select 1 from public.notifications
           where recipient_profile_id = 'a0000000-0000-0000-0000-000000000003'
             and type = 'request_cancelled' and request_id = :'req3b_id'),
  'cancel notifies warden');
select tests.assert_true(
  exists (select 1 from public.administrative_audit_logs
           where action = 'request.cancel' and entity_id = :'req3b_id'),
  'cancel writes audit log');

-- cancelled is terminal; new submission allowed
set local role authenticated;
select set_config('request.jwt.claim.sub', 'c0000000-0000-0000-0000-000000000003', false);
select id as req3c_id from public.submit_exit_request(
  'City library', 'academic', 'Group study', now() + interval '5 hours'
) \gset
reset role;
select tests.assert_true(
  (select state = 'PENDING' and version = 1 from public.exit_requests where id = :'req3c_id'),
  'new request allowed after cancellation');

-- ───────────────────────────── draft flow (student4) ─────────────────────────────
set local role authenticated;
select set_config('request.jwt.claim.sub', 'c0000000-0000-0000-0000-000000000004', false);
select id as req4_id from public.save_exit_draft('Draft destination') \gset
reset role;
select tests.assert_true(
  (select state = 'DRAFT' and version = 1 and destination = 'Draft destination'
      and reason_text = '' and submitted_at is null
     from public.exit_requests where id = :'req4_id'),
  'save_exit_draft creates a DRAFT');

set local role authenticated;
select set_config('request.jwt.claim.sub', 'c0000000-0000-0000-0000-000000000004', false);
select id as req4_id from public.save_exit_draft(
  p_reason_category => 'personal', p_reason_text => 'Draft reason text', p_notes => 'Draft notes'
) \gset
select tests.expect_error($$select public.save_exit_draft(p_notes => repeat('n', 501))$$, 'VALIDATION: notes');
select tests.expect_error($$select public.save_exit_draft(p_destination => repeat('d', 201))$$, 'VALIDATION: destination');
-- submitting fills in the existing draft instead of creating a second row
select id as req4_id from public.submit_exit_request(
  'Final destination', 'personal', 'Final valid reason', now() + interval '6 hours'
) \gset
select tests.expect_error(
  $$select public.save_exit_draft('Another draft while active')$$,
  'DUPLICATE_ACTIVE_REQUEST');
reset role;
select tests.assert_true(
  (select state = 'PENDING' and version = 3 and destination = 'Final destination'
      and submitted_at is not null
     from public.exit_requests where id = :'req4_id'),
  'submit converts existing draft to PENDING with incremented version');
select tests.assert_true(
  (select count(*) from public.exit_requests
    where student_id = 'd0000000-0000-0000-0000-000000000004') = 1,
  'submitting a draft does not create a duplicate request row');

set local role authenticated;
select set_config('request.jwt.claim.sub', 'c0000000-0000-0000-0000-000000000004', false);
select id as req4_id from public.cancel_exit_request(:'req4_id', 3, 'No longer needed') \gset
-- fresh draft with defaults, then emergency validation and draft cancel
select id as req4b_id from public.save_exit_draft() \gset
select tests.expect_error($$select public.save_exit_draft(p_is_emergency => true)$$, 'VALIDATION: reason_text');
select id as req4b_id from public.save_exit_draft(p_destination => 'Second draft') \gset
select id as req4b_id from public.cancel_exit_request(:'req4b_id', 2, null) \gset
reset role;
select tests.assert_true(
  (select state = 'CANCELLED' and version = 4 and destination = 'Final destination' from public.exit_requests where id = :'req4_id'),
  'cancelling a PENDING request sets CANCELLED');
select tests.assert_true(
  (select state = 'CANCELLED' and version = 3 and destination = 'Second draft'
     from public.exit_requests where id = :'req4b_id'),
  'draft can be updated and cancelled');

-- ───────────────────────────── DB-07 sweep_overdue ─────────────────────────────
reset role;
select set_config('request.jwt.claim.sub', '', false);

insert into public.exit_requests (id, student_id, hostel_id, destination, reason_category, reason_text,
  expected_return_at, state, version, submitted_at, decided_at, exited_at, exited_verified_by)
values
  -- eligible: student1 (previous request RETURNED), EXIT_VERIFIED and past expected return
  ('e1000000-0000-0000-0000-000000000001', 'd0000000-0000-0000-0000-000000000001',
   '40000000-0000-0000-0000-000000000001', 'Home', 'personal', 'Weekend trip',
   now() - interval '2 hours', 'EXIT_VERIFIED', 5, now() - interval '6 hours',
   now() - interval '6 hours', now() - interval '5 hours', 'a0000000-0000-0000-0000-000000000002'),
  -- not eligible: still APPROVED even though expected return is past
  ('e1000000-0000-0000-0000-000000000002', 'd0000000-0000-0000-0000-000000000002',
   '40000000-0000-0000-0000-000000000001', 'Home', 'personal', 'Approved but never verified exit',
   now() - interval '1 hour', 'APPROVED', 2, now() - interval '8 hours',
   now() - interval '7 hours', null, null),
  -- not eligible: EXIT_VERIFIED but expected return is in the future
  ('e1000000-0000-0000-0000-000000000003', 'd0000000-0000-0000-0000-000000000004',
   '40000000-0000-0000-0000-000000000001', 'Library', 'academic', 'Evening study',
   now() + interval '3 hours', 'EXIT_VERIFIED', 3, now() - interval '3 hours',
   now() - interval '3 hours', now() - interval '2 hours', 'a0000000-0000-0000-0000-000000000002');

select tests.assert_true(public.sweep_overdue() = 1, 'sweep flags exactly the one eligible request');
select tests.assert_true(public.sweep_overdue() = 0, 'second sweep is idempotent');

select tests.assert_true(
  (select state = 'OVERDUE' and version = 6 and overdue_flagged_at is not null
     from public.exit_requests where id = 'e1000000-0000-0000-0000-000000000001'),
  'eligible EXIT_VERIFIED request becomes OVERDUE');
select tests.assert_true(
  (select state = 'APPROVED' and version = 2 and overdue_flagged_at is null
     from public.exit_requests where id = 'e1000000-0000-0000-0000-000000000002'),
  'APPROVED request is never marked overdue');
select tests.assert_true(
  (select state = 'EXIT_VERIFIED' and version = 3 and overdue_flagged_at is null
     from public.exit_requests where id = 'e1000000-0000-0000-0000-000000000003'),
  'EXIT_VERIFIED request with future return is not marked overdue');
select tests.assert_true(
  (select count(*) from public.movement_events where event_type = 'OVERDUE_FLAGGED') = 1
  and exists (select 1 from public.movement_events
               where request_id = 'e1000000-0000-0000-0000-000000000001'
                 and event_type = 'OVERDUE_FLAGGED'
                 and actor_profile_id is null and actor_role = 'system'
                 and metadata ->> 'source' = 'system-sweep'),
  'sweep appends system OVERDUE_FLAGGED event');
select tests.assert_true(
  exists (select 1 from public.administrative_audit_logs
           where action = 'system.overdue_sweep'
             and entity_id = 'e1000000-0000-0000-0000-000000000001'
             and actor_profile_id is null and actor_role = 'system'),
  'sweep writes system audit log');
select tests.assert_true(
  exists (select 1 from public.notifications
           where recipient_profile_id = 'a0000000-0000-0000-0000-000000000002'
             and type = 'overdue_alert' and request_id = 'e1000000-0000-0000-0000-000000000001')
  and exists (select 1 from public.notifications
           where recipient_profile_id = 'a0000000-0000-0000-0000-000000000001'
             and type = 'overdue_alert' and request_id = 'e1000000-0000-0000-0000-000000000001'),
  'sweep notifies hostel warden and super admin');

-- overdue return flow: student confirms late, warden verifies late
set local role authenticated;
select set_config('request.jwt.claim.sub', 'c0000000-0000-0000-0000-000000000001', false);
select id as overdue_id from public.confirm_return('e1000000-0000-0000-0000-000000000001', 6) \gset
reset role;
select tests.assert_true(
  (select state = 'RETURN_PENDING' and version = 7 from public.exit_requests
    where id = 'e1000000-0000-0000-0000-000000000001'),
  'student can confirm return from OVERDUE');
select tests.assert_true(
  exists (select 1 from public.movement_events
           where request_id = 'e1000000-0000-0000-0000-000000000001'
             and event_type = 'RETURN_CONFIRMED'
             and metadata ->> 'lateReturn' = 'true'),
  'late return confirmation event has lateReturn=true');
select tests.assert_true(
  exists (select 1 from public.administrative_audit_logs
           where action = 'request.confirm_return'
             and entity_id = 'e1000000-0000-0000-0000-000000000001'
             and metadata ->> 'lateReturn' = 'true'),
  'late return confirmation audit has lateReturn=true');

set local role authenticated;
select set_config('request.jwt.claim.sub', 'a0000000-0000-0000-0000-000000000002', false);
select id as overdue_id from public.verify_return('e1000000-0000-0000-0000-000000000001', 7) \gset
reset role;
select tests.assert_true(
  (select state = 'RETURNED' and version = 8 and returned_at >= exited_at
     from public.exit_requests where id = 'e1000000-0000-0000-0000-000000000001'),
  'warden verify_return closes an overdue request');
select tests.assert_true(
  exists (select 1 from public.movement_events
           where request_id = 'e1000000-0000-0000-0000-000000000001'
             and event_type = 'RETURN_VERIFIED'
             and metadata ->> 'lateReturn' = 'true'
             and metadata ->> 'source' = 'warden-gate'),
  'late return verification event has lateReturn=true');
select tests.assert_true(
  exists (select 1 from public.administrative_audit_logs
           where action = 'movement.verify_return'
             and entity_id = 'e1000000-0000-0000-0000-000000000001'
             and metadata ->> 'lateReturn' = 'true'),
  'late return verification audit has lateReturn=true');

rollback;

-- 06_corrections.sql — DB-15: correction requests & review overlay, plus
-- notifications, preferences, emergency report and super-admin RPC coverage.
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
  ('c0000000-0000-0000-0000-000000000001', 'student', 'Student One', 's1@test.edu', 'active'),
  ('c0000000-0000-0000-0000-000000000002', 'student', 'Student Two', 's2@test.edu', 'active'),
  ('c0000000-0000-0000-0000-000000000003', 'student', 'Student Three', 's3@test.edu', 'active');

insert into public.wardens (id, profile_id, employee_id, status) values
  ('b0000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000002', 'EMP-WA', 'active'),
  ('b0000000-0000-0000-0000-000000000002', 'a0000000-0000-0000-0000-000000000003', 'EMP-WB', 'active');
insert into public.hostel_wardens (warden_id, hostel_id) values
  ('b0000000-0000-0000-0000-000000000001', '40000000-0000-0000-0000-000000000001'),
  ('b0000000-0000-0000-0000-000000000002', '40000000-0000-0000-0000-000000000002');

insert into public.students (id, profile_id, roll_no, department_id, academic_year, hostel_id) values
  ('d0000000-0000-0000-0000-000000000001', 'c0000000-0000-0000-0000-000000000001', 'ROLL01',
   '30000000-0000-0000-0000-000000000001', 2, '40000000-0000-0000-0000-000000000001'),
  ('d0000000-0000-0000-0000-000000000002', 'c0000000-0000-0000-0000-000000000002', 'ROLL02',
   '30000000-0000-0000-0000-000000000001', 2, '40000000-0000-0000-0000-000000000001'),
  ('d0000000-0000-0000-0000-000000000003', 'c0000000-0000-0000-0000-000000000003', 'ROLL03',
   '30000000-0000-0000-0000-000000000001', 3, '40000000-0000-0000-0000-000000000002');

insert into public.exit_requests (id, student_id, hostel_id, destination, reason_category, reason_text,
  expected_return_at, notes, state, version, submitted_at, decided_at, exited_at,
  return_confirmed_at, returned_at, decided_by, exited_verified_by, return_verified_by,
  created_at, corrected_fields)
values
  ('e8000000-0000-0000-0000-000000000001', 'd0000000-0000-0000-0000-000000000001',
   '40000000-0000-0000-0000-000000000001', 'Home', 'personal', 'Original reason text',
   '2030-01-01T10:00:00Z', 'Original notes', 'RETURNED', 5,
   '2029-12-30T10:00:00Z', '2029-12-30T11:00:00Z', '2029-12-31T08:00:00Z',
   '2030-01-02T07:30:00Z', '2030-01-02T08:00:00Z',
   'a0000000-0000-0000-0000-000000000002', 'a0000000-0000-0000-0000-000000000002',
   'a0000000-0000-0000-0000-000000000002', '2029-12-30T09:00:00Z', '{}'::jsonb);

insert into public.movement_events (id, request_id, student_id, hostel_id, event_type,
  actor_profile_id, actor_role, occurred_at, note, metadata)
values
  ('e8100000-0000-0000-0000-000000000001', 'e8000000-0000-0000-0000-000000000001',
   'd0000000-0000-0000-0000-000000000001', '40000000-0000-0000-0000-000000000001',
   'RETURN_VERIFIED', 'a0000000-0000-0000-0000-000000000002', 'warden',
   '2030-01-02T08:00:00Z', 'Gate verified',
   '{"source":"warden-gate","lateReturn":false}'::jsonb);

-- ───────────────────────────── request_correction authz & validation ─────────────────────────────
set local role authenticated;
select set_config('request.jwt.claim.sub', 'c0000000-0000-0000-0000-000000000002', false);
-- another student cannot request correction on student1 request
select tests.expect_error(
  $$select public.request_correction('e8000000-0000-0000-0000-000000000001', 'Trying to correct someone else request', '{"destination":"X"}'::jsonb)$$,
  'FORBIDDEN');
reset role;

set local role authenticated;
select set_config('request.jwt.claim.sub', 'a0000000-0000-0000-0000-000000000003', false);
-- warden B is not assigned to hostel A
select tests.expect_error(
  $$select public.request_correction('e8000000-0000-0000-0000-000000000001', 'Unassigned warden attempting correction', '{"destination":"X"}'::jsonb)$$,
  'FORBIDDEN');
reset role;

set local role authenticated;
select set_config('request.jwt.claim.sub', 'c0000000-0000-0000-0000-000000000001', false);
-- owner validation errors
select tests.expect_error(
  $$select public.request_correction('e8000000-0000-0000-0000-000000000001', 'short', '{"destination":"Home Town"}'::jsonb)$$,
  'VALIDATION: reason');
select tests.expect_error(
  $$select public.request_correction('e8000000-0000-0000-0000-000000000001', 'Reason long enough to pass', '{}'::jsonb)$$,
  'VALIDATION: proposed_changes');
select tests.expect_error(
  $$select public.request_correction('e8000000-0000-0000-0000-000000000001', 'Reason long enough to pass', '[]'::jsonb)$$,
  'VALIDATION: proposed_changes');
select tests.expect_error(
  $$select public.request_correction('e8000000-0000-0000-0000-000000000001', 'Reason long enough to pass', '{"state":"APPROVED"}'::jsonb)$$,
  'VALIDATION: proposed_changes');
select tests.expect_error(
  $$select public.request_correction('e8000000-0000-0000-0000-000000000001', 'Reason long enough to pass', '{"reasonText":"Camel case is not allowed"}'::jsonb)$$,
  'VALIDATION: proposed_changes');
select tests.expect_error(
  $$select public.request_correction('e8000000-0000-0000-0000-000000000001', 'Reason long enough to pass', '{"destination":123}'::jsonb)$$,
  'VALIDATION: destination');
select tests.expect_error(
  $$select public.request_correction('e8000000-0000-0000-0000-000000000001', 'Reason long enough to pass', '{"destination":"   "}'::jsonb)$$,
  'VALIDATION: destination');
select tests.expect_error(
  $$select public.request_correction('e8000000-0000-0000-0000-000000000001', 'Reason long enough to pass', '{"reason_text":"ab"}'::jsonb)$$,
  'VALIDATION: reason_text');
select tests.expect_error(
  $$select public.request_correction('e8000000-0000-0000-0000-000000000001', 'Reason long enough to pass', jsonb_build_object('notes', repeat('n', 501)))$$,
  'VALIDATION: notes');
-- invalid timestamp
select tests.expect_error(
  $$select public.request_correction('e8000000-0000-0000-0000-000000000001', 'Reason long enough to pass', '{"expected_return_at":"not-a-date"}'::jsonb)$$,
  'VALIDATION: expected_return_at');
-- non-existent request
select tests.expect_error(
  $$select public.request_correction('eeeeeeee-eeee-eeee-eeee-eeeeeeeeeeee', 'Reason long enough to pass', '{"destination":"Home Town"}'::jsonb)$$,
  'NOT_FOUND');
reset role;

-- ───────────────────────────── create correction requests (c1..c3) ─────────────────────────────
set local role authenticated;
select set_config('request.jwt.claim.sub', 'c0000000-0000-0000-0000-000000000001', false);
select id as c1_id from public.request_correction(
  'e8000000-0000-0000-0000-000000000001',
  '  Destination detail was recorded incorrectly  ',
  '{"destination":"Home Town","notes":"Corrected notes"}'::jsonb
) \gset
reset role;
select tests.assert_true(
  (select status = 'pending' and requested_by = 'c0000000-0000-0000-0000-000000000001'
      and reason = 'Destination detail was recorded incorrectly'
      and proposed_changes = '{"destination":"Home Town","notes":"Corrected notes"}'::jsonb
      and reviewed_by is null and reviewed_at is null
     from public.correction_requests where id = :'c1_id'),
  'student owner can request a correction with trimmed reason and normalized patch');
select tests.assert_true(
  exists (select 1 from public.administrative_audit_logs
           where action = 'correction.request' and entity_type = 'exit_request'
             and entity_id = 'e8000000-0000-0000-0000-000000000001'
             and actor_profile_id = 'c0000000-0000-0000-0000-000000000001'
             and actor_role = 'student'
             and metadata ->> 'correctionId' = :'c1_id'
             and metadata -> 'fields' = '["destination","notes"]'::jsonb),
  'correction request writes audit log with fields');
select tests.assert_true(
  exists (select 1 from public.notifications
           where recipient_profile_id = 'a0000000-0000-0000-0000-000000000001'
             and type = 'correction' and request_id = 'e8000000-0000-0000-0000-000000000001'
             and title = 'Correction requested by Student One'
             and body like '%destination, notes%'),
  'correction request notifies super admins');

set local role authenticated;
select set_config('request.jwt.claim.sub', 'a0000000-0000-0000-0000-000000000002', false);
select id as c2_id from public.request_correction(
  'e8000000-0000-0000-0000-000000000001',
  'Student requested correction at the gate',
  '{"reason_text":"Updated reason text","expected_return_at":"2030-06-15T10:30:00+05:30"}'::jsonb
) \gset
reset role;
select tests.assert_true(
  (select requested_by = 'a0000000-0000-0000-0000-000000000002'
      and status = 'pending'
      and proposed_changes ->> 'expected_return_at' = '2030-06-15T05:00:00Z'
      and proposed_changes ->> 'reason_text' = 'Updated reason text'
     from public.correction_requests where id = :'c2_id'),
  'assigned warden can request correction; expected_return_at normalized to UTC ISO');
select tests.assert_true(
  exists (select 1 from public.administrative_audit_logs
           where action = 'correction.request' and actor_profile_id = 'a0000000-0000-0000-0000-000000000002'
             and actor_role = 'warden' and metadata ->> 'correctionId' = :'c2_id'),
  'warden correction request audit attributes warden actor');
select tests.assert_true(
  exists (select 1 from public.notifications
           where recipient_profile_id = 'a0000000-0000-0000-0000-000000000001'
             and type = 'correction'
             and title = 'Correction requested by Warden A'
             and body like '%expected_return_at, reason_text%'),
  'warden correction request notifies super admins');

set local role authenticated;
select set_config('request.jwt.claim.sub', 'a0000000-0000-0000-0000-000000000001', false);
select id as c3_id from public.request_correction(
  'e8000000-0000-0000-0000-000000000001',
  'Owner noticed a typo in notes',
  '{"notes":"Owner-corrected notes"}'::jsonb
) \gset
reset role;
select tests.assert_true(
  (select status = 'pending' and requested_by = 'a0000000-0000-0000-0000-000000000001'
     from public.correction_requests where id = :'c3_id'),
  'super admin can request a correction');
select tests.assert_true(
  (select count(*) from public.notifications
    where recipient_profile_id = 'a0000000-0000-0000-0000-000000000001'
      and type = 'correction' and request_id = 'e8000000-0000-0000-0000-000000000001') = 2,
  'super admin requester is excluded from super-admin correction notification');

-- correction request RLS visibility
set local role authenticated;
select set_config('request.jwt.claim.sub', 'c0000000-0000-0000-0000-000000000001', false);
select tests.assert_true((select count(*) from public.correction_requests) = 3,
  'owner student sees all corrections on own request');
select set_config('request.jwt.claim.sub', 'a0000000-0000-0000-0000-000000000002', false);
select tests.assert_true((select count(*) from public.correction_requests) = 3,
  'assigned warden sees corrections for assigned hostel request');
select set_config('request.jwt.claim.sub', 'a0000000-0000-0000-0000-000000000003', false);
select tests.assert_true((select count(*) from public.correction_requests) = 0,
  'unassigned warden sees no correction requests');
select set_config('request.jwt.claim.sub', 'c0000000-0000-0000-0000-000000000002', false);
select tests.assert_true((select count(*) from public.correction_requests) = 0,
  'unrelated student sees no correction requests');
reset role;

-- ───────────────────────────── review authz ─────────────────────────────
set local role authenticated;
select set_config('request.jwt.claim.sub', 'c0000000-0000-0000-0000-000000000001', false);
select tests.expect_error(
  format('select public.review_correction(%L, true)', :'c1_id'::uuid), 'FORBIDDEN');
select set_config('request.jwt.claim.sub', 'a0000000-0000-0000-0000-000000000002', false);
select tests.expect_error(
  format('select public.review_correction(%L, true)', :'c1_id'::uuid), 'FORBIDDEN');
select set_config('request.jwt.claim.sub', 'a0000000-0000-0000-0000-000000000003', false);
select tests.expect_error(
  format('select public.review_correction(%L, true)', :'c1_id'::uuid), 'FORBIDDEN');
select set_config('request.jwt.claim.sub', 'a0000000-0000-0000-0000-000000000001', false);
select tests.expect_error(
  $$select public.review_correction('eeeeeeee-eeee-eeee-eeee-eeeeeeeeeeee', true)$$, 'NOT_FOUND');

-- approve c1
select tests.assert_true(
  (select (public.review_correction(:'c1_id', true, 'Verified with gate register')).status) = 'approved',
  'super admin approves correction c1');
reset role;
select tests.assert_true(
  (select status = 'approved' and reviewed_by = 'a0000000-0000-0000-0000-000000000001'
      and reviewed_at is not null and review_note = 'Verified with gate register'
     from public.correction_requests where id = :'c1_id'),
  'approved correction records reviewer and note');
select tests.assert_true(
  (select corrected_fields = '{"destination":"Home Town","notes":"Corrected notes"}'::jsonb
     from public.exit_requests where id = 'e8000000-0000-0000-0000-000000000001'),
  'approval merges patch into corrected_fields overlay');
select tests.assert_true(
  exists (select 1 from public.administrative_audit_logs
           where action = 'correction.approve' and entity_id = 'e8000000-0000-0000-0000-000000000001'
             and actor_profile_id = 'a0000000-0000-0000-0000-000000000001'
             and actor_role = 'super_admin'
             and metadata ->> 'correctionId' = :'c1_id'),
  'approval writes audit log attributed to super admin');
select tests.assert_true(
  exists (select 1 from public.notifications
           where recipient_profile_id = 'c0000000-0000-0000-0000-000000000001'
             and type = 'correction' and title = 'Correction approved'
             and request_id = 'e8000000-0000-0000-0000-000000000001'
             and link = '/student/requests/e8000000-0000-0000-0000-000000000001'),
  'approval notifies student requester');

-- approve c2 (warden request; second overlay merge)
set local role authenticated;
select set_config('request.jwt.claim.sub', 'a0000000-0000-0000-0000-000000000001', false);
select tests.assert_true(
  (select (public.review_correction(:'c2_id', true)).status) = 'approved',
  'super admin approves correction c2');
reset role;
select tests.assert_true(
  (select corrected_fields = '{"destination":"Home Town","notes":"Corrected notes","reason_text":"Updated reason text","expected_return_at":"2030-06-15T05:00:00Z"}'::jsonb
     from public.exit_requests where id = 'e8000000-0000-0000-0000-000000000001'),
  'second approval accumulates overlay keys without touching originals');
select tests.assert_true(
  exists (select 1 from public.notifications
           where recipient_profile_id = 'a0000000-0000-0000-0000-000000000002'
             and type = 'correction' and title = 'Correction approved'
             and request_id = 'e8000000-0000-0000-0000-000000000001'
             and link = '/owner/corrections'),
  'approval notifies warden requester with owner link');

-- request c4 (overwrite an existing overlay key)
set local role authenticated;
select set_config('request.jwt.claim.sub', 'c0000000-0000-0000-0000-000000000001', false);
select id as c4_id from public.request_correction(
  'e8000000-0000-0000-0000-000000000001',
  'Destination needs a second correction',
  '{"destination":"Another Destination"}'::jsonb
) \gset
select set_config('request.jwt.claim.sub', 'a0000000-0000-0000-0000-000000000001', false);
select tests.assert_true(
  (select (public.review_correction(:'c4_id', true)).status) = 'approved',
  'super admin approves correction c4');
reset role;
select tests.assert_true(
  (select corrected_fields = '{"destination":"Another Destination","notes":"Corrected notes","reason_text":"Updated reason text","expected_return_at":"2030-06-15T05:00:00Z"}'::jsonb
     from public.exit_requests where id = 'e8000000-0000-0000-0000-000000000001'),
  'later correction overwrites only its keys in corrected_fields');

-- request c5 and reject it
set local role authenticated;
select set_config('request.jwt.claim.sub', 'a0000000-0000-0000-0000-000000000002', false);
select id as c5_id from public.request_correction(
  'e8000000-0000-0000-0000-000000000001',
  'Please update the notes as well',
  '{"notes":"Rejected notes value"}'::jsonb
) \gset
select set_config('request.jwt.claim.sub', 'a0000000-0000-0000-0000-000000000001', false);
select tests.assert_true(
  (select (public.review_correction(:'c5_id', false, 'Cannot change without gate log')).status) = 'rejected',
  'super admin rejects correction c5');
reset role;
select tests.assert_true(
  (select status = 'rejected' and reviewed_by = 'a0000000-0000-0000-0000-000000000001'
      and reviewed_at is not null and review_note = 'Cannot change without gate log'
     from public.correction_requests where id = :'c5_id'),
  'rejected correction records reviewer and note');
select tests.assert_true(
  (select corrected_fields = '{"destination":"Another Destination","notes":"Corrected notes","reason_text":"Updated reason text","expected_return_at":"2030-06-15T05:00:00Z"}'::jsonb
     from public.exit_requests where id = 'e8000000-0000-0000-0000-000000000001'),
  'rejected correction does not alter corrected_fields');
select tests.assert_true(
  exists (select 1 from public.administrative_audit_logs
           where action = 'correction.reject' and entity_id = 'e8000000-0000-0000-0000-000000000001'
             and actor_profile_id = 'a0000000-0000-0000-0000-000000000001'
             and metadata ->> 'correctionId' = :'c5_id'),
  'rejection writes audit log');
select tests.assert_true(
  exists (select 1 from public.notifications
           where recipient_profile_id = 'a0000000-0000-0000-0000-000000000002'
             and type = 'correction' and title = 'Correction rejected'
             and request_id = 'e8000000-0000-0000-0000-000000000001'
             and body like '%Cannot change without gate log%'),
  'rejection notifies requester');

-- already reviewed -> INVALID_TRANSITION; self-review -> FORBIDDEN
set local role authenticated;
select set_config('request.jwt.claim.sub', 'a0000000-0000-0000-0000-000000000001', false);
select tests.expect_error(
  format('select public.review_correction(%L, true)', :'c5_id'::uuid), 'INVALID_TRANSITION');
select tests.expect_error(
  format('select public.review_correction(%L, true)', :'c1_id'::uuid), 'INVALID_TRANSITION');
select tests.expect_error(
  format('select public.review_correction(%L, true)', :'c3_id'::uuid), 'FORBIDDEN');
reset role;

-- original request columns, lifecycle timestamps, state/version and events were never touched
select tests.assert_true(
  (select destination = 'Home' and reason_category = 'personal'
      and reason_text = 'Original reason text'
      and expected_return_at = '2030-01-01T10:00:00Z'::timestamptz
      and notes = 'Original notes'
      and state = 'RETURNED' and version = 5
      and submitted_at = '2029-12-30T10:00:00Z'::timestamptz
      and decided_at = '2029-12-30T11:00:00Z'::timestamptz
      and exited_at = '2029-12-31T08:00:00Z'::timestamptz
      and return_confirmed_at = '2030-01-02T07:30:00Z'::timestamptz
      and returned_at = '2030-01-02T08:00:00Z'::timestamptz
      and created_at = '2029-12-30T09:00:00Z'::timestamptz
      and corrected_fields = '{"destination":"Another Destination","notes":"Corrected notes","reason_text":"Updated reason text","expected_return_at":"2030-06-15T05:00:00Z"}'::jsonb
     from public.exit_requests where id = 'e8000000-0000-0000-0000-000000000001'),
  'corrections never mutate original request fields/state/version/lifecycle timestamps');
select tests.assert_true(
  (select count(*) from public.movement_events
    where request_id = 'e8000000-0000-0000-0000-000000000001') = 1
  and exists (select 1 from public.movement_events
               where id = 'e8100000-0000-0000-0000-000000000001'
                 and event_type = 'RETURN_VERIFIED' and occurred_at = '2030-01-02T08:00:00Z'::timestamptz
                 and note = 'Gate verified'
                 and metadata = '{"source":"warden-gate","lateReturn":false}'::jsonb
                 and actor_profile_id = 'a0000000-0000-0000-0000-000000000002'),
  'corrections never modify or add movement events');
select tests.assert_true(
  (select status = 'pending' and reviewed_by is null and reviewed_at is null
     from public.correction_requests where id = :'c3_id'),
  'self-review attempt leaves correction pending');

-- ───────────────────────────── notifications RPCs ─────────────────────────────
reset role;
select id as other_notif_id from public.notifications
 where recipient_profile_id = 'a0000000-0000-0000-0000-000000000002' and read_at is null
 order by created_at, id limit 1 \gset
select count(*) as sa_unread_before from public.notifications
 where recipient_profile_id = 'a0000000-0000-0000-0000-000000000001' and read_at is null \gset
select tests.assert_true(:sa_unread_before = 4,
  'super admin has four unread correction notifications before student mark-all-read');

set local role authenticated;
select set_config('request.jwt.claim.sub', 'c0000000-0000-0000-0000-000000000001', false);
select tests.assert_true(
  (select count(*) from public.notifications
    where recipient_profile_id = 'c0000000-0000-0000-0000-000000000001' and read_at is null) = 2,
  'student has two unread correction notifications');
select id as notif1_id from public.notifications
 where recipient_profile_id = 'c0000000-0000-0000-0000-000000000001' and read_at is null
 order by created_at, id limit 1 \gset
select tests.assert_true(
  (select read_at is not null from public.notification_mark_read(:'notif1_id')),
  'notification_mark_read marks own notification read');
select tests.expect_error(
  format('select public.notification_mark_read(%L)', :'other_notif_id'::uuid),
  'NOT_FOUND');
-- direct read_at update respects column grant + RLS
with u as (
  update public.notifications set read_at = now() where id = :'notif1_id' returning 1
) select tests.assert_true((select count(*) from u) = 1, 'recipient can update own read_at column');
with u as (
  update public.notifications set read_at = now() where id = :'other_notif_id' returning 1
) select tests.assert_true((select count(*) from u) = 0, 'recipient cannot update another user notification');
select tests.assert_true(public.notification_mark_all_read() = 1, 'mark all read marks remaining own notification');
select tests.assert_true(public.notification_mark_all_read() = 0, 'mark all read is idempotent');
select tests.assert_true(
  (select count(*) from public.notifications
    where recipient_profile_id = 'c0000000-0000-0000-0000-000000000001' and read_at is null) = 0,
  'all own notifications are read');
reset role;
select tests.assert_true(
  (select read_at is null from public.notifications where id = :'other_notif_id'),
  'student mark-all-read did not touch another user notification');
select tests.assert_true(
  (select count(*) from public.notifications
    where recipient_profile_id = 'a0000000-0000-0000-0000-000000000001' and read_at is null) = :sa_unread_before,
  'student mark-all-read did not touch super-admin notifications');

-- ───────────────────────────── preferences_update ─────────────────────────────
set local role authenticated;
select set_config('request.jwt.claim.sub', 'c0000000-0000-0000-0000-000000000001', false);
select tests.assert_true(
  (select language = 'te' and warden_mode = 'advanced' and large_text
      and high_contrast and voice_guidance
      and tutorials_seen @> array['basic', 'gate']
     from public.preferences_update(
       '{"language":"te","wardenMode":"advanced","largeText":true,"high_contrast":true,"voice_guidance":true,"tutorialsSeen":["basic","gate"]}'::jsonb)),
  'preferences_update accepts snake_case and camelCase keys');
select tests.expect_error(
  $$select public.preferences_update('{"language":"fr"}'::jsonb)$$, 'VALIDATION: language');
select tests.expect_error(
  $$select public.preferences_update('{"unknown_key":true}'::jsonb)$$, 'VALIDATION: patch');
select tests.expect_error(
  $$select public.preferences_update('{"largeText":"yes"}'::jsonb)$$, 'VALIDATION: large_text');
select tests.expect_error(
  $$select public.preferences_update('{"tutorialsSeen":[1]}'::jsonb)$$, 'VALIDATION: tutorials_seen');
select tests.expect_error(
  $$select public.preferences_update('{"tutorialsSeen":"not-array"}'::jsonb)$$, 'VALIDATION: tutorials_seen');
select tests.expect_error(
  $$select public.preferences_update('{"wardenMode":"turbo"}'::jsonb)$$, 'VALIDATION: warden_mode');
select tests.expect_error(
  $$select public.preferences_update(null::jsonb)$$, 'VALIDATION: patch');
reset role;
select tests.assert_true(
  (select language = 'te' and warden_mode = 'advanced' and large_text and tutorials_seen @> array['basic','gate']
     from public.user_preferences where profile_id = 'c0000000-0000-0000-0000-000000000001'),
  'preferences persisted for caller');
select tests.assert_true(
  (select language = 'en' and warden_mode = 'easy' and not large_text
     from public.user_preferences where profile_id = 'c0000000-0000-0000-0000-000000000002'),
  'preferences_update does not affect other profiles');

-- ───────────────────────────── emergency_report ─────────────────────────────
set local role authenticated;
select set_config('request.jwt.claim.sub', 'c0000000-0000-0000-0000-000000000001', false);
select tests.assert_true(public.emergency_report('Need immediate medical assistance'),
  'student emergency_report returns true');
select tests.expect_error(
  format('select public.emergency_report(%L)', repeat('x', 501)),
  'VALIDATION: note');
reset role;
select tests.assert_true(
  exists (select 1 from public.notifications
           where recipient_profile_id = 'a0000000-0000-0000-0000-000000000002'
             and type = 'emergency' and title = 'Emergency help requested: Student One'
             and body = 'Need immediate medical assistance')
  and exists (select 1 from public.notifications
           where recipient_profile_id = 'a0000000-0000-0000-0000-000000000001'
             and type = 'emergency' and title = 'Emergency report: Student One'
             and body like 'Hostel A%'),
  'emergency_report notifies warden and super admin');
select tests.assert_true(
  exists (select 1 from public.administrative_audit_logs
           where action = 'emergency.report' and entity_type = 'student'
             and entity_id = 'd0000000-0000-0000-0000-000000000001'
             and actor_profile_id = 'c0000000-0000-0000-0000-000000000001'
             and metadata ->> 'note' = 'Need immediate medical assistance'),
  'emergency_report writes audit log');

set local role authenticated;
select set_config('request.jwt.claim.sub', 'a0000000-0000-0000-0000-000000000002', false);
select tests.expect_error(
  $$select public.emergency_report('Warden cannot call this')$$, 'FORBIDDEN');
reset role;

-- ───────────────────────────── super-admin RPCs happy path ─────────────────────────────
set local role authenticated;
select set_config('request.jwt.claim.sub', 'a0000000-0000-0000-0000-000000000001', false);

-- hostel create/update/archive/restore
select id as hc_id from public.admin_create_hostel(
  '20000000-0000-0000-0000-000000000001', 'Hostel C', 'hstc', 'staff', 40, 'North block'
) \gset
select tests.assert_true(
  (select code = 'HSTC' and hostel_type = 'staff' and capacity = 40 and status = 'active' and address = 'North block'
     from public.hostels where id = :'hc_id'),
  'admin_create_hostel creates normalized hostel');
select tests.expect_error(
  $$select public.admin_create_hostel('20000000-0000-0000-0000-000000000001', 'Hostel D', 'HSTC', 'boys', 10)$$,
  'VALIDATION: code');
select tests.expect_error(
  $$select public.admin_create_hostel('20000000-0000-0000-0000-000000000001', 'Hostel D', 'HSTD', 'unknown', 10)$$,
  'VALIDATION: hostel_type');
select tests.expect_error(
  $$select public.admin_create_hostel('20000000-0000-0000-0000-000000000001', 'Hostel D', 'HSTD', 'boys', 0)$$,
  'VALIDATION: capacity');

select tests.assert_true(
  (select name = 'Hostel C Updated' and capacity = 50 from public.admin_update_hostel(:'hc_id', 'Hostel C Updated', null, null, 50)),
  'admin_update_hostel updates fields');
select tests.assert_true(
  (select (public.admin_archive_hostel(:'hc_id', true)).status) = 'archived',
  'admin_archive_hostel archives');
select tests.assert_true(
  (select (public.admin_archive_hostel(:'hc_id', false)).status) = 'active',
  'admin_archive_hostel restores');

-- warden create/update/deactivate/reactivate/assign
select id as wc_id from public.admin_create_warden(
  'New Warden', 'New.Warden@Test.edu', 'EMP-NEW', array[:'hc_id']::uuid[]
) \gset
select profile_id as wp_id from public.wardens where id = :'wc_id' \gset
select tests.assert_true(
  (select w.employee_id = 'EMP-NEW' and w.status = 'active' and w.training_completed = false
      and p.role = 'warden' and p.full_name = 'New Warden' and p.email = 'new.warden@test.edu'
      and exists (select 1 from public.hostel_wardens hw where hw.warden_id = w.id and hw.hostel_id = :'hc_id')
     from public.wardens w join public.profiles p on p.id = w.profile_id
    where w.id = :'wc_id'),
  'admin_create_warden creates profile, warden, preferences and hostel assignment');
select tests.expect_error(
  $$select public.admin_create_warden('Duplicate Warden', 'new.warden@test.edu')$$,
  'VALIDATION: email');

select tests.assert_true(
  (select (public.admin_update_warden(:'wc_id', p_status => 'inactive')).status) = 'inactive',
  'admin_update_warden can deactivate');
select tests.assert_true(
  (select p.status = 'inactive' and w.status = 'inactive'
     from public.wardens w join public.profiles p on p.id = w.profile_id where w.id = :'wc_id'),
  'deactivating warden updates both profile and warden status');
select id as wc_id from public.admin_update_warden(
  :'wc_id', p_full_name => 'Updated Warden', p_phone => '9998887777',
  p_training_completed => true, p_status => 'active'
) \gset
select tests.assert_true(
  (select w.training_completed and w.status = 'active'
      and p.full_name = 'Updated Warden' and p.phone = '9998887777' and p.status = 'active'
     from public.wardens w join public.profiles p on p.id = w.profile_id where w.id = :'wc_id'),
  'admin_update_warden updates profile and warden fields');
select id as wc_id from public.admin_set_warden_hostels(
  :'wc_id', array[:'hc_id', '40000000-0000-0000-0000-000000000001']::uuid[]
) \gset
select tests.assert_true(
  (select count(*) from public.hostel_wardens where warden_id = :'wc_id') = 2
  and exists (select 1 from public.hostel_wardens where warden_id = :'wc_id' and hostel_id = :'hc_id')
  and exists (select 1 from public.hostel_wardens where warden_id = :'wc_id' and hostel_id = '40000000-0000-0000-0000-000000000001')
  and not exists (select 1 from public.hostel_wardens where warden_id = :'wc_id' and hostel_id = '40000000-0000-0000-0000-000000000002'),
  'admin_set_warden_hostels replaces assignments');

-- student create/update/assign room
select id as sc_id from public.admin_create_student(
  'New Student', 'rollnew', '30000000-0000-0000-0000-000000000001', 2,
  '40000000-0000-0000-0000-000000000001', '43000000-0000-0000-0000-000000000001',
  'New.Student@Test.edu', '8887776666'
) \gset
select profile_id as sp_id from public.students where id = :'sc_id' \gset
select tests.assert_true(
  (select s.roll_no = 'ROLLNEW' and s.academic_year = 2 and s.status = 'active'
      and s.hostel_id = '40000000-0000-0000-0000-000000000001'
      and s.room_id = '43000000-0000-0000-0000-000000000001'
      and p.role = 'student' and p.full_name = 'New Student' and p.email = 'new.student@test.edu'
     from public.students s join public.profiles p on p.id = s.profile_id
    where s.id = :'sc_id'),
  'admin_create_student creates profile, preferences and student row');
select tests.expect_error(
  $$select public.admin_create_student('Other Student', 'ROLLNEW', '30000000-0000-0000-0000-000000000001', 2, '40000000-0000-0000-0000-000000000001')$$,
  'VALIDATION: roll_no');
select tests.expect_error(
  $$select public.admin_create_student('Other Student', 'ROLLNEW2', '30000000-0000-0000-0000-000000000001', 2, '40000000-0000-0000-0000-000000000002', '43000000-0000-0000-0000-000000000001')$$,
  'VALIDATION: room_id');
select id as sc_id from public.admin_update_student(
  :'sc_id', p_full_name => 'New Student Updated', p_year => 3, p_phone => '7776665555'
) \gset
select tests.assert_true(
  (select s.academic_year = 3 and p.full_name = 'New Student Updated' and p.phone = '7776665555'
     from public.students s join public.profiles p on p.id = s.profile_id where s.id = :'sc_id'),
  'admin_update_student updates profile and student fields');
select tests.assert_true(
  (select room_id is null from public.admin_assign_room(:'sc_id', null)),
  'admin_assign_room can unassign room');
select tests.assert_true(
  (select room_id = '43000000-0000-0000-0000-000000000001' from public.admin_assign_room(:'sc_id', '43000000-0000-0000-0000-000000000001')),
  'admin_assign_room assigns room');

-- settings
select tests.assert_true(
  (select grace_minutes = 20 and max_active_requests = 2 and retention_days = 365
      and approval_sla_minutes = 30 and emergency_requires_approval = true
      and notification_rules ->> 'dailyDigest' = 'true'
      and notification_rules ->> 'overdueAlerts' = 'true'
      and updated_by = 'a0000000-0000-0000-0000-000000000001'
     from public.admin_update_settings(20, 2, true, 365, 30, '{"dailyDigest":true}'::jsonb)),
  'admin_update_settings updates settings and merges notification_rules');
select tests.expect_error(
  $$select public.admin_update_settings(p_grace_minutes => 999)$$, 'VALIDATION: grace_minutes');
select tests.expect_error(
  $$select public.admin_update_settings(p_max_active_requests => 5)$$, 'VALIDATION: max_active_requests');

-- institution
select tests.assert_true(
  (select name = 'Renamed Institute' and short_name = 'RI' and academic_year = '2026-27'
     from public.admin_update_institution(p_name => 'Renamed Institute', p_short_name => 'RI', p_academic_year => '2026-27')),
  'admin_update_institution updates institution');
select tests.expect_error(
  $$select public.admin_update_institution(p_timezone => 'Mars/Phobos')$$, 'VALIDATION: timezone');

-- holidays
select id as hol_id from public.admin_add_holiday('Founders Day', '2027-02-01'::date) \gset
select tests.assert_true(
  (select name = 'Founders Day' and holiday_date = '2027-02-01'::date
     from public.institution_holidays where id = :'hol_id'),
  'admin_add_holiday adds holiday');
select tests.expect_error(
  $$select public.admin_add_holiday('Founders Day', '2027-02-01'::date)$$, 'VALIDATION: name');
select tests.assert_true(public.admin_remove_holiday(:'hol_id'), 'admin_remove_holiday removes holiday');
select tests.expect_error(
  format('select public.admin_remove_holiday(%L)', :'hol_id'::uuid), 'NOT_FOUND');

-- announcements
select id as ann_id from public.admin_announce(
  'Campus notice', 'This is an important announcement',
  '40000000-0000-0000-0000-000000000001', true
) \gset
select tests.assert_true(
  (select title = 'Campus notice' and body = 'This is an important announcement'
      and pinned = true and hostel_id = '40000000-0000-0000-0000-000000000001'
      and created_by = 'a0000000-0000-0000-0000-000000000001'
     from public.hostel_announcements where id = :'ann_id'),
  'admin_announce creates pinned hostel announcement');
reset role;

select tests.assert_true(
  exists (select 1 from public.user_preferences where profile_id = :'wp_id')
  and exists (select 1 from public.user_preferences where profile_id = :'sp_id'),
  'admin_create_warden and admin_create_student create default preference rows');

select tests.assert_true(
  (select count(*) from public.notifications
    where type = 'announcement' and title = 'Campus notice'
      and recipient_profile_id in ('c0000000-0000-0000-0000-000000000001',
                                   'c0000000-0000-0000-0000-000000000002',
                                   :'sp_id'::uuid)) = 3
  and exists (select 1 from public.notifications
               where type = 'announcement' and title = 'Campus notice'
                 and recipient_profile_id = :'sp_id'::uuid
                 and hostel_id = '40000000-0000-0000-0000-000000000001')
  and not exists (select 1 from public.notifications
               where type = 'announcement' and title = 'Campus notice'
                 and recipient_profile_id = 'c0000000-0000-0000-0000-000000000003'),
  'admin_announce notifies active students of the target hostel only');

select tests.assert_true(
  (select count(distinct action) from public.administrative_audit_logs
    where actor_profile_id = 'a0000000-0000-0000-0000-000000000001'
      and actor_role = 'super_admin'
      and action = any(array[
        'hostel.create','hostel.update','hostel.archive','hostel.restore',
        'warden.create','warden.update','warden.assign',
        'student.create','student.update','student.assign_room',
        'settings.update','institution.update',
        'holiday.create','holiday.remove','announcement.create'
      ])) = 15,
  'all super-admin RPCs write super_admin audit logs');

rollback;
\echo 'PASS 06_corrections.sql (DB-15 + misc/admin RPCs)'

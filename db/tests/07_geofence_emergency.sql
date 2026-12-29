-- 07_geofence_emergency.sql — DB-19..DB-24: geofence configuration + return
-- verification, academic sub-categories, emergency lifecycle + escalation,
-- warden responsibilities, configurable settings/reminders, grants & RLS.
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
insert into public.hostels
  (id, campus_id, name, code, hostel_type, capacity, address,
   latitude, longitude, geofence_radius_m, accuracy_threshold_m, freshness_threshold_s, manual_verification_policy)
values
  ('40000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000001',
   'Hostel G', 'HSTG', 'boys', 100, 'ACE Main Gate Road', 16.306700, 80.436500, 250, 150, 300, 'allow_with_reason'),
  ('40000000-0000-0000-0000-000000000002', '20000000-0000-0000-0000-000000000001',
   'Hostel L', 'HSTL', 'girls', 80, 'Legacy Block', null, null, 250, 150, 300, 'allow_with_reason'),
  ('40000000-0000-0000-0000-000000000003', '20000000-0000-0000-0000-000000000001',
   'Hostel P', 'HSTP', 'pg', 60, 'Strict Block', 16.306700, 80.436500, 250, 150, 300, 'gps_only');
insert into public.hostel_buildings (id, hostel_id, name) values
  ('41000000-0000-0000-0000-000000000001', '40000000-0000-0000-0000-000000000001', 'Block G');
insert into public.hostel_floors (id, building_id, name, level) values
  ('42000000-0000-0000-0000-000000000001', '41000000-0000-0000-0000-000000000001', 'Ground', 0);
insert into public.hostel_rooms (id, hostel_id, floor_id, room_number, capacity) values
  ('43000000-0000-0000-0000-000000000001', '40000000-0000-0000-0000-000000000001',
   '42000000-0000-0000-0000-000000000001', 'G-101', 3);

insert into public.profiles (id, role, full_name, email, status) values
  ('a0000000-0000-0000-0000-000000000001', 'super_admin', 'Owner One', 'owner@test.edu', 'active'),
  ('a0000000-0000-0000-0000-000000000002', 'warden', 'Warden G', 'warden.g@test.edu', 'active'),
  ('a0000000-0000-0000-0000-000000000003', 'warden', 'Warden P', 'warden.p@test.edu', 'active'),
  ('a0000000-0000-0000-0000-000000000004', 'warden', 'Warden L', 'warden.l@test.edu', 'active'),
  ('c0000000-0000-0000-0000-000000000001', 'student', 'Student One', 's1@test.edu', 'active'),
  ('c0000000-0000-0000-0000-000000000002', 'student', 'Student Two', 's2@test.edu', 'active'),
  ('c0000000-0000-0000-0000-000000000003', 'student', 'Student Three', 's3@test.edu', 'active'),
  ('c0000000-0000-0000-0000-000000000004', 'student', 'Student Four', 's4@test.edu', 'active'),
  ('c0000000-0000-0000-0000-000000000005', 'student', 'Student Five', 's5@test.edu', 'active');

insert into public.wardens (id, profile_id, employee_id, status) values
  ('b0000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000002', 'EMP-WG', 'active'),
  ('b0000000-0000-0000-0000-000000000002', 'a0000000-0000-0000-0000-000000000003', 'EMP-WP', 'active'),
  ('b0000000-0000-0000-0000-000000000003', 'a0000000-0000-0000-0000-000000000004', 'EMP-WL', 'active');
insert into public.hostel_wardens (warden_id, hostel_id) values
  ('b0000000-0000-0000-0000-000000000001', '40000000-0000-0000-0000-000000000001'),
  ('b0000000-0000-0000-0000-000000000002', '40000000-0000-0000-0000-000000000003'),
  ('b0000000-0000-0000-0000-000000000003', '40000000-0000-0000-0000-000000000002');

insert into public.students (id, profile_id, roll_no, department_id, academic_year, hostel_id, room_id) values
  ('d0000000-0000-0000-0000-000000000001', 'c0000000-0000-0000-0000-000000000001', 'ROLL01',
   '30000000-0000-0000-0000-000000000001', 2, '40000000-0000-0000-0000-000000000001',
   '43000000-0000-0000-0000-000000000001'),
  ('d0000000-0000-0000-0000-000000000002', 'c0000000-0000-0000-0000-000000000002', 'ROLL02',
   '30000000-0000-0000-0000-000000000001', 2, '40000000-0000-0000-0000-000000000001', null),
  ('d0000000-0000-0000-0000-000000000003', 'c0000000-0000-0000-0000-000000000003', 'ROLL03',
   '30000000-0000-0000-0000-000000000001', 2, '40000000-0000-0000-0000-000000000003', null),
  ('d0000000-0000-0000-0000-000000000004', 'c0000000-0000-0000-0000-000000000004', 'ROLL04',
   '30000000-0000-0000-0000-000000000001', 2, '40000000-0000-0000-0000-000000000002', null),
  ('d0000000-0000-0000-0000-000000000005', 'c0000000-0000-0000-0000-000000000005', 'ROLL05',
   '30000000-0000-0000-0000-000000000001', 2, '40000000-0000-0000-0000-000000000002', null);

-- ───────────────────────────── DB-19: geofence configuration validation ─────────────────────────────
set local role authenticated;
select set_config('request.jwt.claim.sub', 'a0000000-0000-0000-0000-000000000002', false);
select tests.expect_error(
  $$select public.admin_update_hostel(p_hostel_id => '40000000-0000-0000-0000-000000000001', p_geofence_radius_m => 100)$$,
  'FORBIDDEN');
reset role;

set local role authenticated;
select set_config('request.jwt.claim.sub', 'a0000000-0000-0000-0000-000000000001', false);
select tests.expect_error(
  $$select public.admin_update_hostel(p_hostel_id => '40000000-0000-0000-0000-000000000001', p_latitude => 16.31)$$,
  'VALIDATION: geofence');
select tests.expect_error(
  $$select public.admin_update_hostel(p_hostel_id => '40000000-0000-0000-0000-000000000001', p_latitude => 91, p_longitude => 80)$$,
  'VALIDATION: geofence');
select tests.expect_error(
  $$select public.admin_update_hostel(p_hostel_id => '40000000-0000-0000-0000-000000000001', p_latitude => 16.3, p_longitude => 181)$$,
  'VALIDATION: geofence');
select tests.expect_error(
  $$select public.admin_update_hostel(p_hostel_id => '40000000-0000-0000-0000-000000000001', p_clear_geofence => true, p_latitude => 16.3, p_longitude => 80.4)$$,
  'VALIDATION: geofence');
select tests.expect_error(
  $$select public.admin_update_hostel(p_hostel_id => '40000000-0000-0000-0000-000000000001', p_geofence_radius_m => 10)$$,
  'VALIDATION: geofence_radius_m');
select tests.expect_error(
  $$select public.admin_update_hostel(p_hostel_id => '40000000-0000-0000-0000-000000000001', p_geofence_radius_m => 5001)$$,
  'VALIDATION: geofence_radius_m');
select tests.expect_error(
  $$select public.admin_update_hostel(p_hostel_id => '40000000-0000-0000-0000-000000000001', p_accuracy_threshold_m => 5)$$,
  'VALIDATION: accuracy_threshold_m');
select tests.expect_error(
  $$select public.admin_update_hostel(p_hostel_id => '40000000-0000-0000-0000-000000000001', p_accuracy_threshold_m => 1001)$$,
  'VALIDATION: accuracy_threshold_m');
select tests.expect_error(
  $$select public.admin_update_hostel(p_hostel_id => '40000000-0000-0000-0000-000000000001', p_freshness_threshold_s => 10)$$,
  'VALIDATION: freshness_threshold_s');
select tests.expect_error(
  $$select public.admin_update_hostel(p_hostel_id => '40000000-0000-0000-0000-000000000001', p_freshness_threshold_s => 3601)$$,
  'VALIDATION: freshness_threshold_s');
select tests.expect_error(
  $$select public.admin_update_hostel(p_hostel_id => '40000000-0000-0000-0000-000000000001', p_manual_verification_policy => 'bogus')$$,
  'VALIDATION: manual_verification_policy');

select tests.assert_true(
  (select latitude = 16.307 and longitude = 80.437 and geofence_radius_m = 200
      and accuracy_threshold_m = 100 and freshness_threshold_s = 180
      and manual_verification_policy = 'allow_with_reason'
     from public.admin_update_hostel(
       p_hostel_id => '40000000-0000-0000-0000-000000000001',
       p_latitude => 16.307, p_longitude => 80.437, p_geofence_radius_m => 200,
       p_accuracy_threshold_m => 100, p_freshness_threshold_s => 180,
       p_manual_verification_policy => 'allow_with_reason')),
  'owner can configure validated geofence settings');

-- configure then clear geofence on legacy hostel keeps legacy state
select tests.assert_true(
  (select latitude = 16.31 and longitude = 80.44
     from public.admin_update_hostel(
       p_hostel_id => '40000000-0000-0000-0000-000000000002',
       p_latitude => 16.31, p_longitude => 80.44)),
  'owner can set geofence on a legacy hostel');
select tests.assert_true(
  (select latitude is null and longitude is null
     from public.admin_update_hostel(
       p_hostel_id => '40000000-0000-0000-0000-000000000002',
       p_clear_geofence => true)),
  'owner can clear geofence back to legacy mode');
reset role;

select tests.assert_true(
  exists (select 1 from public.administrative_audit_logs
           where action = 'hostel.update' and entity_type = 'hostel'
             and entity_id = '40000000-0000-0000-0000-000000000001'
             and actor_profile_id = 'a0000000-0000-0000-0000-000000000001'
             and metadata -> 'fields' ? 'geofence'
             and metadata ->> 'geofenceConfigured' = 'true'),
  'geofence configuration is audited');

-- ───────────────────────────── settings: escalation + reminder validation ─────────────────────────────
set local role authenticated;
select set_config('request.jwt.claim.sub', 'a0000000-0000-0000-0000-000000000001', false);
select tests.expect_error(
  $$select public.admin_update_settings(p_emergency_escalation_minutes => 0)$$,
  'VALIDATION: emergency_escalation_minutes');
select tests.expect_error(
  $$select public.admin_update_settings(p_emergency_escalation_minutes => 241)$$,
  'VALIDATION: emergency_escalation_minutes');
select tests.expect_error(
  $$select public.admin_update_settings(p_return_reminder_lead_minutes => 4)$$,
  'VALIDATION: return_reminder_lead_minutes');
select tests.expect_error(
  $$select public.admin_update_settings(p_return_reminder_lead_minutes => 241)$$,
  'VALIDATION: return_reminder_lead_minutes');
select tests.assert_true(
  (select emergency_escalation_minutes = 10 and return_reminder_lead_minutes = 30
     from public.admin_update_settings(
       p_emergency_escalation_minutes => 10, p_return_reminder_lead_minutes => 30)),
  'owner can configure escalation and reminder minutes');

-- ───────────────────────────── warden floor/block responsibilities ─────────────────────────────
select tests.expect_error(
  $$select public.admin_set_warden_responsibilities(
       'b0000000-0000-0000-0000-000000000001', '{"hostelId":"40000000-0000-0000-0000-000000000001"}'::jsonb)$$,
  'VALIDATION: responsibilities');
select tests.expect_error(
  $$select public.admin_set_warden_responsibilities(
       'b0000000-0000-0000-0000-000000000001',
       '[{"hostelId":"40000000-0000-0000-0000-000000000002","floors":["1"]}]'::jsonb)$$,
  'VALIDATION: responsibilities');
select tests.expect_error(
  $$select public.admin_set_warden_responsibilities(
       'b0000000-0000-0000-0000-000000000001',
       '[{"hostelId":"00000000-0000-0000-0000-000000000000","floors":[]}]'::jsonb)$$,
  'VALIDATION: responsibilities');
select tests.expect_error(
  $$select public.admin_set_warden_responsibilities(
       'b0000000-0000-0000-0000-000000000001',
       '[{"hostelId":"40000000-0000-0000-0000-000000000001","floors":["1"]},
         {"hostelId":"40000000-0000-0000-0000-000000000001","floors":["2"]}]'::jsonb)$$,
  'VALIDATION: responsibilities');
select tests.expect_error(
  $$select public.admin_set_warden_responsibilities(
       'b0000000-0000-0000-0000-000000000001',
       '[{"hostelId":"40000000-0000-0000-0000-000000000001","floors":["1"," 1 "]}]'::jsonb)$$,
  'VALIDATION: responsibilities');

select tests.assert_true(
  (select responsibilities = '[{"hostelId":"40000000-0000-0000-0000-000000000001","floors":["1","2"]}]'::jsonb
     from public.admin_set_warden_responsibilities(
       'b0000000-0000-0000-0000-000000000001',
       '[{"hostelId":"40000000-0000-0000-0000-000000000001","floors":[" 1 ","2"]}]'::jsonb)),
  'warden responsibilities are validated and normalized');

select tests.assert_true(
  (select responsibilities = '[{"floors":["Block A","3rd Floor"],"hostelId":"40000000-0000-0000-0000-000000000001"}]'::jsonb
     from public.admin_update_warden(
       p_warden_id => 'b0000000-0000-0000-0000-000000000001',
       p_responsibilities => '[{"hostelId":"40000000-0000-0000-0000-000000000001","floors":["Block A","3rd Floor"]}]'::jsonb)),
  'admin_update_warden saves responsibilities');
select tests.assert_true(
  (select responsibilities = '[{"hostelId":"40000000-0000-0000-0000-000000000001","floors":[]}]'::jsonb
     from public.admin_update_warden(
       p_warden_id => 'b0000000-0000-0000-0000-000000000001',
       p_responsibilities => '[{"hostelId":"40000000-0000-0000-0000-000000000001","floors":[]}]'::jsonb)),
  'admin_update_warden can clear floors for a hostel');
-- assigning an extra hostel then removing it drops orphan responsibilities
select id from public.admin_update_warden(
  p_warden_id => 'b0000000-0000-0000-0000-000000000001',
  p_hostel_ids => array['40000000-0000-0000-0000-000000000001','40000000-0000-0000-0000-000000000002']::uuid[]
) \gset wg_
select tests.assert_true(
  (select responsibilities = '[{"hostelId":"40000000-0000-0000-0000-000000000001","floors":["1"]},
                               {"hostelId":"40000000-0000-0000-0000-000000000002","floors":["Ground"]}]'::jsonb
     from public.admin_update_warden(
       p_warden_id => 'b0000000-0000-0000-0000-000000000001',
       p_hostel_ids => array['40000000-0000-0000-0000-000000000001','40000000-0000-0000-0000-000000000002']::uuid[],
       p_responsibilities => '[{"hostelId":"40000000-0000-0000-0000-000000000001","floors":["1"]},
                               {"hostelId":"40000000-0000-0000-0000-000000000002","floors":["Ground"]}]'::jsonb)),
  'responsibilities can cover multiple assigned hostels');
select tests.assert_true(
  (select responsibilities = '[{"hostelId":"40000000-0000-0000-0000-000000000001","floors":["1"]}]'::jsonb
     from public.admin_update_warden(
       p_warden_id => 'b0000000-0000-0000-0000-000000000001',
       p_hostel_ids => array['40000000-0000-0000-0000-000000000001']::uuid[])),
  'dropping a hostel assignment prunes its responsibilities');
select tests.assert_true(
  exists (select 1 from public.administrative_audit_logs
           where action = 'warden.update' and entity_type = 'warden'
             and entity_id = 'b0000000-0000-0000-0000-000000000001'
             and metadata -> 'fields' ? 'responsibilities'),
  'responsibility changes are audited');
reset role;

-- warden cannot change responsibilities
set local role authenticated;
select set_config('request.jwt.claim.sub', 'a0000000-0000-0000-0000-000000000002', false);
select tests.expect_error(
  $$select public.admin_set_warden_responsibilities(
       'b0000000-0000-0000-0000-000000000001', '[]'::jsonb)$$,
  'FORBIDDEN');
reset role;

-- ───────────────────────────── DB-20: submit v2 + academic sub-category ─────────────────────────────
set local role authenticated;
select set_config('request.jwt.claim.sub', 'c0000000-0000-0000-0000-000000000001', false);
select tests.expect_error(
  $$select public.submit_exit_request_v2(
       'Project lab', 'college', 'Final year project review', now() + interval '1 day',
       null, false, null, false, 'bogus')$$,
  'VALIDATION: academic_subcategory');
select id as reqg1_id from public.submit_exit_request_v2(
  'Project lab', 'college', 'Final year project review', now() + interval '1 day',
  'Back by 8pm', false, null, false, 'project'
) \gset
reset role;

select tests.assert_true(
  (select state = 'PENDING' and version = 1 and reason_category = 'college'
      and academic_subcategory = 'project' and hostel_id = '40000000-0000-0000-0000-000000000001'
     from public.exit_requests where id = :'reqg1_id'),
  'submit_exit_request_v2 stores college category and academic sub-category');
select tests.assert_true(
  exists (select 1 from public.administrative_audit_logs
           where action = 'request.submit' and entity_id = :'reqg1_id'
             and metadata ->> 'category' = 'college'
             and metadata ->> 'academicSubcategory' = 'project'),
  'submit_exit_request_v2 audits category and academic sub-category');

-- legacy 8-arg submit accepts the new enum labels ("exam")
set local role authenticated;
select set_config('request.jwt.claim.sub', 'c0000000-0000-0000-0000-000000000002', false);
select id as reqg2_id from public.submit_exit_request(
  'Exam centre', 'exam', 'University practical exam', now() + interval '1 day'
) \gset
reset role;
select tests.assert_true(
  (select state = 'PENDING' and reason_category = 'exam' and academic_subcategory is null
     from public.exit_requests where id = :'reqg2_id'),
  'legacy submit_exit_request accepts new reason_category labels');

-- ───────────────────────────── DB-21: geofence return verification ─────────────────────────────
-- approve + verify exit reqg1 (warden G)
set local role authenticated;
select set_config('request.jwt.claim.sub', 'a0000000-0000-0000-0000-000000000002', false);
select id as reqg1_id from public.decide_exit_request(:'reqg1_id', 1, 'approve', 'Approved') \gset
select id as reqg1_id from public.verify_exit(:'reqg1_id', 2) \gset
reset role;
select tests.assert_true(
  (select state = 'EXIT_VERIFIED' and version = 3 from public.exit_requests where id = :'reqg1_id')
  and (select state = 'EXIT_VERIFIED' and version = 3 from public.exit_requests where id = :'reqg2_id') = false,
  'reqg1 is EXIT_VERIFIED v3');

-- student G1 confirm_return validation branches
set local role authenticated;
select set_config('request.jwt.claim.sub', 'c0000000-0000-0000-0000-000000000001', false);
select tests.expect_error(
  format('select public.confirm_return(%L, 3)', :'reqg1_id'::uuid),
  'GEOFENCE_REQUIRED');
select tests.expect_error(
  format('select public.confirm_return(%L, 3, %L::jsonb)', :'reqg1_id'::uuid, '{}'),
  'INVALID_LOCATION');
select tests.expect_error(
  format('select public.confirm_return(%L, 3, %L::jsonb)', :'reqg1_id'::uuid,
    json_build_object('latitude', 91, 'longitude', 80.4365, 'accuracyM', 20,
                      'capturedAt', to_char(now() at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"'))::text),
  'INVALID_LOCATION');
select tests.expect_error(
  format('select public.confirm_return(%L, 3, %L::jsonb)', :'reqg1_id'::uuid,
    json_build_object('latitude', 16.3067, 'longitude', 80.4365, 'accuracyM', 20,
                      'capturedAt', to_char((now() - interval '10 minutes') at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"'))::text),
  'STALE_LOCATION');
select tests.expect_error(
  format('select public.confirm_return(%L, 3, %L::jsonb)', :'reqg1_id'::uuid,
    json_build_object('latitude', 16.3067, 'longitude', 80.4365, 'accuracyM', 20,
                      'capturedAt', to_char((now() + interval '10 minutes') at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"'))::text),
  'INVALID_LOCATION');
select tests.expect_error(
  format('select public.confirm_return(%L, 3, %L::jsonb)', :'reqg1_id'::uuid,
    json_build_object('latitude', 16.3067, 'longitude', 80.4365, 'accuracyM', 500,
                      'capturedAt', to_char(now() at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"'))::text),
  'LOW_ACCURACY');
select tests.expect_error(
  format('select public.confirm_return(%L, 3, %L::jsonb)', :'reqg1_id'::uuid,
    json_build_object('latitude', 16.32, 'longitude', 80.4365, 'accuracyM', 20,
                      'capturedAt', to_char(now() at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"'))::text),
  'OUTSIDE_GEOFENCE');
-- non-owner student cannot confirm
select tests.expect_error(
  format('select public.confirm_return(%L, 3)', :'reqg1_id'::uuid),
  'GEOFENCE_REQUIRED');

-- eligible fix (~60 m from configured hostel gate at 16.307, 80.437)
select id as reqg1_id from public.confirm_return(
  :'reqg1_id', 3,
  json_build_object('latitude', 16.3075, 'longitude', 80.4372, 'accuracyM', 25,
                    'capturedAt', to_char(now() at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"'))::jsonb
) \gset
reset role;

select tests.assert_true(
  (select state = 'RETURN_PENDING' and version = 4 and return_confirmed_at is not null
      and return_evidence ->> 'method' = 'geofence'
      and return_evidence -> 'location' ->> 'eligible' = 'true'
      and return_evidence -> 'location' ->> 'reason' = 'eligible'
      and (return_evidence -> 'location' ->> 'distanceM')::integer between 1 and 200
      and return_evidence -> 'location' ->> 'radiusM' = '200'
      and return_evidence -> 'location' ->> 'accuracyM' = '25'
     from public.exit_requests where id = :'reqg1_id'),
  'eligible location stores return evidence and moves to RETURN_PENDING');
select tests.assert_true(
  exists (select 1 from public.movement_events
           where request_id = :'reqg1_id' and event_type = 'RETURN_CONFIRMED'
             and actor_role = 'student'
             and metadata -> 'geofence' ->> 'configured' = 'true'
             and metadata -> 'geofence' ->> 'eligible' = 'true'
             and metadata -> 'geofence' ->> 'radiusM' = '200'),
  'confirm_return movement event records geofence evidence');
select tests.assert_true(
  exists (select 1 from public.administrative_audit_logs
           where action = 'request.confirm_return' and entity_id = :'reqg1_id'
             and metadata -> 'geofence' ->> 'eligible' = 'true'),
  'confirm_return audit records geofence result');
select tests.assert_true(
  exists (select 1 from public.notifications
           where recipient_profile_id = 'a0000000-0000-0000-0000-000000000002'
             and type = 'return_confirmed' and request_id = :'reqg1_id'
             and body like 'Location check passed%'),
  'warden notification mentions passed location check');

-- warden verify_return policy / authz
set local role authenticated;
select set_config('request.jwt.claim.sub', 'a0000000-0000-0000-0000-000000000003', false);
select tests.expect_error(
  format('select public.verify_return(%L, 4)', :'reqg1_id'::uuid), 'FORBIDDEN');
select set_config('request.jwt.claim.sub', 'a0000000-0000-0000-0000-000000000001', false);
select tests.expect_error(
  format('select public.verify_return(%L, 4)', :'reqg1_id'::uuid), 'FORBIDDEN');
select set_config('request.jwt.claim.sub', 'a0000000-0000-0000-0000-000000000002', false);
select tests.expect_error(
  format('select public.verify_return(%L, 3)', :'reqg1_id'::uuid), 'VERSION_CONFLICT');
select tests.expect_error(
  format('select public.verify_return(%L, 4, %L)', :'reqg1_id'::uuid, 'bogus'), 'VALIDATION: method');
select tests.expect_error(
  format('select public.verify_return(%L, 2)', :'reqg1_id'::uuid), 'VERSION_CONFLICT');
select id as reqg1_id from public.verify_return(:'reqg1_id', 4, 'geofence') \gset
reset role;

select tests.assert_true(
  (select state = 'RETURNED' and version = 5 and return_verified_method = 'geofence'
      and return_evidence ->> 'method' = 'geofence'
      and return_evidence -> 'location' ->> 'eligible' = 'true'
      and return_evidence ->> 'verifiedBy' = 'a0000000-0000-0000-0000-000000000002'
      and return_evidence ->> 'verifiedAt' is not null
     from public.exit_requests where id = :'reqg1_id'),
  'warden geofence verify closes request and preserves location evidence');
select tests.assert_true(
  exists (select 1 from public.movement_events
           where request_id = :'reqg1_id' and event_type = 'RETURN_VERIFIED'
             and actor_role = 'warden'
             and metadata ->> 'verificationMethod' = 'geofence'
             and metadata ->> 'manualOverride' = 'false'
             and metadata ->> 'geofenceDistanceM' is not null),
  'verify_return movement metadata records geofence method');
select tests.assert_true(
  exists (select 1 from public.administrative_audit_logs
           where action = 'movement.verify_return' and entity_id = :'reqg1_id'
             and metadata ->> 'method' = 'geofence'
             and metadata ->> 'manualOverride' = 'false'),
  'verify_return audit records method');
select tests.assert_true(
  exists (select 1 from public.notifications
           where recipient_profile_id = 'c0000000-0000-0000-0000-000000000001'
             and type = 'return_verified' and request_id = :'reqg1_id'
             and body = 'Your warden confirmed your return. Movement closed.'),
  'student receives return_verified notification');

-- verify again is invalid
set local role authenticated;
select set_config('request.jwt.claim.sub', 'a0000000-0000-0000-0000-000000000002', false);
select tests.expect_error(
  format('select public.verify_return(%L, 5)', :'reqg1_id'::uuid), 'INVALID_TRANSITION');
reset role;

-- ───────────────────────────── DB-21b: manual override with reason ─────────────────────────────
set local role authenticated;
select set_config('request.jwt.claim.sub', 'a0000000-0000-0000-0000-000000000002', false);
select id as reqg2_id from public.decide_exit_request(:'reqg2_id', 1, 'approve', 'Approved') \gset
select id as reqg2_id from public.verify_exit(:'reqg2_id', 2) \gset
-- no geofence confirmation: requires manual override + reason
select tests.expect_error(
  format('select public.verify_return(%L, 3)', :'reqg2_id'::uuid), 'REASON_REQUIRED');
select tests.expect_error(
  format('select public.verify_return(%L, 3, %L, %L)', :'reqg2_id'::uuid, 'manual_override', '  hi '),
  'REASON_REQUIRED');
select tests.expect_error(
  format('select public.verify_return(%L, 3, %L)', :'reqg2_id'::uuid, 'geofence'),
  'GEOFENCE_REQUIRED');
-- edge: geofence mismatch between stored evidence and geofence? fake geofence method should require evidence
select tests.assert_true(
  (select state = 'EXIT_VERIFIED' and version = 3 from public.exit_requests where id = :'reqg2_id'),
  'failed verify_return attempts leave request unchanged');
select id as reqg2_id from public.verify_return(
  :'reqg2_id', 3, 'manual_override', '  Verified physical presence at gate  '
) \gset
reset role;

select tests.assert_true(
  (select state = 'RETURNED' and version = 4
      and return_verified_method = 'manual_override'
      and return_verification_note = 'Verified physical presence at gate'
      and return_evidence ->> 'method' = 'manual_override'
      and return_evidence ->> 'verificationNote' = 'Verified physical presence at gate'
     from public.exit_requests where id = :'reqg2_id'),
  'manual override with reason succeeds and records note');
select tests.assert_true(
  exists (select 1 from public.movement_events
           where request_id = :'reqg2_id' and event_type = 'RETURN_VERIFIED'
             and metadata ->> 'manualOverride' = 'true'
             and metadata ->> 'manualReason' = 'Verified physical presence at gate'
             and note = 'Verified physical presence at gate'),
  'manual override movement event records reason');
select tests.assert_true(
  exists (select 1 from public.administrative_audit_logs
           where action = 'movement.verify_return' and entity_id = :'reqg2_id'
             and metadata ->> 'manualOverride' = 'true'
             and metadata ->> 'manualReason' = 'Verified physical presence at gate'),
  'manual override audit records reason');
select tests.assert_true(
  exists (select 1 from public.notifications
           where recipient_profile_id = 'c0000000-0000-0000-0000-000000000002'
             and type = 'return_verified' and request_id = :'reqg2_id'
             and body like '%manual verification%Verified physical presence at gate%'),
  'student notification explains manual verification');

-- ───────────────────────────── DB-21c: gps_only policy blocks manual override ─────────────────────────────
set local role authenticated;
select set_config('request.jwt.claim.sub', 'c0000000-0000-0000-0000-000000000003', false);
select id as reqp1_id from public.submit_exit_request_v2(
  'Central library', 'library', 'Research paper collection', now() + interval '1 day',
  null, false, null, false, 'library_research'
) \gset
reset role;
set local role authenticated;
select set_config('request.jwt.claim.sub', 'a0000000-0000-0000-0000-000000000003', false);
select id as reqp1_id from public.decide_exit_request(:'reqp1_id', 1, 'approve', 'ok') \gset
select id as reqp1_id from public.verify_exit(:'reqp1_id', 2) \gset
reset role;
set local role authenticated;
select set_config('request.jwt.claim.sub', 'c0000000-0000-0000-0000-000000000003', false);
select id as reqp1_id from public.confirm_return(
  :'reqp1_id', 3,
  json_build_object('latitude', 16.3068, 'longitude', 80.4366, 'accuracyM', 30,
                    'capturedAt', to_char(now() at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"'))::jsonb
) \gset
reset role;
select tests.assert_true(
  (select state = 'RETURN_PENDING' and return_evidence ->> 'method' = 'geofence'
     from public.exit_requests where id = :'reqp1_id'),
  'gps_only hostel accepts eligible geofence confirmation');
set local role authenticated;
select set_config('request.jwt.claim.sub', 'a0000000-0000-0000-0000-000000000003', false);
select tests.expect_error(
  format('select public.verify_return(%L, 4, %L, %L)', :'reqp1_id'::uuid, 'manual_override', 'Trying manual override'),
  'MANUAL_VERIFICATION_BLOCKED');
select id as reqp1_id from public.verify_return(:'reqp1_id', 4) \gset
reset role;
select tests.assert_true(
  (select state = 'RETURNED' and return_verified_method = 'geofence'
     from public.exit_requests where id = :'reqp1_id'),
  'gps_only hostel verifies via geofence evidence');

-- gps_only direct verify from EXIT_VERIFIED is blocked (manual override policy)
set local role authenticated;
select set_config('request.jwt.claim.sub', 'c0000000-0000-0000-0000-000000000003', false);
select id as reqp2_id from public.submit_exit_request(
  'Hospital', 'medical', 'Dental appointment', now() + interval '1 day'
) \gset
reset role;
set local role authenticated;
select set_config('request.jwt.claim.sub', 'a0000000-0000-0000-0000-000000000003', false);
select id as reqp2_id from public.decide_exit_request(:'reqp2_id', 1, 'approve', 'ok') \gset
select id as reqp2_id from public.verify_exit(:'reqp2_id', 2) \gset
select tests.expect_error(
  format('select public.verify_return(%L, 3, %L, %L)', :'reqp2_id'::uuid, 'manual_override', 'Physical verification at gate'),
  'MANUAL_VERIFICATION_BLOCKED');
reset role;

-- ───────────────────────────── DB-21d: legacy hostel (no geofence) keeps no-GPS flow ─────────────────────────────
set local role authenticated;
select set_config('request.jwt.claim.sub', 'c0000000-0000-0000-0000-000000000004', false);
select id as reql1_id from public.submit_exit_request(
  'Home', 'personal', 'Weekend visit', now() + interval '1 day'
) \gset
reset role;
set local role authenticated;
select set_config('request.jwt.claim.sub', 'a0000000-0000-0000-0000-000000000004', false);
select id as reql1_id from public.decide_exit_request(:'reql1_id', 1, 'approve', 'ok') \gset
select id as reql1_id from public.verify_exit(:'reql1_id', 2) \gset
reset role;
set local role authenticated;
select set_config('request.jwt.claim.sub', 'c0000000-0000-0000-0000-000000000004', false);
select id as reql1_id from public.confirm_return(:'reql1_id', 3) \gset
reset role;
select tests.assert_true(
  (select state = 'RETURN_PENDING' and version = 4
      and return_evidence ->> 'method' = 'legacy'
      and return_evidence -> 'location' = 'null'::jsonb
     from public.exit_requests where id = :'reql1_id'),
  'legacy confirm_return works without GPS and records legacy evidence');
set local role authenticated;
select set_config('request.jwt.claim.sub', 'a0000000-0000-0000-0000-000000000004', false);
select id as reql1_id from public.verify_return(:'reql1_id', 4) \gset
reset role;
select tests.assert_true(
  (select state = 'RETURNED' and version = 5 and return_verified_method = 'legacy'
      and return_evidence ->> 'method' = 'legacy'
      and return_verification_note is null
     from public.exit_requests where id = :'reql1_id'),
  'legacy verify_return works without GPS or reason');

-- direct verify_return from EXIT_VERIFIED in a legacy hostel still works
set local role authenticated;
select set_config('request.jwt.claim.sub', 'c0000000-0000-0000-0000-000000000004', false);
select id as reql2_id from public.submit_exit_request(
  'Library', 'academic', 'Study group', now() + interval '1 day'
) \gset
reset role;
set local role authenticated;
select set_config('request.jwt.claim.sub', 'a0000000-0000-0000-0000-000000000004', false);
select id as reql2_id from public.decide_exit_request(:'reql2_id', 1, 'approve', 'ok') \gset
select id as reql2_id from public.verify_exit(:'reql2_id', 2) \gset
select id as reql2_id from public.verify_return(:'reql2_id', 3) \gset
reset role;
select tests.assert_true(
  (select state = 'RETURNED' and version = 4 and return_verified_method = 'legacy'
     from public.exit_requests where id = :'reql2_id'),
  'legacy verify_return directly from EXIT_VERIFIED works');

-- ───────────────────────────── DB-22: emergency reporting + ack/resolve ─────────────────────────────
set local role authenticated;
select set_config('request.jwt.claim.sub', 'c0000000-0000-0000-0000-000000000001', false);
select tests.expect_error(
  $$select public.emergency_report('bogus', 'Help')$$, 'VALIDATION: emergency_type');
select tests.expect_error(
  format('select public.emergency_report(%L, %L)', 'medical', repeat('x', 501)),
  'VALIDATION: note');
select id as emg1_id from public.emergency_report('medical', 'Need insulin urgently') \gset
select tests.expect_error(
  $$select public.emergency_report('safety', 'Second emergency')$$,
  'DUPLICATE_ACTIVE_REQUEST');
select tests.expect_error(
  $$select public.emergency_report('Legacy help text')$$,
  'DUPLICATE_ACTIVE_REQUEST');
reset role;

select tests.assert_true(
  (select student_id = 'd0000000-0000-0000-0000-000000000001'
      and hostel_id = '40000000-0000-0000-0000-000000000001'
      and emergency_type = 'medical' and note = 'Need insulin urgently'
      and status = 'open' and source = 'student-app'
      and acknowledged_at is null and resolved_at is null and escalated_at is null
     from public.emergency_events where id = :'emg1_id'),
  'typed emergency_report creates open emergency event');
select tests.assert_true(
  exists (select 1 from public.administrative_audit_logs
           where action = 'emergency.report' and entity_type = 'emergency'
             and entity_id = :'emg1_id'
             and actor_profile_id = 'c0000000-0000-0000-0000-000000000001'
             and metadata ->> 'emergencyType' = 'medical'
             and metadata ->> 'note' = 'Need insulin urgently'),
  'typed emergency_report writes audit event');
select tests.assert_true(
  exists (select 1 from public.notifications
           where recipient_profile_id = 'a0000000-0000-0000-0000-000000000002'
             and type = 'emergency' and title = 'EMERGENCY (medical): Student One'
             and body = 'Need insulin urgently' and link = '/warden/emergencies'
             and request_id is null)
  and exists (select 1 from public.notifications
           where recipient_profile_id = 'a0000000-0000-0000-0000-000000000001'
             and type = 'emergency' and title = 'Emergency report (medical): Student One'
             and body like 'Hostel G%Need insulin urgently%' and link = '/owner/emergencies')
  and exists (select 1 from public.notifications
           where recipient_profile_id = 'c0000000-0000-0000-0000-000000000001'
             and type = 'emergency' and title = 'Emergency report sent'
             and body like '%does not contact external emergency services automatically%'),
  'typed emergency_report notifies warden, owner and reassures student');
select tests.assert_true(
  not exists (select 1 from public.notifications
               where recipient_profile_id = 'a0000000-0000-0000-0000-000000000003'
                 and type = 'emergency')
  and not exists (select 1 from public.notifications
               where recipient_profile_id = 'c0000000-0000-0000-0000-000000000002'
                 and type = 'emergency'),
  'emergency notifications stay scoped to hostel warden/owner/student');

-- non-student forbidden
set local role authenticated;
select set_config('request.jwt.claim.sub', 'a0000000-0000-0000-0000-000000000002', false);
select tests.expect_error(
  $$select public.emergency_report('medical', 'Warden cannot report')$$, 'FORBIDDEN');
select set_config('request.jwt.claim.sub', 'c0000000-0000-0000-0000-000000000001', false);
-- RLS: owner student sees own event only
select tests.assert_true(
  (select count(*) from public.emergency_events) = 1
  and exists (select 1 from public.emergency_events where id = :'emg1_id'),
  'student sees only own emergency event');
-- student cannot directly mutate emergency events
select tests.expect_error(
  format('update public.emergency_events set status = %L where id = %L', 'resolved', :'emg1_id'::uuid),
  '');
select set_config('request.jwt.claim.sub', 'c0000000-0000-0000-0000-000000000002', false);
select tests.assert_true(
  (select count(*) from public.emergency_events) = 0,
  'other student sees no emergency events');
select set_config('request.jwt.claim.sub', 'a0000000-0000-0000-0000-000000000003', false);
select tests.assert_true(
  (select count(*) from public.emergency_events) = 0,
  'warden of another hostel sees no emergency events');
select set_config('request.jwt.claim.sub', 'a0000000-0000-0000-0000-000000000002', false);
select tests.assert_true(
  (select count(*) from public.emergency_events) = 1,
  'assigned warden sees hostel emergency event');
-- unauthorized ack/resolve (warden of another hostel)
select set_config('request.jwt.claim.sub', 'a0000000-0000-0000-0000-000000000003', false);
select tests.expect_error(
  format('select public.emergency_resolve(%L)', :'emg1_id'::uuid), 'FORBIDDEN');
select set_config('request.jwt.claim.sub', 'a0000000-0000-0000-0000-000000000001', false);
select tests.assert_true(
  (select count(*) from public.emergency_events) = 1,
  'owner sees emergency events');
select tests.expect_error(
  format('select public.emergency_acknowledge(%L)', :'emg1_id'::uuid), 'FORBIDDEN');
select set_config('request.jwt.claim.sub', 'a0000000-0000-0000-0000-000000000003', false);
select tests.expect_error(
  format('select public.emergency_acknowledge(%L)', :'emg1_id'::uuid), 'FORBIDDEN');
select set_config('request.jwt.claim.sub', 'c0000000-0000-0000-0000-000000000001', false);
select tests.expect_error(
  format('select public.emergency_acknowledge(%L)', :'emg1_id'::uuid), 'FORBIDDEN');
select tests.expect_error(
  format('select public.emergency_resolve(%L)', :'emg1_id'::uuid), 'FORBIDDEN');

-- assigned warden acknowledges (once)
select set_config('request.jwt.claim.sub', 'a0000000-0000-0000-0000-000000000002', false);
select id as emg1_id from public.emergency_acknowledge(:'emg1_id') \gset
reset role;
select tests.assert_true(
  (select status = 'acknowledged' and acknowledged_at is not null
      and acknowledged_by = 'a0000000-0000-0000-0000-000000000002'
     from public.emergency_events where id = :'emg1_id'),
  'assigned warden acknowledges emergency');
select tests.assert_true(
  exists (select 1 from public.administrative_audit_logs
           where action = 'emergency.acknowledge' and entity_type = 'emergency'
             and entity_id = :'emg1_id'
             and actor_profile_id = 'a0000000-0000-0000-0000-000000000002')
  and exists (select 1 from public.notifications
           where recipient_profile_id = 'c0000000-0000-0000-0000-000000000001'
             and type = 'emergency_acknowledged'
             and title = 'Warden acknowledged your emergency'
             and body like 'Warden G%'),
  'acknowledge writes audit and notifies student');
set local role authenticated;
select set_config('request.jwt.claim.sub', 'a0000000-0000-0000-0000-000000000002', false);
select tests.expect_error(
  format('select public.emergency_acknowledge(%L)', :'emg1_id'::uuid), 'INVALID_TRANSITION');
select tests.expect_error(
  format('select public.emergency_resolve(%L, %L)', :'emg1_id'::uuid, repeat('y', 501)),
  'VALIDATION: note');
select id as emg1_id from public.emergency_resolve(:'emg1_id', 'Student treated at health centre') \gset
reset role;
select tests.assert_true(
  (select status = 'resolved' and resolved_at is not null
      and resolved_by = 'a0000000-0000-0000-0000-000000000002'
      and resolution_note = 'Student treated at health centre'
     from public.emergency_events where id = :'emg1_id'),
  'assigned warden resolves emergency with note');
select tests.assert_true(
  exists (select 1 from public.administrative_audit_logs
           where action = 'emergency.resolve' and entity_type = 'emergency'
             and entity_id = :'emg1_id'
             and metadata ->> 'note' = 'Student treated at health centre')
  and exists (select 1 from public.notifications
           where recipient_profile_id = 'c0000000-0000-0000-0000-000000000001'
             and type = 'emergency_resolved' and title = 'Emergency resolved'
             and body like '%Student treated at health centre%'),
  'resolve writes audit and notifies student');
set local role authenticated;
select set_config('request.jwt.claim.sub', 'a0000000-0000-0000-0000-000000000002', false);
select tests.expect_error(
  format('select public.emergency_resolve(%L)', :'emg1_id'::uuid), 'INVALID_TRANSITION');
reset role;

-- guard: direct updates by table owner are blocked too
select tests.expect_error(
  format('update public.emergency_events set status = %L where id = %L', 'open', :'emg1_id'::uuid),
  'FORBIDDEN');

-- ───────────────────────────── DB-22b: emergencyAlerts=false + escalation via sweep ─────────────────────────────
set local role authenticated;
select set_config('request.jwt.claim.sub', 'c0000000-0000-0000-0000-000000000001', false);
select id as emg2_id from public.emergency_report('safety', 'Feeling unsafe near the gate') \gset
reset role;
set local role authenticated;
select set_config('request.jwt.claim.sub', 'a0000000-0000-0000-0000-000000000001', false);
select tests.assert_true(
  (select notification_rules ->> 'emergencyAlerts' = 'false'
     from public.admin_update_settings(p_notification_rules => '{"emergencyAlerts":false}'::jsonb)),
  'owner can disable automatic owner emergency notifications');
reset role;
set local role authenticated;
select set_config('request.jwt.claim.sub', 'c0000000-0000-0000-0000-000000000002', false);
select id as emg3_id from public.emergency_report('contact_warden', 'Please call the warden desk') \gset
reset role;
select tests.assert_true(
  exists (select 1 from public.notifications
           where recipient_profile_id = 'a0000000-0000-0000-0000-000000000002'
             and type = 'emergency' and title = 'EMERGENCY (contact_warden): Student Two')
  and not exists (select 1 from public.notifications
           where recipient_profile_id = 'a0000000-0000-0000-0000-000000000001'
             and type = 'emergency' and title = 'Emergency report (contact_warden): Student Two')
  and exists (select 1 from public.notifications
           where recipient_profile_id = 'c0000000-0000-0000-0000-000000000002'
             and type = 'emergency' and title = 'Emergency report sent'),
  'emergencyAlerts=false still notifies hostel warden and student, not owner');
-- restore owner alerts
set local role authenticated;
select set_config('request.jwt.claim.sub', 'a0000000-0000-0000-0000-000000000001', false);
select public.admin_update_settings(p_notification_rules => '{"emergencyAlerts":true}'::jsonb);
reset role;

-- age emg2 past the escalation window and run sweep twice
update public.emergency_events set created_at = now() - interval '15 minutes' where id = :'emg2_id';
select tests.assert_true(public.sweep_overdue() = 0, 'sweep has no overdue exits yet');
select tests.assert_true(
  (select escalated_at is not null and status = 'open' from public.emergency_events where id = :'emg2_id')
  and (select escalated_at is null from public.emergency_events where id = :'emg3_id'),
  'sweep escalates unacknowledged open emergency once past window');
select tests.assert_true(
  exists (select 1 from public.administrative_audit_logs
           where action = 'emergency.escalate' and entity_type = 'emergency'
             and entity_id = :'emg2_id'
             and metadata ->> 'emergencyType' = 'safety')
  and exists (select 1 from public.notifications
           where recipient_profile_id = 'a0000000-0000-0000-0000-000000000001'
             and type = 'emergency_escalated'
             and title = 'Emergency not acknowledged: Student One'
             and body like 'Hostel G%safety%' and link = '/owner/emergencies')
  and exists (select 1 from public.notifications
           where recipient_profile_id = 'a0000000-0000-0000-0000-000000000002'
             and type = 'emergency_escalated'
             and title = 'Emergency still open: Student One'
             and link = '/warden/emergencies'),
  'escalation audits and notifies owner + warden');
select tests.assert_true(public.sweep_overdue() = 0, 'second sweep returns zero overdue');
select tests.assert_true(
  (select count(*) from public.notifications
    where type = 'emergency_escalated'
      and title = 'Emergency not acknowledged: Student One') = 1,
  'second sweep does not duplicate escalation notification');

-- owner can resolve an emergency (super admin escalation resolve)
set local role authenticated;
select set_config('request.jwt.claim.sub', 'a0000000-0000-0000-0000-000000000001', false);
select id as emg2_id from public.emergency_resolve(:'emg2_id', 'Warden confirmed student is safe') \gset
reset role;
select tests.assert_true(
  (select status = 'resolved' and resolved_by = 'a0000000-0000-0000-0000-000000000001'
      and resolution_note = 'Warden confirmed student is safe' and escalated_at is not null
     from public.emergency_events where id = :'emg2_id'),
  'owner can resolve escalated emergency');

-- legacy one-arg emergency_report shim preserves old contract
set local role authenticated;
select set_config('request.jwt.claim.sub', 'c0000000-0000-0000-0000-000000000003', false);
select tests.assert_true(public.emergency_report('Need immediate medical assistance'),
  'legacy emergency_report returns true');
select tests.expect_error(
  format('select public.emergency_report(%L)', repeat('x', 501)),
  'VALIDATION: note');
reset role;
select tests.assert_true(
  exists (select 1 from public.emergency_events
           where student_id = 'd0000000-0000-0000-0000-000000000003'
             and emergency_type = 'contact_warden' and note = 'Need immediate medical assistance'
             and status = 'open' and source = 'student-app')
  and exists (select 1 from public.notifications
           where recipient_profile_id = 'a0000000-0000-0000-0000-000000000003'
             and type = 'emergency' and title = 'Emergency help requested: Student Three'
             and body = 'Need immediate medical assistance')
  and exists (select 1 from public.notifications
           where recipient_profile_id = 'a0000000-0000-0000-0000-000000000001'
             and type = 'emergency' and title = 'Emergency report: Student Three'
             and body like 'Hostel P%Need immediate medical assistance%')
  and exists (select 1 from public.administrative_audit_logs
           where action = 'emergency.report' and entity_type = 'student'
             and entity_id = 'd0000000-0000-0000-0000-000000000003'
             and metadata ->> 'note' = 'Need immediate medical assistance'),
  'legacy emergency_report keeps notification/audit contract and writes event row');
set local role authenticated;
select set_config('request.jwt.claim.sub', 'c0000000-0000-0000-0000-000000000003', false);
select tests.expect_error(
  $$select public.emergency_report('Another legacy')$$,
  'DUPLICATE_ACTIVE_REQUEST');
reset role;

-- ───────────────────────────── DB-23: sweep reminders ─────────────────────────────
-- Use students with no active exit requests: G2 (returned), L1 (returned), G1 (returned).
select set_config('request.jwt.claim.sub', '', false);
insert into public.exit_requests (id, student_id, hostel_id, destination, reason_category, reason_text,
  expected_return_at, state, version, submitted_at, decided_at, exited_at, exited_verified_by)
values
  -- inside default 30-minute reminder window
  ('e9000000-0000-0000-0000-000000000001', 'd0000000-0000-0000-0000-000000000002',
   '40000000-0000-0000-0000-000000000001', 'Library', 'academic', 'Near return',
   now() + interval '20 minutes', 'EXIT_VERIFIED', 3, now() - interval '2 hours',
   now() - interval '2 hours', now() - interval '1 hour', 'a0000000-0000-0000-0000-000000000002'),
  -- outside reminder window (2 hours away)
  ('e9000000-0000-0000-0000-000000000002', 'd0000000-0000-0000-0000-000000000001',
   '40000000-0000-0000-0000-000000000001', 'Home', 'personal', 'Far return',
   now() + interval '2 hours', 'EXIT_VERIFIED', 3, now() - interval '2 hours',
   now() - interval '2 hours', now() - interval '1 hour', 'a0000000-0000-0000-0000-000000000002'),
  -- overdue by an hour
  ('e9000000-0000-0000-0000-000000000003', 'd0000000-0000-0000-0000-000000000004',
   '40000000-0000-0000-0000-000000000002', 'Home', 'personal', 'Overdue trip',
   now() - interval '1 hour', 'EXIT_VERIFIED', 3, now() - interval '5 hours',
   now() - interval '5 hours', now() - interval '4 hours', 'a0000000-0000-0000-0000-000000000004');

select tests.assert_true(public.sweep_overdue() = 1, 'sweep flags one overdue exit');
select tests.assert_true(
  (select state = 'OVERDUE' and version = 4 and overdue_flagged_at is not null
     from public.exit_requests where id = 'e9000000-0000-0000-0000-000000000003'),
  'past-due EXIT_VERIFIED request is marked OVERDUE');
select tests.assert_true(
  exists (select 1 from public.notifications
           where recipient_profile_id = 'c0000000-0000-0000-0000-000000000002'
             and type = 'return_reminder' and title = 'Return reminder'
             and request_id = 'e9000000-0000-0000-0000-000000000001'
             and body like 'Expected back at the hostel by%')
  and not exists (select 1 from public.notifications
           where recipient_profile_id = 'c0000000-0000-0000-0000-000000000001'
             and type = 'return_reminder'
             and request_id = 'e9000000-0000-0000-0000-000000000002'),
  'sweep sends return reminder only inside configured lead window');
select tests.assert_true(public.sweep_overdue() = 0, 'sweep is idempotent after overdue flagging');
select tests.assert_true(
  (select count(*) from public.notifications
    where type = 'return_reminder' and request_id = 'e9000000-0000-0000-0000-000000000001') = 1,
  'return reminder is not duplicated on later sweeps');

-- configurable reminder lead: raise to 120 minutes and add a request 90 minutes away
set local role authenticated;
select set_config('request.jwt.claim.sub', 'a0000000-0000-0000-0000-000000000001', false);
select tests.assert_true(
  (select return_reminder_lead_minutes = 120
     from public.admin_update_settings(p_return_reminder_lead_minutes => 120)),
  'reminder lead window can be reconfigured');
reset role;
-- Student Five has no active exit request
insert into public.exit_requests (id, student_id, hostel_id, destination, reason_category, reason_text,
  expected_return_at, state, version, submitted_at, decided_at, exited_at, exited_verified_by)
values
  ('e9000000-0000-0000-0000-000000000004', 'd0000000-0000-0000-0000-000000000005',
   '40000000-0000-0000-0000-000000000002', 'Library', 'academic', 'Later reminder',
   now() + interval '90 minutes', 'EXIT_VERIFIED', 3, now() - interval '2 hours',
   now() - interval '2 hours', now() - interval '1 hour', 'a0000000-0000-0000-0000-000000000004');
select tests.assert_true(public.sweep_overdue() = 0, 'sweep with new lead window flags no new overdue');
select tests.assert_true(
  exists (select 1 from public.notifications
           where recipient_profile_id = 'c0000000-0000-0000-0000-000000000005'
             and type = 'return_reminder'
             and request_id = 'e9000000-0000-0000-0000-000000000004'),
  'configured 120-minute lead window triggers reminder for later return');

-- ───────────────────────────── DB-24: grants, RLS and privilege checks ─────────────────────────────
select tests.assert_true(
  has_table_privilege('authenticated', 'public.emergency_events', 'SELECT')
  and not has_table_privilege('authenticated', 'public.emergency_events', 'INSERT')
  and not has_table_privilege('authenticated', 'public.emergency_events', 'UPDATE')
  and not has_table_privilege('authenticated', 'public.emergency_events', 'DELETE')
  and not has_table_privilege('anon', 'public.emergency_events', 'SELECT'),
  'emergency_events grants are select-only for authenticated and none for anon');

do $$
declare
  v_sig text;
  v_new text[] := array[
    'public.submit_exit_request_v2(text, public.reason_category, text, timestamptz, text, boolean, text, boolean, text)',
    'public.confirm_return(uuid, integer, jsonb)',
    'public.verify_return(uuid, integer, text, text)',
    'public.emergency_report(text, text)',
    'public.emergency_acknowledge(uuid)',
    'public.emergency_resolve(uuid, text)',
    'public.admin_set_warden_responsibilities(uuid, jsonb)',
    'public.admin_update_warden(uuid, text, text, text, text, uuid[], text, boolean, jsonb)',
    'public.admin_update_hostel(uuid, text, text, text, integer, text, text, text, double precision, double precision, integer, integer, integer, text, boolean)',
    'public.admin_update_settings(integer, integer, boolean, integer, integer, jsonb, integer, integer)'
  ];
  v_fn text;
begin
  if not has_function_privilege('authenticated', 'public.submit_exit_request(text, public.reason_category, text, timestamptz, text, boolean, text, boolean)', 'EXECUTE') then
    raise exception 'ASSERT FAILED: authenticated cannot execute legacy submit_exit_request';
  end if;
  if has_function_privilege('authenticated', 'private.haversine_meters(double precision, double precision, double precision, double precision)', 'EXECUTE') then
    raise exception 'ASSERT FAILED: authenticated can execute private.haversine_meters';
  end if;
  if has_function_privilege('authenticated', 'private.normalize_warden_responsibilities(jsonb, uuid[])', 'EXECUTE') then
    raise exception 'ASSERT FAILED: authenticated can execute private.normalize_warden_responsibilities';
  end if;
  if has_function_privilege('authenticated', 'private.emergency_events_guard()', 'EXECUTE') then
    raise exception 'ASSERT FAILED: authenticated can execute private.emergency_events_guard';
  end if;
  foreach v_fn in array v_new loop
    v_sig := v_fn;
    if not has_function_privilege('authenticated', v_sig, 'EXECUTE') then
      raise exception 'ASSERT FAILED: authenticated cannot execute %', v_fn;
    end if;
    if has_function_privilege('anon', v_sig, 'EXECUTE') then
      raise exception 'ASSERT FAILED: anon can execute %', v_fn;
    end if;
    if has_function_privilege('public', v_sig, 'EXECUTE') then
      raise exception 'ASSERT FAILED: PUBLIC can execute %', v_fn;
    end if;
  end loop;
end $$;

-- anon cannot invoke new RPCs
set local role anon;
select tests.expect_error(
  $$select public.emergency_report('medical', 'anon attempt')$$, '');
select tests.expect_error(
  $$select public.confirm_return('e9000000-0000-0000-0000-000000000001', 3, '{}'::jsonb)$$, '');
select tests.expect_error(
  $$select public.emergency_acknowledge('00000000-0000-0000-0000-000000000000')$$, '');
reset role;

-- authenticated without JWT claim cannot use new RPCs
set local role authenticated;
select set_config('request.jwt.claim.sub', '', false);
select tests.expect_error(
  $$select public.emergency_report('medical', 'no session')$$, 'NOT_AUTHENTICATED');
select tests.expect_error(
  $$select public.admin_set_warden_responsibilities('b0000000-0000-0000-0000-000000000001', '[]'::jsonb)$$,
  'NOT_AUTHENTICATED');
reset role;

rollback;
\echo 'PASS 07_geofence_emergency.sql (DB-19..DB-24 geofence, emergency, responsibilities, settings)'

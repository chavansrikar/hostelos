-- 15_group_exit_requests.sql — Group exit requests (max 6 incl. lead, same hostel).
-- Covers membership table/RLS, draft/submit/resubmit v2/v3 parity, companion
-- validation, lead-only mutations, notification mirroring, mate search and audit.
\set ON_ERROR_STOP on
begin;

-- ───────────────────────────── fixtures (as postgres) ─────────────────────────────
insert into public.institutions (id, name, short_name, timezone) values
  ('f1000000-0000-0000-0000-000000000001', 'Group Institute', 'GI', 'Asia/Kolkata');
insert into public.system_settings (institution_id) values
  ('f1000000-0000-0000-0000-000000000001');
insert into public.campuses (id, institution_id, name) values
  ('f1000000-0000-0000-0000-000000000011', 'f1000000-0000-0000-0000-000000000001', 'Main Campus');
insert into public.departments (id, institution_id, code, name) values
  ('f1000000-0000-0000-0000-000000000021', 'f1000000-0000-0000-0000-000000000001', 'CSE', 'Computer Science');
insert into public.hostels (id, campus_id, name, code, hostel_type, capacity) values
  ('f1000000-0000-0000-0000-000000000031', 'f1000000-0000-0000-0000-000000000011', 'Hostel A', 'GHA', 'boys', 100),
  ('f1000000-0000-0000-0000-000000000032', 'f1000000-0000-0000-0000-000000000011', 'Hostel B', 'GHB', 'boys', 100);
insert into public.hostel_buildings (id, hostel_id, name) values
  ('f1000000-0000-0000-0000-000000000041', 'f1000000-0000-0000-0000-000000000031', 'Block A');
insert into public.hostel_floors (id, building_id, name, level) values
  ('f1000000-0000-0000-0000-000000000051', 'f1000000-0000-0000-0000-000000000041', 'Ground', 0);
insert into public.hostel_rooms (id, hostel_id, floor_id, room_number, capacity) values
  ('f1000000-0000-0000-0000-000000000061', 'f1000000-0000-0000-0000-000000000031',
   'f1000000-0000-0000-0000-000000000051', 'A-101', 3),
  ('f1000000-0000-0000-0000-000000000062', 'f1000000-0000-0000-0000-000000000031',
   'f1000000-0000-0000-0000-000000000051', 'A-102', 3);

insert into public.profiles (id, role, full_name, email, status) values
  ('f1000000-0000-0000-0000-000000000101', 'super_admin', 'Owner Group', 'owner@group.test', 'active'),
  ('f1000000-0000-0000-0000-000000000102', 'warden', 'Warden A', 'warden.a@group.test', 'active'),
  ('f1000000-0000-0000-0000-000000000103', 'warden', 'Warden B', 'warden.b@group.test', 'active'),
  ('f1000000-0000-0000-0000-000000000104', 'monitor', 'Monitor Group', 'monitor@group.test', 'active'),
  ('f1000000-0000-0000-0000-000000000111', 'student', 'Student One', 's1@group.test', 'active'),
  ('f1000000-0000-0000-0000-000000000112', 'student', 'Student Two', 's2@group.test', 'active'),
  ('f1000000-0000-0000-0000-000000000113', 'student', 'Student Three', 's3@group.test', 'active'),
  ('f1000000-0000-0000-0000-000000000114', 'student', 'Student Four', 's4@group.test', 'active'),
  ('f1000000-0000-0000-0000-000000000115', 'student', 'Student Five', 's5@group.test', 'active'),
  ('f1000000-0000-0000-0000-000000000116', 'student', 'Student Six', 's6@group.test', 'active'),
  ('f1000000-0000-0000-0000-000000000117', 'student', 'Student Seven', 's7@group.test', 'active'),
  ('f1000000-0000-0000-0000-000000000118', 'student', 'Student Eight', 's8@group.test', 'active'),
  ('f1000000-0000-0000-0000-000000000119', 'student', 'Student Nine', 's9@group.test', 'inactive'),
  ('f1000000-0000-0000-0000-000000000120', 'student', 'Student Ten', 's10@group.test', 'active');

insert into public.wardens (id, profile_id, employee_id, status) values
  ('f1000000-0000-0000-0000-000000000201', 'f1000000-0000-0000-0000-000000000102', 'GW-1', 'active'),
  ('f1000000-0000-0000-0000-000000000202', 'f1000000-0000-0000-0000-000000000103', 'GW-2', 'active');
insert into public.hostel_wardens (warden_id, hostel_id) values
  ('f1000000-0000-0000-0000-000000000201', 'f1000000-0000-0000-0000-000000000031'),
  ('f1000000-0000-0000-0000-000000000202', 'f1000000-0000-0000-0000-000000000032');

insert into public.students (id, profile_id, roll_no, department_id, academic_year, hostel_id, room_id, status) values
  ('f1000000-0000-0000-0000-000000000301', 'f1000000-0000-0000-0000-000000000111', 'GE-001', 'f1000000-0000-0000-0000-000000000021', 2, 'f1000000-0000-0000-0000-000000000031', 'f1000000-0000-0000-0000-000000000061', 'active'),
  ('f1000000-0000-0000-0000-000000000302', 'f1000000-0000-0000-0000-000000000112', 'GE-002', 'f1000000-0000-0000-0000-000000000021', 2, 'f1000000-0000-0000-0000-000000000031', 'f1000000-0000-0000-0000-000000000062', 'active'),
  ('f1000000-0000-0000-0000-000000000303', 'f1000000-0000-0000-0000-000000000113', 'GE-003', 'f1000000-0000-0000-0000-000000000021', 2, 'f1000000-0000-0000-0000-000000000031', null, 'active'),
  ('f1000000-0000-0000-0000-000000000304', 'f1000000-0000-0000-0000-000000000114', 'GE-004', 'f1000000-0000-0000-0000-000000000021', 2, 'f1000000-0000-0000-0000-000000000031', null, 'active'),
  ('f1000000-0000-0000-0000-000000000305', 'f1000000-0000-0000-0000-000000000115', 'GE-005', 'f1000000-0000-0000-0000-000000000021', 2, 'f1000000-0000-0000-0000-000000000031', null, 'active'),
  ('f1000000-0000-0000-0000-000000000306', 'f1000000-0000-0000-0000-000000000116', 'GE-006', 'f1000000-0000-0000-0000-000000000021', 2, 'f1000000-0000-0000-0000-000000000031', null, 'active'),
  ('f1000000-0000-0000-0000-000000000307', 'f1000000-0000-0000-0000-000000000117', 'GE-007', 'f1000000-0000-0000-0000-000000000021', 2, 'f1000000-0000-0000-0000-000000000031', null, 'active'),
  ('f1000000-0000-0000-0000-000000000308', 'f1000000-0000-0000-0000-000000000118', 'GE-008', 'f1000000-0000-0000-0000-000000000021', 2, 'f1000000-0000-0000-0000-000000000032', null, 'active'),
  ('f1000000-0000-0000-0000-000000000309', 'f1000000-0000-0000-0000-000000000119', 'GE-009', 'f1000000-0000-0000-0000-000000000021', 2, 'f1000000-0000-0000-0000-000000000031', null, 'inactive'),
  ('f1000000-0000-0000-0000-000000000310', 'f1000000-0000-0000-0000-000000000120', 'GE-010', 'f1000000-0000-0000-0000-000000000021', 2, 'f1000000-0000-0000-0000-000000000031', null, 'active');

-- ───────────────────────────── schema + privileges ─────────────────────────────
do $$
begin
  if not exists (
    select 1 from information_schema.tables
     where table_schema = 'public' and table_name = 'exit_request_members'
  ) then
    raise exception 'ASSERT FAILED: exit_request_members table missing';
  end if;
  if not (select relrowsecurity from pg_class where oid = 'public.exit_request_members'::regclass) then
    raise exception 'ASSERT FAILED: exit_request_members RLS not enabled';
  end if;
  if not has_table_privilege('authenticated', 'public.exit_request_members', 'SELECT') then
    raise exception 'ASSERT FAILED: authenticated lacks select on exit_request_members';
  end if;
  if has_table_privilege('authenticated', 'public.exit_request_members', 'INSERT')
     or has_table_privilege('authenticated', 'public.exit_request_members', 'UPDATE')
     or has_table_privilege('authenticated', 'public.exit_request_members', 'DELETE') then
    raise exception 'ASSERT FAILED: authenticated has direct write on exit_request_members';
  end if;
  if has_table_privilege('anon', 'public.exit_request_members', 'SELECT') then
    raise exception 'ASSERT FAILED: anon has select on exit_request_members';
  end if;
  if has_function_privilege('anon', 'public.submit_exit_request_v3(text, public.reason_category, text, timestamptz, text, boolean, text, boolean, text, uuid[])', 'EXECUTE') then
    raise exception 'ASSERT FAILED: anon can execute submit_exit_request_v3';
  end if;
  if not has_function_privilege('authenticated', 'public.submit_exit_request_v3(text, public.reason_category, text, timestamptz, text, boolean, text, boolean, text, uuid[])', 'EXECUTE') then
    raise exception 'ASSERT FAILED: authenticated cannot execute submit_exit_request_v3';
  end if;
  if not has_function_privilege('authenticated', 'public.search_exit_request_mates(text)', 'EXECUTE') then
    raise exception 'ASSERT FAILED: authenticated cannot execute search_exit_request_mates';
  end if;
  if not has_function_privilege('authenticated', 'public.exit_request_members_view()', 'EXECUTE') then
    raise exception 'ASSERT FAILED: authenticated cannot execute exit_request_members_view';
  end if;
  if has_function_privilege('anon', 'public.exit_request_members_view()', 'EXECUTE') then
    raise exception 'ASSERT FAILED: anon can execute exit_request_members_view';
  end if;
  if has_function_privilege('authenticated', 'private.validate_group_member_ids(uuid, uuid, uuid[])', 'EXECUTE') then
    raise exception 'ASSERT FAILED: authenticated can execute private.validate_group_member_ids';
  end if;
end $$;

-- anon denied
set local role anon;
select tests.expect_error($$select * from public.search_exit_request_mates('')$$, 'permission denied');
select tests.expect_error($$select * from public.exit_request_members$$, 'permission denied');
reset role;

-- ───────────────────────────── draft v2: add / preserve / replace ─────────────────────────────
set local role authenticated;
select set_config('request.jwt.claim.sub', 'f1000000-0000-0000-0000-000000000111', false); -- s1
select (public.save_exit_draft_v2(
  'State Library', 'library', 'Reference books for project', now() + interval '1 day',
  null, false, false, 'library_research',
  array['f1000000-0000-0000-0000-000000000302'::uuid, 'f1000000-0000-0000-0000-000000000303'::uuid]
)).id as draft1 \gset
select tests.assert_true(
  (select count(*) from public.exit_request_members where request_id = :'draft1') = 3,
  'draft v2 stores lead + 2 companions');
select tests.assert_true(
  (select count(*) from public.exit_request_members
    where request_id = :'draft1' and is_lead
      and student_id = 'f1000000-0000-0000-0000-000000000301') = 1,
  'draft lead row points at lead student');
select tests.assert_true(
  (select count(*) from public.exit_request_members
    where request_id = :'draft1' and not is_lead
      and student_id in ('f1000000-0000-0000-0000-000000000302', 'f1000000-0000-0000-0000-000000000303')) = 2,
  'draft companion rows stored');

-- null member_ids on existing draft preserves existing companions
select (public.save_exit_draft_v2('State Library, Afzalgunj', null, null, null, 'Bring ID', null, null, null, null)).id as draft1 \gset
select tests.assert_true(
  (select count(*) from public.exit_request_members where request_id = :'draft1') = 3,
  'draft v2 null members preserves existing companions');

-- array replaces companions
select (public.save_exit_draft_v2(null, null, null, null, null, null, null, null,
  array['f1000000-0000-0000-0000-000000000302'::uuid, 'f1000000-0000-0000-0000-000000000304'::uuid]
)).id as draft1 \gset
select tests.assert_true(
  (select count(*) from public.exit_request_members where request_id = :'draft1' and not is_lead) = 2
  and exists (select 1 from public.exit_request_members
               where request_id = :'draft1' and student_id = 'f1000000-0000-0000-0000-000000000304')
  and not exists (select 1 from public.exit_request_members
                   where request_id = :'draft1' and student_id = 'f1000000-0000-0000-0000-000000000303'),
  'draft v2 array replaces companions');

-- validation errors
select tests.expect_error(
  $$select public.save_exit_draft_v2(null, null, null, null, null, null, null, null,
      array['f1000000-0000-0000-0000-000000000301'::uuid])$$,
  'VALIDATION: member_ids');
select tests.expect_error(
  $$select public.save_exit_draft_v2(null, null, null, null, null, null, null, null,
      array['f1000000-0000-0000-0000-000000000308'::uuid])$$,
  'VALIDATION: member_ids');
select tests.expect_error(
  $$select public.save_exit_draft_v2(null, null, null, null, null, null, null, null,
      array['f1000000-0000-0000-0000-000000000309'::uuid])$$,
  'VALIDATION: member_ids');
select tests.expect_error(
  $$select public.save_exit_draft_v2(null, null, null, null, null, null, null, null,
      array['f1000000-0000-0000-0000-000000000302'::uuid, 'f1000000-0000-0000-0000-000000000303'::uuid,
            'f1000000-0000-0000-0000-000000000304'::uuid, 'f1000000-0000-0000-0000-000000000305'::uuid,
            'f1000000-0000-0000-0000-000000000306'::uuid, 'f1000000-0000-0000-0000-000000000307'::uuid])$$,
  'VALIDATION: member_ids');
reset role;

-- ───────────────────────────── submit v3 with group ─────────────────────────────
set local role authenticated;
select set_config('request.jwt.claim.sub', 'f1000000-0000-0000-0000-000000000111', false); -- s1
select (public.submit_exit_request_v3(
  'State Library', 'library', 'Reference books for project', now() + interval '1 day',
  null, false, null, false, 'library_research',
  array['f1000000-0000-0000-0000-000000000302'::uuid, 'f1000000-0000-0000-0000-000000000303'::uuid]
)).id as req1 \gset
reset role;

select tests.assert_true(
  (select state = 'PENDING' and version = 4 from public.exit_requests where id = :'req1')
  and (select count(*) from public.exit_request_members where request_id = :'req1') = 3
  and (select count(*) from public.exit_request_members where request_id = :'req1' and not is_lead) = 2,
  'submit v3 transitions draft to PENDING with group of 3');
select tests.assert_true(
  (select (metadata ->> 'groupSize')::int = 3
      and metadata -> 'memberIds' ? 'f1000000-0000-0000-0000-000000000302'
      from public.administrative_audit_logs
     where action = 'request.submit' and entity_id = :'req1'),
  'submit audit stores group metadata');
select tests.assert_true(
  exists (select 1 from public.notifications
           where recipient_profile_id = 'f1000000-0000-0000-0000-000000000102'
             and type = 'request_submitted' and request_id = :'req1'
             and title like '%group exit request%' and body like '%group of 3%')
  and not exists (select 1 from public.notifications
                   where recipient_profile_id = 'f1000000-0000-0000-0000-000000000103'
                     and type = 'request_submitted' and request_id = :'req1'),
  'warden notified with group size, other hostel warden not notified');
select tests.assert_true(
  (select count(*) from public.notifications
    where request_id = :'req1' and type = 'request_submitted'
      and recipient_profile_id = 'f1000000-0000-0000-0000-000000000112' and title like '%Added to group%') = 1
  and (select count(*) from public.notifications
    where request_id = :'req1' and type = 'request_submitted'
      and recipient_profile_id = 'f1000000-0000-0000-0000-000000000113' and title like '%Added to group%') = 1
  and not exists (select 1 from public.notifications
    where request_id = :'req1' and recipient_profile_id = 'f1000000-0000-0000-0000-000000000111'),
  'companions get explicit group-added notification, lead does not');

-- companion cannot start own active request while member
set local role authenticated;
select set_config('request.jwt.claim.sub', 'f1000000-0000-0000-0000-000000000112', false); -- s2
select tests.expect_error(
  $$select public.submit_exit_request_v2('Home', 'personal', 'My own trip', now() + interval '1 day')$$,
  'DUPLICATE_ACTIVE_REQUEST');
select tests.expect_error(
  format('select public.cancel_exit_request(%L, 1, null)', :'req1'),
  'FORBIDDEN');
reset role;

-- RLS visibility as companion / non-member / warden / monitor / owner
set local role authenticated;
select set_config('request.jwt.claim.sub', 'f1000000-0000-0000-0000-000000000112', false); -- s2 companion
select tests.assert_true(
  (select count(*) from public.exit_requests where id = :'req1') = 1,
  'companion can read group request');
select tests.assert_true(
  (select count(*) from public.exit_request_members where request_id = :'req1') = 3,
  'companion can read group membership');
select tests.assert_true(
  (select count(*) from public.exit_request_members_view() v
    where v.request_id = :'req1' and v.full_name is not null and v.roll_no is not null) = 3
  and exists (select 1 from public.exit_request_members_view() v
               where v.request_id = :'req1' and v.student_id = 'f1000000-0000-0000-0000-000000000302'
                 and v.is_lead = false and v.full_name = 'Student Two' and v.room_number = 'A-102'),
  'companion reads member display view with fresh names/roll/room');
select set_config('request.jwt.claim.sub', 'f1000000-0000-0000-0000-000000000116', false); -- s6 non-member
select tests.assert_true(
  (select count(*) from public.exit_requests where id = :'req1') = 0
  and (select count(*) from public.exit_request_members where request_id = :'req1') = 0
  and (select count(*) from public.exit_request_members_view() where request_id = :'req1') = 0,
  'non-member student cannot read group request, membership or member view');
select set_config('request.jwt.claim.sub', 'f1000000-0000-0000-0000-000000000103', false); -- warden B
select tests.assert_true(
  (select count(*) from public.exit_requests where id = :'req1') = 0,
  'other hostel warden cannot read group request');
select set_config('request.jwt.claim.sub', 'f1000000-0000-0000-0000-000000000102', false); -- warden A
select tests.assert_true(
  (select count(*) from public.exit_requests where id = :'req1') = 1
  and (select count(*) from public.exit_request_members where request_id = :'req1') = 3,
  'assigned warden can read group request and members');
select tests.expect_error(
  format($$insert into public.exit_request_members (request_id, student_id, is_lead) values (%L, 'f1000000-0000-0000-0000-000000000316', false)$$, :'req1'),
  'permission denied');
select set_config('request.jwt.claim.sub', 'f1000000-0000-0000-0000-000000000104', false); -- monitor
select tests.assert_true(
  (select count(*) from public.exit_requests where id = :'req1') = 1
  and (select count(*) from public.exit_request_members where request_id = :'req1') = 3,
  'monitor can read group request and members');
reset role;

-- approve + mirrored notification (exactly once per companion)
set local role authenticated;
select set_config('request.jwt.claim.sub', 'f1000000-0000-0000-0000-000000000102', false); -- warden A
select id as req1 from public.decide_exit_request(:'req1', 4, 'approve', 'Approved for group') \gset
reset role;
select tests.assert_true(
  (select count(*) from public.notifications
    where request_id = :'req1' and type = 'request_approved'
      and recipient_profile_id = 'f1000000-0000-0000-0000-000000000112') = 1
  and (select count(*) from public.notifications
    where request_id = :'req1' and type = 'request_approved'
      and recipient_profile_id = 'f1000000-0000-0000-0000-000000000113') = 1
  and (select count(*) from public.notifications
    where request_id = :'req1' and type = 'request_approved'
      and recipient_profile_id = 'f1000000-0000-0000-0000-000000000111') = 1,
  'approval notification mirrored once to each companion');

-- verify exit + confirm return by lead + verify return + companion mirroring
set local role authenticated;
select set_config('request.jwt.claim.sub', 'f1000000-0000-0000-0000-000000000102', false); -- warden A
select id as req1 from public.verify_exit(:'req1', 5) \gset
select set_config('request.jwt.claim.sub', 'f1000000-0000-0000-0000-000000000112', false); -- s2 companion cannot confirm
select tests.expect_error(
  format('select public.confirm_return(%L, 6, null)', :'req1'),
  'FORBIDDEN');
select set_config('request.jwt.claim.sub', 'f1000000-0000-0000-0000-000000000111', false); -- s1 lead
select id as req1 from public.confirm_return(:'req1', 6, null) \gset
select set_config('request.jwt.claim.sub', 'f1000000-0000-0000-0000-000000000102', false); -- warden A
select id as req1 from public.verify_return(:'req1', 7, null, null) \gset
reset role;
select tests.assert_true(
  (select state from public.exit_requests where id = :'req1') = 'RETURNED',
  'group request completes lifecycle');
select tests.assert_true(
  (select count(*) from public.notifications
    where request_id = :'req1' and type = 'exit_verified'
      and recipient_profile_id = 'f1000000-0000-0000-0000-000000000112') = 1
  and (select count(*) from public.notifications
    where request_id = :'req1' and type = 'return_verified'
      and recipient_profile_id = 'f1000000-0000-0000-0000-000000000113') = 1,
  'exit/return notifications mirrored to companions');

-- after group closes, companion can start their own request
set local role authenticated;
select set_config('request.jwt.claim.sub', 'f1000000-0000-0000-0000-000000000112', false);
select (public.submit_exit_request_v2('Home', 'personal', 'My own trip', now() + interval '1 day')).id as own1 \gset
select id as own1 from public.cancel_exit_request(:'own1', 1, 'No longer needed') \gset
reset role;
select tests.assert_true(
  (select state from public.exit_requests where id = :'own1') = 'CANCELLED',
  'freed companion can submit and cancel their own request');

-- ───────────────────────────── resubmit v2 replacement + preserve ─────────────────────────────
set local role authenticated;
select set_config('request.jwt.claim.sub', 'f1000000-0000-0000-0000-000000000114', false); -- s4
select (public.submit_exit_request_v3(
  'City Market', 'shopping', 'Buy semester books', now() + interval '1 day',
  null, false, null, false, null,
  array['f1000000-0000-0000-0000-000000000305'::uuid]
)).id as req2 \gset
select set_config('request.jwt.claim.sub', 'f1000000-0000-0000-0000-000000000102', false); -- warden A clarify
select id as req2 from public.decide_exit_request(:'req2', 1, 'clarify', 'Mention the shop name') \gset
select set_config('request.jwt.claim.sub', 'f1000000-0000-0000-0000-000000000114', false); -- s4
select id as req2 from public.resubmit_exit_request_v2(
  :'req2', 2, 'City Market, Koti', 'shopping', 'Buy semester books at Koti', now() + interval '1 day',
  null, false, false, null, array['f1000000-0000-0000-0000-000000000306'::uuid]
) \gset
reset role;
select tests.assert_true(
  (select count(*) from public.exit_request_members where request_id = :'req2' and not is_lead) = 1
  and exists (select 1 from public.exit_request_members where request_id = :'req2' and student_id = 'f1000000-0000-0000-0000-000000000306')
  and not exists (select 1 from public.exit_request_members where request_id = :'req2' and student_id = 'f1000000-0000-0000-0000-000000000305'),
  'resubmit v2 array replaces companions');
select tests.assert_true(
  exists (select 1 from public.notifications
           where request_id = :'req2' and type = 'request_resubmitted'
             and recipient_profile_id = 'f1000000-0000-0000-0000-000000000116')
  and exists (select 1 from public.notifications
           where recipient_profile_id = 'f1000000-0000-0000-0000-000000000102'
             and request_id = :'req2' and type = 'request_resubmitted'
             and title like '%group request%' and body like '%group of 2%')
  and (select (metadata ->> 'groupSize')::int = 2 from public.administrative_audit_logs
        where action = 'request.resubmit' and entity_id = :'req2'),
  'resubmit v2 notifies companion and warden with group metadata');

-- second clarification, legacy 10-arg wrapper preserves existing companions
set local role authenticated;
select set_config('request.jwt.claim.sub', 'f1000000-0000-0000-0000-000000000102', false);
select id as req2 from public.decide_exit_request(:'req2', 3, 'clarify', 'Add return transport') \gset
select set_config('request.jwt.claim.sub', 'f1000000-0000-0000-0000-000000000114', false);
select id as req2 from public.resubmit_exit_request(
  :'req2', 4, 'City Market, Koti', 'shopping', 'Buy books, return by bus', now() + interval '1 day',
  'Return by bus', false, false, null
) \gset
select id as req2 from public.cancel_exit_request(:'req2', 5, 'Plan changed') \gset
reset role;
select tests.assert_true(
  (select count(*) from public.exit_request_members where request_id = :'req2') = 2
  and exists (select 1 from public.exit_request_members where request_id = :'req2' and student_id = 'f1000000-0000-0000-0000-000000000306'),
  'legacy resubmit wrapper preserves existing companions');

-- ───────────────────────────── legacy single request + active companion conflicts ─────────────────────────────
set local role authenticated;
select set_config('request.jwt.claim.sub', 'f1000000-0000-0000-0000-000000000117', false); -- s7
select (public.submit_exit_request_v2('Home', 'personal', 'Weekend visit', now() + interval '1 day')).id as req7 \gset
reset role;
select tests.assert_true(
  (select count(*) from public.exit_request_members where request_id = :'req7') = 1
  and (select is_lead from public.exit_request_members where request_id = :'req7')
  and exists (select 1 from public.notifications
               where recipient_profile_id = 'f1000000-0000-0000-0000-000000000102'
                 and request_id = :'req7' and type = 'request_submitted'
                 and title = 'New exit request: Student Seven'),
  'legacy v2 wrapper creates lead-only request and single-request warden notification');

set local role authenticated;
select set_config('request.jwt.claim.sub', 'f1000000-0000-0000-0000-000000000111', false); -- s1 free again
select tests.expect_error(
  $$select public.submit_exit_request_v3('Mall', 'shopping', 'Shopping trip', now() + interval '1 day',
      null, false, null, false, null, array['f1000000-0000-0000-0000-000000000317'::uuid])$$,
  'VALIDATION: member_ids');
-- dedupe duplicate entries and cancel
select (public.submit_exit_request_v3('Mall', 'shopping', 'Shopping trip', now() + interval '1 day',
  null, false, null, false, null,
  array['f1000000-0000-0000-0000-000000000302'::uuid, 'f1000000-0000-0000-0000-000000000302'::uuid])).id as req3 \gset
reset role;
select tests.assert_true(
  (select count(*) from public.exit_request_members where request_id = :'req3') = 2
  and (select (metadata ->> 'groupSize')::int = 2 from public.administrative_audit_logs
        where action = 'request.submit' and entity_id = :'req3'),
  'duplicate companion ids are deduplicated');
set local role authenticated;
select set_config('request.jwt.claim.sub', 'f1000000-0000-0000-0000-000000000111', false);
select id as req3 from public.cancel_exit_request(:'req3', 1, 'Cancelled') \gset
reset role;

-- ───────────────────────────── mate search ─────────────────────────────
set local role authenticated;
select set_config('request.jwt.claim.sub', 'f1000000-0000-0000-0000-000000000111', false); -- s1
select tests.assert_true(
  (select count(*) from public.search_exit_request_mates('')) = 6,
  'mate search lists active available same-hostel students (s2, s3, s4, s5, s6, s10)');
select tests.assert_true(
  not exists (select 1 from public.search_exit_request_mates('') where id in (
    'f1000000-0000-0000-0000-000000000301', 'f1000000-0000-0000-0000-000000000307',
    'f1000000-0000-0000-0000-000000000308', 'f1000000-0000-0000-0000-000000000309')),
  'mate search excludes self, busy, other hostel and inactive students');
select tests.assert_true(
  (select full_name = 'Student Two' and roll_no = 'GE-002' and room_number = 'A-102'
     from public.search_exit_request_mates('GE-002')),
  'mate search matches roll number and returns room number');
select tests.assert_true(
  (select count(*) from public.search_exit_request_mates('student three')) = 1,
  'mate search matches full name case-insensitively');
select tests.assert_true(
  (select count(*) from public.search_exit_request_mates('%')) = 0,
  'mate search escapes LIKE wildcards');
select set_config('request.jwt.claim.sub', 'f1000000-0000-0000-0000-000000000102', false); -- warden
select tests.expect_error($$select * from public.search_exit_request_mates('')$$, 'FORBIDDEN');
reset role;

\echo 'PASS 15_group_exit_requests.sql'
rollback;

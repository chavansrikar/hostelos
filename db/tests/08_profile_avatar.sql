-- 08_profile_avatar.sql — DB-25: self-service profile photo upload/removal.
-- Every signed-in role (owner, warden, student, monitor) can update only their
-- own avatar through update_my_avatar(); the value is validated for format and
-- size, audited, and cannot be set by direct UPDATE or by anonymous callers.
\set ON_ERROR_STOP on
begin;

-- ───────────────────────────── fixtures (as postgres) ─────────────────────────────
insert into public.institutions (id, name, short_name, timezone) values
  ('11000000-0000-0000-0000-000000000001', 'Test Institute', 'TI', 'Asia/Kolkata');
insert into public.system_settings (institution_id) values
  ('11000000-0000-0000-0000-000000000001');
insert into public.campuses (id, institution_id, name) values
  ('21000000-0000-0000-0000-000000000001', '11000000-0000-0000-0000-000000000001', 'Main Campus');
insert into public.departments (id, institution_id, code, name) values
  ('31000000-0000-0000-0000-000000000001', '11000000-0000-0000-0000-000000000001', 'CSE', 'Computer Science');
insert into public.hostels (id, campus_id, name, code, hostel_type, capacity, address) values
  ('44000000-0000-0000-0000-000000000001', '21000000-0000-0000-0000-000000000001', 'Hostel A', 'HSTA', 'boys', 50, 'Main Road');
insert into public.profiles (id, role, full_name, email, status) values
  ('a1000000-0000-0000-0000-000000000001', 'super_admin', 'Owner One', 'owner@avatar.test', 'active'),
  ('a1000000-0000-0000-0000-000000000002', 'warden', 'Warden One', 'warden@avatar.test', 'active'),
  ('a1000000-0000-0000-0000-000000000003', 'monitor', 'Monitor One', 'monitor@avatar.test', 'active'),
  ('a1000000-0000-0000-0000-000000000004', 'student', 'Student One', 'student@avatar.test', 'active'),
  ('a1000000-0000-0000-0000-000000000005', 'student', 'Student Two', 'student2@avatar.test', 'inactive');
insert into public.students (id, profile_id, roll_no, department_id, academic_year, hostel_id) values
  ('d1000000-0000-0000-0000-000000000001', 'a1000000-0000-0000-0000-000000000004', 'AVTR01',
   '31000000-0000-0000-0000-000000000001', 2, '44000000-0000-0000-0000-000000000001');

-- ───────────────────────────── DB-25: privileges ─────────────────────────────
do $$
begin
  if not has_function_privilege('authenticated', 'public.update_my_avatar(text)', 'EXECUTE') then
    raise exception 'ASSERT FAILED: authenticated cannot execute update_my_avatar';
  end if;
  if has_function_privilege('anon', 'public.update_my_avatar(text)', 'EXECUTE') then
    raise exception 'ASSERT FAILED: anon can execute update_my_avatar';
  end if;
  if has_function_privilege('public', 'public.update_my_avatar(text)', 'EXECUTE') then
    raise exception 'ASSERT FAILED: PUBLIC can execute update_my_avatar';
  end if;
  if has_column_privilege('authenticated', 'public.profiles', 'avatar_url', 'UPDATE') then
    raise exception 'ASSERT FAILED: authenticated can UPDATE profiles.avatar_url directly';
  end if;
  if has_column_privilege('anon', 'public.profiles', 'avatar_url', 'SELECT') then
    raise exception 'ASSERT FAILED: anon can SELECT profiles.avatar_url';
  end if;
end $$;

-- ───────────────────────────── DB-25: anon / no-session rejection ─────────────────────────────
set local role anon;
select tests.expect_error(
  $$select public.update_my_avatar('data:image/png;base64,iVBORw0KGgo=')$$, '');
reset role;

set local role authenticated;
select set_config('request.jwt.claim.sub', '', false);
select tests.expect_error(
  $$select public.update_my_avatar('data:image/png;base64,iVBORw0KGgo=')$$, 'NOT_AUTHENTICATED');
reset role;

-- direct UPDATE is rejected by column privileges (cannot override RLS-owned fields)
set local role authenticated;
select set_config('request.jwt.claim.sub', 'a1000000-0000-0000-0000-000000000004', false);
select tests.expect_error(
  $$update public.profiles set avatar_url = 'data:image/png;base64,iVBORw0KGgo=' where id = 'a1000000-0000-0000-0000-000000000004'$$,
  'permission denied');
reset role;

-- ───────────────────────────── DB-25: every role uploads own avatar ─────────────────────────────
set local role authenticated;
select set_config('request.jwt.claim.sub', 'a1000000-0000-0000-0000-000000000004', false);
select (public.update_my_avatar('data:image/png;base64,iVBORw0KGgo=')).avatar_url;
select tests.assert_true(
  (select avatar_url = 'data:image/png;base64,iVBORw0KGgo='
     from public.profiles where id = 'a1000000-0000-0000-0000-000000000004'),
  'student avatar was stored');
reset role;

-- another student's avatar is untouched by this student's upload
select tests.assert_true(
  (select count(*) = 1
     from public.administrative_audit_logs
    where actor_profile_id = 'a1000000-0000-0000-0000-000000000004'
      and action = 'profile.update_avatar'
      and entity_type = 'profile'
      and entity_id = 'a1000000-0000-0000-0000-000000000004'
      and metadata ->> 'hasAvatar' = 'true'),
  'student avatar upload was audited');
select tests.assert_true(
  (select avatar_url is null from public.profiles where id = 'a1000000-0000-0000-0000-000000000001'),
  'owner avatar unchanged by student');

-- warden, monitor and owner upload their own JPEG / WebP / PNG avatars
set local role authenticated;
select set_config('request.jwt.claim.sub', 'a1000000-0000-0000-0000-000000000002', false);
select (public.update_my_avatar('data:image/jpeg;base64,/9j/4AAQSkZJRg==')).avatar_url;
reset role;

set local role authenticated;
select set_config('request.jwt.claim.sub', 'a1000000-0000-0000-0000-000000000003', false);
select (public.update_my_avatar('data:image/webp;base64,UklGRh4AAABXRUJQ')).avatar_url;
reset role;

set local role authenticated;
select set_config('request.jwt.claim.sub', 'a1000000-0000-0000-0000-000000000001', false);
select (public.update_my_avatar('data:image/png;base64,iVBORw0KGgo=')).avatar_url;
reset role;

select tests.assert_true(
  (select count(*) = 3 from public.profiles
    where id in ('a1000000-0000-0000-0000-000000000001',
                 'a1000000-0000-0000-0000-000000000002',
                 'a1000000-0000-0000-0000-000000000003')
      and avatar_url is not null),
  'owner, warden and monitor avatars were stored');

-- ───────────────────────────── DB-25: validation ─────────────────────────────
set local role authenticated;
select set_config('request.jwt.claim.sub', 'a1000000-0000-0000-0000-000000000004', false);
select tests.expect_error(
  $$select public.update_my_avatar('')$$, 'VALIDATION:');
select tests.expect_error(
  $$select public.update_my_avatar('data:text/html;base64,PHNjcmlwdD4=')$$, 'VALIDATION:');
select tests.expect_error(
  $$select public.update_my_avatar('javascript:alert(1)')$$, 'VALIDATION:');
select tests.expect_error(
  $$select public.update_my_avatar('data:image/png;base64,***')$$, 'VALIDATION:');
select tests.expect_error(
  format($$select public.update_my_avatar(%L)$$, 'data:image/png;base64,' || repeat('A', 400001)),
  'VALIDATION:');
-- the failed attempts did not change the stored value
select tests.assert_true(
  (select avatar_url = 'data:image/png;base64,iVBORw0KGgo='
     from public.profiles where id = 'a1000000-0000-0000-0000-000000000004'),
  'invalid uploads leave the previous avatar in place');
reset role;

-- ───────────────────────────── DB-25: remove own avatar ─────────────────────────────
set local role authenticated;
select set_config('request.jwt.claim.sub', 'a1000000-0000-0000-0000-000000000004', false);
select tests.assert_true(
  (public.update_my_avatar(null)).avatar_url is null,
  'null removes the avatar');
reset role;

select tests.assert_true(
  (select count(*) = 1
     from public.administrative_audit_logs
    where actor_profile_id = 'a1000000-0000-0000-0000-000000000004'
      and action = 'profile.update_avatar'
      and metadata ->> 'hasAvatar' = 'false'),
  'avatar removal was audited');

-- ───────────────────────────── DB-25: inactive accounts are rejected ─────────────────────────────
set local role authenticated;
select set_config('request.jwt.claim.sub', 'a1000000-0000-0000-0000-000000000005', false);
select tests.expect_error(
  $$select public.update_my_avatar('data:image/png;base64,iVBORw0KGgo=')$$, 'FORBIDDEN');
reset role;

-- ───────────────────────────── DB-25: column constraint backstop ─────────────────────────────
select tests.expect_error(
  $$update public.profiles set avatar_url = 'not-an-image' where id = 'a1000000-0000-0000-0000-000000000001'$$,
  '');
select tests.expect_error(
  $$update public.profiles set avatar_url = 'data:image/svg+xml;base64,PHN2Zz4=' where id = 'a1000000-0000-0000-0000-000000000001'$$,
  '');
select tests.expect_error(
  format($$update public.profiles set avatar_url = %L where id = 'a1000000-0000-0000-0000-000000000001'$$,
         'data:image/png;base64,' || repeat('A', 400001)),
  '');
select tests.assert_true(
  (select avatar_url = 'data:image/png;base64,iVBORw0KGgo='
     from public.profiles where id = 'a1000000-0000-0000-0000-000000000001'),
  'owner avatar survives rejected direct updates');

rollback;
\echo 'PASS 08_profile_avatar.sql (DB-25 profile photo upload/removal, validation, audit, privileges)'

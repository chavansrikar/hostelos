-- DB-01: Schema objects, constraints & indexes exist.
\set ON_ERROR_STOP on
begin;

do $$
declare
  v_expected text[] := array[
    'institutions','campuses','departments','institution_holidays','system_settings',
    'profiles','user_preferences','wardens','hostel_wardens','students','student_guardians',
    'hostels','hostel_buildings','hostel_floors','hostel_rooms',
    'exit_requests','exit_request_members','movement_events','correction_requests','administrative_audit_logs',
    'notifications','hostel_announcements','visitor_records','complaints','maintenance_requests',
    'emergency_events','issue_report_screenshots','issue_report_followups','api_rate_limit_windows'
  ];
  v_t text;
  v_missing text[];
  v_cnt integer;
  v_bad integer;
begin
  -- schemas
  if not exists (select 1 from pg_namespace where nspname = 'private') then
    raise exception 'ASSERT FAILED: private schema missing';
  end if;
  if not exists (select 1 from pg_namespace where nspname = 'public') then
    raise exception 'ASSERT FAILED: public schema missing';
  end if;

  -- auth shim
  if to_regprocedure('auth.uid()') is null then
    raise exception 'ASSERT FAILED: auth.uid() missing';
  end if;

  -- tables
  select array_agg(e) into v_missing
    from unnest(v_expected) e
   where not exists (
     select 1 from pg_class c join pg_namespace n on n.oid = c.relnamespace
      where n.nspname = 'public' and c.relname = e and c.relkind = 'r'
   );
  if v_missing is not null then
    raise exception 'ASSERT FAILED: missing tables %', v_missing;
  end if;

  -- RLS enabled on every public table
  select count(*) into v_bad
    from pg_class c join pg_namespace n on n.oid = c.relnamespace
   where n.nspname = 'public' and c.relkind = 'r' and not c.relrowsecurity;
  if v_bad <> 0 then
    raise exception 'ASSERT FAILED: % public tables without RLS enabled', v_bad;
  end if;

  -- enums
  if (select array_agg(e.enumlabel::text order by e.enumsortorder)
        from pg_enum e join pg_type t on t.oid = e.enumtypid
        join pg_namespace n on n.oid = t.typnamespace
       where n.nspname = 'public' and t.typname = 'exit_request_state')
     is distinct from array['DRAFT','PENDING','NEEDS_CLARIFICATION','APPROVED','REJECTED',
                            'CANCELLED','EXIT_VERIFIED','RETURN_PENDING','RETURNED','OVERDUE']::text[] then
    raise exception 'ASSERT FAILED: exit_request_state enum mismatch';
  end if;
  if (select count(*) from pg_enum e join pg_type t on t.oid = e.enumtypid
       join pg_namespace n on n.oid = t.typnamespace
      where n.nspname = 'public' and t.typname = 'reason_category') <> 11 then
    raise exception 'ASSERT FAILED: reason_category enum mismatch (expected 11 values after 0004)';
  end if;
  if not exists (select 1 from pg_enum e join pg_type t on t.oid = e.enumtypid
       join pg_namespace n on n.oid = t.typnamespace
      where n.nspname = 'public' and t.typname = 'reason_category' and e.enumlabel = 'college')
     or not exists (select 1 from pg_enum e join pg_type t on t.oid = e.enumtypid
       join pg_namespace n on n.oid = t.typnamespace
      where n.nspname = 'public' and t.typname = 'reason_category' and e.enumlabel = 'exam') then
    raise exception 'ASSERT FAILED: reason_category new values missing';
  end if;
  if (select count(*) from pg_enum e join pg_type t on t.oid = e.enumtypid
       join pg_namespace n on n.oid = t.typnamespace
      where n.nspname = 'public' and t.typname = 'movement_event_type') <> 5 then
    raise exception 'ASSERT FAILED: movement_event_type enum mismatch';
  end if;
  if (select array_agg(e.enumlabel::text order by e.enumsortorder)
        from pg_enum e join pg_type t on t.oid = e.enumtypid
        join pg_namespace n on n.oid = t.typnamespace
       where n.nspname = 'public' and t.typname = 'correction_status')
     is distinct from array['pending','approved','rejected']::text[] then
    raise exception 'ASSERT FAILED: correction_status enum mismatch';
  end if;

  -- partial unique index predicate
  if not exists (
    select 1 from pg_indexes
     where schemaname = 'public' and tablename = 'exit_requests'
       and indexname = 'one_active_exit_request_per_student'
       and indexdef ilike '%UNIQUE%'
       and indexdef ilike '%WHERE%'
       and indexdef ilike '%REJECTED%'
       and indexdef ilike '%CANCELLED%'
       and indexdef ilike '%RETURNED%'
  ) then
    raise exception 'ASSERT FAILED: one_active_exit_request_per_student partial unique index missing/wrong';
  end if;

  -- documented indexes
  foreach v_t in array array[
    'exit_requests_student_state_idx','exit_requests_hostel_state_idx',
    'exit_requests_state_expected_return_idx','exit_requests_expected_return_idx',
    'exit_requests_student_created_idx',
    'movement_events_student_occurred_idx','movement_events_hostel_occurred_idx','movement_events_request_id_idx',
    'notifications_recipient_created_idx','notifications_recipient_read_idx',
    'administrative_audit_logs_created_idx','administrative_audit_logs_entity_idx','administrative_audit_logs_actor_idx',
    'students_hostel_id_idx','students_room_id_idx','students_department_id_idx','students_roll_no_lower_idx',
    'hostel_rooms_hostel_id_idx','profiles_email_lower_idx','hostels_code_lower_idx',
    'correction_requests_request_id_idx','student_guardians_student_id_idx','hostel_wardens_hostel_id_idx'
  ] loop
    if not exists (select 1 from pg_indexes where schemaname='public' and indexname=v_t) then
      raise exception 'ASSERT FAILED: missing index %', v_t;
    end if;
  end loop;

  -- constraints
  foreach v_t in array array[
    'exit_requests_destination_check','exit_requests_reason_text_check',
    'exit_requests_emergency_reason_check','exit_requests_returned_after_exit_check',
    'exit_requests_version_check','exit_requests_student_id_fkey','exit_requests_hostel_id_fkey',
    'profiles_role_check','profiles_status_check','profiles_email_key',
    'user_preferences_language_check','user_preferences_warden_mode_check',
    'wardens_profile_id_key','wardens_employee_id_key','hostel_wardens_pkey',
    'students_profile_id_key','students_roll_no_key','students_department_id_fkey',
    'hostels_code_key','hostels_hostel_type_check','hostels_capacity_check','hostels_status_check',
    'hostel_rooms_hostel_number_key','hostel_rooms_capacity_check',
    'system_settings_max_active_requests_check','system_settings_grace_minutes_check',
    'campuses_institution_name_key','departments_institution_code_key','institution_holidays_unique',
    'correction_requests_reason_check','correction_requests_proposed_changes_check',
    'movement_events_actor_role_check','movement_events_request_id_fkey',
    'notifications_recipient_profile_id_fkey',
    'administrative_audit_logs_pkey'
  ] loop
    if not exists (select 1 from pg_constraint where conname = v_t) then
      raise exception 'ASSERT FAILED: missing constraint %', v_t;
    end if;
  end loop;

  -- triggers
  foreach v_t in array array[
    'profiles_guard','profiles_create_preferences','exit_requests_guard',
    'movement_events_append_only','movement_events_append_only_truncate',
    'audit_logs_append_only','audit_logs_append_only_truncate','set_updated_at'
  ] loop
    if not exists (select 1 from pg_trigger where tgname = v_t and not tgisinternal) then
      raise exception 'ASSERT FAILED: missing trigger %', v_t;
    end if;
  end loop;
  -- set_updated_at is applied broadly
  select count(*) into v_cnt from pg_trigger where tgname = 'set_updated_at' and not tgisinternal;
  if v_cnt < 10 then
    raise exception 'ASSERT FAILED: set_updated_at applied to only % tables', v_cnt;
  end if;

  -- definer functions: internal audit helper + RPCs all security definer, search_path=''
  if not (select prosecdef from pg_proc where oid = 'private.write_audit(uuid,text,text,text,text,jsonb,text,text)'::regprocedure) then
    raise exception 'ASSERT FAILED: private.write_audit must be security definer';
  end if;
  select count(*) into v_bad
    from pg_proc p join pg_namespace n on n.oid = p.pronamespace
   where n.nspname = 'public' and p.prokind = 'f'
     and (not p.prosecdef
          or p.proconfig is null
          or not exists (
            select 1 from unnest(p.proconfig) c
             where c in ('search_path=', 'search_path=""', 'search_path= ')));
  if v_bad <> 0 then
    raise exception 'ASSERT FAILED: % public functions are not security definer with empty search_path', v_bad;
  end if;

  -- RPC presence
  foreach v_t in array array[
    'submit_exit_request','save_exit_draft','resubmit_exit_request','cancel_exit_request',
    'decide_exit_request','verify_exit','confirm_return','verify_return','sweep_overdue',
    'request_correction','review_correction',
    'admin_create_hostel','admin_update_hostel','admin_archive_hostel',
    'admin_create_warden','admin_update_warden','admin_set_warden_hostels',
    'admin_create_student','admin_update_student','admin_assign_room',
    'admin_update_settings','admin_update_institution','admin_add_holiday',
    'admin_remove_holiday','admin_announce',
    'notification_mark_read','notification_mark_all_read','preferences_update',
    'emergency_report','record_sign_in','submit_exit_request_v2',
    'emergency_acknowledge','emergency_resolve','admin_set_warden_responsibilities'
  ] loop
    if not exists (
      select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
       where n.nspname = 'public' and p.proname = v_t
    ) then
      raise exception 'ASSERT FAILED: missing RPC %', v_t;
    end if;
  end loop;

  -- privilege checks
  if has_function_privilege('anon', 'public.submit_exit_request(text, public.reason_category, text, timestamptz, text, boolean, text, boolean)', 'EXECUTE') then
    raise exception 'ASSERT FAILED: anon can execute submit_exit_request';
  end if;
  if not has_function_privilege('authenticated', 'public.submit_exit_request(text, public.reason_category, text, timestamptz, text, boolean, text, boolean)', 'EXECUTE') then
    raise exception 'ASSERT FAILED: authenticated cannot execute submit_exit_request';
  end if;
  if has_function_privilege('authenticated', 'private.write_audit(uuid,text,text,text,text,jsonb,text,text)', 'EXECUTE') then
    raise exception 'ASSERT FAILED: authenticated can execute private.write_audit';
  end if;
  if not has_table_privilege('authenticated', 'public.exit_requests', 'SELECT') then
    raise exception 'ASSERT FAILED: authenticated lacks select on exit_requests';
  end if;
  if has_table_privilege('authenticated', 'public.exit_requests', 'INSERT')
     or has_table_privilege('authenticated', 'public.exit_requests', 'UPDATE')
     or has_table_privilege('authenticated', 'public.exit_requests', 'DELETE') then
    raise exception 'ASSERT FAILED: authenticated has write privilege on exit_requests';
  end if;
  if has_table_privilege('authenticated', 'public.movement_events', 'INSERT')
     or has_table_privilege('authenticated', 'public.movement_events', 'UPDATE')
     or has_table_privilege('authenticated', 'public.movement_events', 'DELETE') then
    raise exception 'ASSERT FAILED: authenticated has write privilege on movement_events';
  end if;
  if has_table_privilege('authenticated', 'public.administrative_audit_logs', 'INSERT')
     or has_table_privilege('authenticated', 'public.administrative_audit_logs', 'UPDATE')
     or has_table_privilege('authenticated', 'public.administrative_audit_logs', 'DELETE') then
    raise exception 'ASSERT FAILED: authenticated has write privilege on audit logs';
  end if;
  if has_table_privilege('authenticated', 'public.notifications', 'INSERT')
     or has_table_privilege('authenticated', 'public.notifications', 'UPDATE')
     or has_table_privilege('authenticated', 'public.notifications', 'DELETE') then
    raise exception 'ASSERT FAILED: authenticated has unrestricted write privilege on notifications';
  end if;
  if not has_column_privilege('authenticated', 'public.notifications', 'read_at', 'UPDATE') then
    raise exception 'ASSERT FAILED: authenticated lacks update(read_at) on notifications';
  end if;
  if has_column_privilege('authenticated', 'public.notifications', 'title', 'UPDATE') then
    raise exception 'ASSERT FAILED: authenticated can update notification title';
  end if;
  if not has_column_privilege('authenticated', 'public.user_preferences', 'language', 'UPDATE') then
    raise exception 'ASSERT FAILED: authenticated lacks update(language) on user_preferences';
  end if;
  if has_table_privilege('anon', 'public.exit_requests', 'SELECT') then
    raise exception 'ASSERT FAILED: anon has select on exit_requests';
  end if;
end $$;

-- Fixture seed for constraint checks (rolled back)
insert into public.institutions (id, name, short_name, timezone) values
  ('10000000-0000-0000-0000-000000000001', 'Test Institute', 'TI', 'Asia/Kolkata');
insert into public.campuses (id, institution_id, name) values
  ('20000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000001', 'Main Campus');
insert into public.departments (id, institution_id, code, name) values
  ('30000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000001', 'CSE', 'Computer Science');
insert into public.hostels (id, campus_id, name, code, hostel_type, capacity) values
  ('40000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000001', 'Hostel A', 'HSTA', 'boys', 100);
insert into public.profiles (id, role, full_name, email) values
  ('c0000000-0000-0000-0000-000000000011', 'student', 'Seed Student', 'seed.student@test.edu');
insert into public.students (id, profile_id, roll_no, department_id, academic_year, hostel_id) values
  ('d0000000-0000-0000-0000-000000000011', 'c0000000-0000-0000-0000-000000000011', 'SEED01', '30000000-0000-0000-0000-000000000001', 2, '40000000-0000-0000-0000-000000000001');

do $$
begin
  if not exists (select 1 from public.user_preferences where profile_id = 'c0000000-0000-0000-0000-000000000011') then
    raise exception 'ASSERT FAILED: profiles_create_preferences trigger did not create preferences';
  end if;
end $$;

-- Partial unique index enforces one active request per student (DRAFT included)
insert into public.exit_requests (id, student_id, hostel_id, destination, reason_category, reason_text,
  expected_return_at, state)
values ('e0000000-0000-0000-0000-000000000011', 'd0000000-0000-0000-0000-000000000011',
  '40000000-0000-0000-0000-000000000001', 'Home', 'personal', 'Going home for the weekend',
  now() + interval '1 day', 'DRAFT');

do $$
declare
  v_err text;
  v_state text;
begin
  begin
    insert into public.exit_requests (student_id, hostel_id, destination, reason_category, reason_text,
      expected_return_at, state)
    values ('d0000000-0000-0000-0000-000000000011', '40000000-0000-0000-0000-000000000001',
      'Home 2', 'personal', 'Another active request', now() + interval '2 days', 'PENDING');
    raise exception 'ASSERT FAILED: duplicate active exit request was allowed';
  exception when unique_violation then
    v_err := 'unique_violation';
  end;
  if v_err is null then raise exception 'ASSERT FAILED: expected unique_violation'; end if;

  -- CHECK constraints: non-draft empty destination, emergency short reason, returned before exit
  begin
    insert into public.exit_requests (student_id, hostel_id, destination, reason_category, reason_text,
      expected_return_at, state)
    values ('d0000000-0000-0000-0000-000000000011', '40000000-0000-0000-0000-000000000001',
      '', 'personal', 'Going home', now() + interval '2 days', 'PENDING');
    raise exception 'ASSERT FAILED: empty destination on non-draft allowed';
  exception when check_violation then v_err := 'check_violation'; end;

  v_err := null;
  begin
    insert into public.exit_requests (student_id, hostel_id, destination, reason_category, reason_text,
      expected_return_at, state, is_emergency)
    values ('d0000000-0000-0000-0000-000000000011', '40000000-0000-0000-0000-000000000001',
      'Hospital', 'medical', 'ab', now() + interval '2 days', 'DRAFT', true);
    raise exception 'ASSERT FAILED: emergency with short reason allowed';
  exception when check_violation then v_err := 'check_violation'; end;
  if v_err is null then raise exception 'ASSERT FAILED: expected check_violation for emergency reason'; end if;

  begin
    insert into public.exit_requests (student_id, hostel_id, destination, reason_category, reason_text,
      expected_return_at, state, exited_at, returned_at)
    values ('d0000000-0000-0000-0000-000000000011', '40000000-0000-0000-0000-000000000001',
      'Home', 'personal', 'Going home', now() + interval '2 days', 'DRAFT',
      now(), now() - interval '1 hour');
    raise exception 'ASSERT FAILED: returned_at < exited_at allowed';
  exception when check_violation then v_err := 'check_violation'; end;
  if v_err is null then raise exception 'ASSERT FAILED: expected check_violation for returned_at'; end if;

  -- state enum rejects unknown state
  begin
    insert into public.exit_requests (student_id, hostel_id, destination, reason_category, reason_text,
      expected_return_at, state)
    values ('d0000000-0000-0000-0000-000000000011', '40000000-0000-0000-0000-000000000001',
      'Home', 'personal', 'Going home', now() + interval '2 days', 'BOGUS');
    raise exception 'ASSERT FAILED: invalid enum state allowed';
  exception when invalid_text_representation then v_err := 'invalid_enum'; end;
  if v_err is null then raise exception 'ASSERT FAILED: expected invalid enum error'; end if;
end $$;

rollback;
\echo 'PASS 01_schema.sql (DB-01)'

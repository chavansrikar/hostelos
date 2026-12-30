-- 09_issue_reports.sql — DB-26: live issue reports (submit by anyone, triage by owner).
-- Anyone (anonymous or signed in) can submit through submit_issue_report();
-- only the owner (super_admin) can list or update reports; direct table access
-- is denied to anon/authenticated; updates are audited.
\set ON_ERROR_STOP on
begin;

-- ───────────────────────────── fixtures (as postgres) ─────────────────────────────
insert into public.profiles (id, role, full_name, email, status) values
  ('a2000000-0000-0000-0000-000000000001', 'super_admin', 'Owner Issues', 'owner@issues.test', 'active'),
  ('a2000000-0000-0000-0000-000000000002', 'warden', 'Warden Issues', 'warden@issues.test', 'active'),
  ('a2000000-0000-0000-0000-000000000003', 'monitor', 'Monitor Issues', 'monitor@issues.test', 'active'),
  ('a2000000-0000-0000-0000-000000000004', 'student', 'Student Issues', 'student@issues.test', 'active');

-- ───────────────────────────── DB-26: privileges + RLS backstop ─────────────────────────────
select tests.assert_true(
  (select relrowsecurity from pg_class where oid = 'public.issue_reports'::regclass),
  'issue_reports has row level security enabled');

do $$
begin
  if not has_function_privilege('anon', 'public.submit_issue_report(text, text, text, text, text, text, jsonb, text, text, jsonb)', 'EXECUTE') then
    raise exception 'ASSERT FAILED: anon cannot execute submit_issue_report';
  end if;
  if not has_function_privilege('authenticated', 'public.submit_issue_report(text, text, text, text, text, text, jsonb, text, text, jsonb)', 'EXECUTE') then
    raise exception 'ASSERT FAILED: authenticated cannot execute submit_issue_report';
  end if;
  if to_regprocedure('public.submit_issue_report(text,text,text,text,text,text,jsonb,text)') is not null then
    raise exception 'ASSERT FAILED: legacy 8-arg submit_issue_report still exists';
  end if;
  if has_function_privilege('anon', 'public.owner_list_issue_reports(text, text)', 'EXECUTE') then
    raise exception 'ASSERT FAILED: anon can execute owner_list_issue_reports';
  end if;
  if has_function_privilege('anon', 'public.owner_update_issue_report(uuid, text, text)', 'EXECUTE') then
    raise exception 'ASSERT FAILED: anon can execute owner_update_issue_report';
  end if;
  if has_table_privilege('authenticated', 'public.issue_reports', 'SELECT') then
    raise exception 'ASSERT FAILED: authenticated can SELECT issue_reports directly';
  end if;
  if has_table_privilege('anon', 'public.issue_reports', 'INSERT') then
    raise exception 'ASSERT FAILED: anon can INSERT issue_reports directly';
  end if;
end $$;

set local role authenticated;
select tests.expect_error($$select count(*) from public.issue_reports$$, '');
select tests.expect_error($$insert into public.issue_reports (title, description) values ('Direct write', 'should not work')$$, '');
reset role;

-- ───────────────────────────── DB-26: anonymous submission ─────────────────────────────
set local role anon;
select tests.assert_true(
  (public.submit_issue_report(
    'Login page crashes', 'The sign-in button spins forever on mobile.', 'error', 'high',
    '/login', 'test-agent/1.0', '{"route":"/login","viewport":"390x844"}'::jsonb
  ) ->> 'reference') like 'HOS-%',
  'anonymous submit returns a HOS- reference');
select tests.assert_true(
  (public.submit_issue_report(
    'Second anonymous report', 'This one should be stored with defaults.', 'bug', 'low', null, null, '{}'::jsonb
  ) ->> 'reporterProfileId') is null,
  'anonymous report has no reporter profile');
reset role;

-- Profile lookup at submit time (derive the reference for the anon row).
do $$
declare
  v_anon public.issue_reports;
  v_count int;
begin
  select count(*) into v_count from public.issue_reports;
  if v_count <> 2 then
    raise exception 'ASSERT FAILED: expected 2 issue reports after anon submits, got %', v_count;
  end if;
  select * into v_anon from public.issue_reports where title = 'Login page crashes';
  if v_anon.reporter_profile_id is not null or v_anon.reporter_email is not null then
    raise exception 'ASSERT FAILED: anonymous report captured reporter identity';
  end if;
  if v_anon.category <> 'error' or v_anon.severity <> 'high' or v_anon.status <> 'open' then
    raise exception 'ASSERT FAILED: anonymous report fields not stored correctly';
  end if;
  if v_anon.diagnostics ->> 'route' <> '/login' then
    raise exception 'ASSERT FAILED: diagnostics not stored';
  end if;
end $$;

-- ───────────────────────────── DB-26: validation ─────────────────────────────
set local role anon;
select tests.expect_error($$select public.submit_issue_report('ab', 'long enough description', 'bug', 'low', null, null, '{}'::jsonb)$$, 'VALIDATION');
select tests.expect_error($$select public.submit_issue_report('Valid title', 'x', 'bug', 'low', null, null, '{}'::jsonb)$$, 'VALIDATION');
select tests.expect_error($$select public.submit_issue_report('Valid title', 'long enough description', 'nonsense', 'low', null, null, '{}'::jsonb)$$, 'VALIDATION');
select tests.expect_error($$select public.submit_issue_report('Valid title', 'long enough description', 'bug', 'apocalyptic', null, null, '{}'::jsonb)$$, 'VALIDATION');
select tests.expect_error($$select public.submit_issue_report('Valid title', 'long enough description', 'bug', 'low', null, null, '[]'::jsonb)$$, 'VALIDATION');
select tests.expect_error($$select public.submit_issue_report('Valid title', 'long enough description', 'bug', 'low', null, null, jsonb_build_object('blob', repeat('x', 9000)))$$, 'VALIDATION');
reset role;

-- ───────────────────────────── DB-26: signed-in student submission ─────────────────────────────
set local role authenticated;
select set_config('request.jwt.claim.sub', 'a2000000-0000-0000-0000-000000000004', false);
select tests.assert_true(
  (public.submit_issue_report(
    'My exit request is missing', 'Submitted an exit request but it is not listed in history.', 'data', 'medium',
    '/student/history', 'student-agent', '{}'::jsonb
  ) ->> 'reporterProfileId') = 'a2000000-0000-0000-0000-000000000004',
  'signed-in submission captures reporter profile');
select tests.assert_true(
  (public.submit_issue_report(
    'Second student view issue', 'Warden list shows the wrong room number for me.', 'data', 'low',
    '/student', null, '{}'::jsonb
  ) ->> 'reporterEmail') = 'student@issues.test',
  'signed-in submission captures reporter email');
reset role;

do $$
declare
  v_row public.issue_reports;
begin
  select * into v_row from public.issue_reports where title = 'My exit request is missing';
  if v_row.reporter_profile_id is distinct from 'a2000000-0000-0000-0000-000000000004'::uuid
     or v_row.reporter_role <> 'student' or v_row.reporter_email <> 'student@issues.test' then
    raise exception 'ASSERT FAILED: signed-in report attribution is wrong';
  end if;
end $$;

-- ───────────────────────────── DB-26: list/triage restricted to owner ─────────────────────────────
set local role authenticated;

select set_config('request.jwt.claim.sub', 'a2000000-0000-0000-0000-000000000002', false); -- warden
select tests.expect_error($$select public.owner_list_issue_reports(null)$$, 'FORBIDDEN');
select tests.expect_error($$select public.owner_update_issue_report(gen_random_uuid(), 'triaged', 'no')$$, 'FORBIDDEN');

select set_config('request.jwt.claim.sub', 'a2000000-0000-0000-0000-000000000003', false); -- monitor
select tests.expect_error($$select public.owner_list_issue_reports(null)$$, 'FORBIDDEN');
select tests.expect_error($$select public.owner_update_issue_report(gen_random_uuid(), 'triaged', 'no')$$, 'FORBIDDEN');

select set_config('request.jwt.claim.sub', 'a2000000-0000-0000-0000-000000000004', false); -- student
select tests.expect_error($$select public.owner_list_issue_reports(null)$$, 'FORBIDDEN');

-- owner can list everything and filter by status
select set_config('request.jwt.claim.sub', 'a2000000-0000-0000-0000-000000000001', false); -- owner
do $$
declare
  v_all jsonb;
  v_open jsonb;
  v_triaged jsonb;
  v_id uuid;
  v_updated jsonb;
  v_resolved jsonb;
  v_report jsonb;
begin
  v_all := public.owner_list_issue_reports(null);
  if jsonb_array_length(v_all) <> 4 then
    raise exception 'ASSERT FAILED: owner should see 4 reports, got %', jsonb_array_length(v_all);
  end if;
  v_open := public.owner_list_issue_reports('open');
  if jsonb_array_length(v_open) <> 4 then
    raise exception 'ASSERT FAILED: expected 4 open reports, got %', jsonb_array_length(v_open);
  end if;
  if (v_all -> 0 ->> 'reference') not like 'HOS-%' then
    raise exception 'ASSERT FAILED: list items are missing their reference';
  end if;

  select (r ->> 'id')::uuid into v_id
    from jsonb_array_elements(v_all) r
   where r ->> 'title' = 'Login page crashes';

  v_updated := public.owner_update_issue_report(v_id, 'triaged', 'Reproduced on mobile Safari');
  if v_updated ->> 'status' <> 'triaged' or v_updated ->> 'resolutionNote' <> 'Reproduced on mobile Safari' then
    raise exception 'ASSERT FAILED: triage update did not persist: %', v_updated;
  end if;
  if v_updated ->> 'resolvedAt' is not null then
    raise exception 'ASSERT FAILED: triaged report should not have resolvedAt';
  end if;

  v_triaged := public.owner_list_issue_reports('triaged');
  if jsonb_array_length(v_triaged) <> 1 then
    raise exception 'ASSERT FAILED: expected 1 triaged report, got %', jsonb_array_length(v_triaged);
  end if;

  v_resolved := public.owner_update_issue_report(v_id, 'resolved', 'Fixed the session refresh path');
  if v_resolved ->> 'status' <> 'resolved' or v_resolved ->> 'resolvedAt' is null then
    raise exception 'ASSERT FAILED: resolving must stamp resolvedAt: %', v_resolved;
  end if;
  if v_resolved ->> 'reporterEmail' is not null then
    raise exception 'ASSERT FAILED: anonymous report should not gain a reporter email after triage';
  end if;

  v_report := public.owner_update_issue_report(v_id, 'open', '');
  if v_report ->> 'status' <> 'open' or v_report ->> 'resolvedAt' is not null then
    raise exception 'ASSERT FAILED: reopening must clear resolvedAt';
  end if;
  if v_report ->> 'resolutionNote' is not null then
    raise exception 'ASSERT FAILED: empty note should clear resolutionNote';
  end if;
end $$;

-- owner cannot set unknown statuses / unknown report ids
select tests.expect_error(
  $$select public.owner_update_issue_report((public.owner_list_issue_reports(null) -> 0 ->> 'id')::uuid, 'ignored', 'x')$$, 'VALIDATION');
select tests.expect_error(
  $$select public.owner_update_issue_report('00000000-0000-0000-0000-000000000000', 'triaged', 'x')$$, 'NOT_FOUND');
reset role;

-- triage audit entry is written and the resolved note is readable
do $$
declare
  v_id uuid;
begin
  select id into v_id from public.issue_reports where title = 'Login page crashes';
  if (select count(*) from public.administrative_audit_logs
       where action = 'issue_report.update' and entity_id = v_id::text) < 3 then
    raise exception 'ASSERT FAILED: issue triage updates were not audited';
  end if;
  if not exists (
    select 1 from public.administrative_audit_logs
     where action = 'issue_report.update' and entity_id = v_id::text
       and metadata ->> 'status' = 'triaged'
  ) then
    raise exception 'ASSERT FAILED: audit metadata missing triage status';
  end if;
end $$;

-- ───────────────────────────── DB-26: direct table mutation still impossible ─────────────────────────────
set local role authenticated;
select set_config('request.jwt.claim.sub', 'a2000000-0000-0000-0000-000000000001', false);
select tests.expect_error($$select count(*) from public.issue_reports$$, '');
select tests.expect_error($$update public.issue_reports set status = 'closed'$$, '');
reset role;

rollback;
\echo 'PASS 09_issue_reports.sql (DB-26 issue submissions, validation, owner triage, audit, privileges)'

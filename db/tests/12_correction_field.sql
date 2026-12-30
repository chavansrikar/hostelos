-- 12_correction_field.sql — DB-28: optional clear correction/clarification on
-- issue, suggestion and feedback reports. Submitters can add a correction
-- (max 2000 chars, trimmed, blank -> null); owner list exposes it; validation
-- rejects oversized values; direct table writes remain impossible.
\set ON_ERROR_STOP on
begin;

-- ───────────────────────────── fixtures (as postgres) ─────────────────────────────
insert into public.profiles (id, role, full_name, email, status) values
  ('a4000000-0000-0000-0000-000000000001', 'super_admin', 'Owner Correction', 'owner@correction.test', 'active'),
  ('a4000000-0000-0000-0000-000000000002', 'student', 'Student Correction', 'student@correction.test', 'active');

-- ───────────────────────────── DB-28: schema + privileges ─────────────────────────────
do $$
begin
  if not exists (
    select 1 from information_schema.columns
     where table_schema = 'public' and table_name = 'issue_reports' and column_name = 'correction'
  ) then
    raise exception 'ASSERT FAILED: issue_reports.correction column missing';
  end if;
  if not has_function_privilege('anon', 'public.submit_issue_report(text, text, text, text, text, text, jsonb, text, text, jsonb)', 'EXECUTE') then
    raise exception 'ASSERT FAILED: anon cannot execute 9-arg submit_issue_report';
  end if;
  if not has_function_privilege('authenticated', 'public.submit_issue_report(text, text, text, text, text, text, jsonb, text, text, jsonb)', 'EXECUTE') then
    raise exception 'ASSERT FAILED: authenticated cannot execute 9-arg submit_issue_report';
  end if;
  if has_table_privilege('anon', 'public.issue_reports', 'UPDATE') then
    raise exception 'ASSERT FAILED: anon can UPDATE issue_reports directly';
  end if;
  if has_table_privilege('authenticated', 'public.issue_reports', 'UPDATE') then
    raise exception 'ASSERT FAILED: authenticated can UPDATE issue_reports directly';
  end if;
end $$;

-- ───────────────────────────── DB-28: correction submitted + trimmed ─────────────────────────────
set local role anon;
with submitted as (
  select public.submit_issue_report(
    'Correction example',
    'The page said the request failed but it was only slow.',
    'bug', 'low', '/student', 'anon-agent', '{}'::jsonb, 'issue',
    '  Correction: the request actually succeeded after a reload.  '
  ) as j
)
select tests.assert_true(
  (select (j ->> 'correction') = 'Correction: the request actually succeeded after a reload.'
     from submitted),
  'submit returns the trimmed correction field');

-- Blank correction becomes null.
with submitted as (
  select public.submit_issue_report(
    'Blank correction example',
    'Long enough description for a report without a correction.',
    'bug', 'low', null, null, '{}'::jsonb, 'issue', '   '
  ) as j
)
select tests.assert_true(
  (select (j ->> 'correction') is null from submitted),
  'blank correction is stored as null');

-- Legacy 8-argument call still works and leaves correction null.
with submitted as (
  select public.submit_issue_report(
    'Legacy 8 arg example',
    'Long enough description for an 8-argument submission.',
    'feature', 'low', null, null, '{}'::jsonb, 'suggestion'
  ) as j
)
select tests.assert_true(
  (select (j ->> 'correction') is null and (j ->> 'kind') = 'suggestion' from submitted),
  '8-argument call defaults correction to null');

-- Oversized correction is rejected.
select tests.expect_error(
  $$select public.submit_issue_report(
      'Too long correction', 'Long enough description for validation.',
      'bug', 'low', null, null, '{}'::jsonb, 'issue', repeat('x', 2001))$$,
  'VALIDATION');
reset role;

-- ───────────────────────────── DB-28: stored state + owner view ─────────────────────────────
set local role authenticated;
select set_config('request.jwt.claim.sub', 'a4000000-0000-0000-0000-000000000002', false); -- student
select tests.assert_true(
  (public.submit_issue_report(
    'Student feedback with correction',
    'The warden screen was confusing until I found the help button.',
    'experience', 'low', '/student', 'student-agent', '{}'::jsonb, 'feedback',
    'Clarification: the help button is in the top bar, not the menu.'
  ) ->> 'correction') = 'Clarification: the help button is in the top bar, not the menu.',
  'signed-in student correction is captured');
reset role;

do $$
declare
  v_row public.issue_reports;
  v_count int;
begin
  select count(*) into v_count from public.issue_reports;
  if v_count <> 4 then
    raise exception 'ASSERT FAILED: expected 4 issue_reports rows, got %', v_count;
  end if;

  select * into v_row from public.issue_reports where title = 'Correction example';
  if v_row.correction is distinct from 'Correction: the request actually succeeded after a reload.' then
    raise exception 'ASSERT FAILED: correction not persisted: %', v_row.correction;
  end if;

  select * into v_row from public.issue_reports where title = 'Student feedback with correction';
  if v_row.correction is distinct from 'Clarification: the help button is in the top bar, not the menu.'
     or v_row.kind <> 'feedback' then
    raise exception 'ASSERT FAILED: feedback correction wrong: %', row_to_json(v_row);
  end if;
end $$;

set local role authenticated;
select set_config('request.jwt.claim.sub', 'a4000000-0000-0000-0000-000000000001', false); -- owner
do $$
declare
  v_list jsonb;
  v_corr text;
begin
  v_list := public.owner_list_issue_reports(null, null);
  if jsonb_array_length(v_list) <> 4 then
    raise exception 'ASSERT FAILED: owner should see 4 reports, got %', jsonb_array_length(v_list);
  end if;
  select e ->> 'correction' into v_corr
    from jsonb_array_elements(v_list) e
   where e ->> 'title' = 'Correction example';
  if v_corr is distinct from 'Correction: the request actually succeeded after a reload.' then
    raise exception 'ASSERT FAILED: owner list missing correction: %', v_corr;
  end if;
  if not exists (
    select 1 from jsonb_array_elements(v_list) e
     where e ->> 'title' = 'Blank correction example' and (e ->> 'correction') is null
  ) then
    raise exception 'ASSERT FAILED: blank correction should surface as null in owner list';
  end if;
end $$;
reset role;

-- Direct mutation of the correction column stays impossible.
set local role authenticated;
select set_config('request.jwt.claim.sub', 'a4000000-0000-0000-0000-000000000001', false);
select tests.expect_error($$update public.issue_reports set correction = 'tampered'$$, '');
reset role;

rollback;
\echo 'PASS 12_correction_field.sql (DB-28 optional correction field submit, validation, persistence, owner view)'

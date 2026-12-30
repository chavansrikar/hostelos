-- 17_issue_screenshots_followups.sql — DB-30: issue screenshots + annotations,
-- public status lookup, post-resolution reporter follow-ups, and owner-only
-- screenshot deletion gated on resolution.
\set ON_ERROR_STOP on
begin;

-- ───────────────────────────── fixtures ─────────────────────────────
insert into public.profiles (id, role, full_name, email, status) values
  ('a5000000-0000-0000-0000-000000000001', 'super_admin', 'Owner Screenshot', 'owner@screenshot.test', 'active'),
  ('a5000000-0000-0000-0000-000000000002', 'student', 'Student Screenshot', 'student@screenshot.test', 'active'),
  ('a5000000-0000-0000-0000-000000000003', 'warden', 'Warden Screenshot', 'warden@screenshot.test', 'active');

-- ───────────────────────────── schema + privileges ─────────────────────────────
do $$
begin
  if not exists (select 1 from pg_tables where schemaname = 'public' and tablename = 'issue_report_screenshots') then
    raise exception 'ASSERT FAILED: issue_report_screenshots table missing';
  end if;
  if not exists (select 1 from pg_tables where schemaname = 'public' and tablename = 'issue_report_followups') then
    raise exception 'ASSERT FAILED: issue_report_followups table missing';
  end if;
  if not (select relrowsecurity from pg_class where oid = 'public.issue_report_screenshots'::regclass) then
    raise exception 'ASSERT FAILED: issue_report_screenshots RLS not enabled';
  end if;
  if not (select relrowsecurity from pg_class where oid = 'public.issue_report_followups'::regclass) then
    raise exception 'ASSERT FAILED: issue_report_followups RLS not enabled';
  end if;

  -- tables are never directly reachable by API roles
  if has_table_privilege('anon', 'public.issue_report_screenshots', 'SELECT')
     or has_table_privilege('authenticated', 'public.issue_report_screenshots', 'SELECT')
     or has_table_privilege('anon', 'public.issue_report_screenshots', 'INSERT')
     or has_table_privilege('authenticated', 'public.issue_report_screenshots', 'INSERT')
     or has_table_privilege('authenticated', 'public.issue_report_screenshots', 'DELETE') then
    raise exception 'ASSERT FAILED: issue_report_screenshots has direct grants';
  end if;
  if has_table_privilege('anon', 'public.issue_report_followups', 'SELECT')
     or has_table_privilege('authenticated', 'public.issue_report_followups', 'SELECT')
     or has_table_privilege('anon', 'public.issue_report_followups', 'INSERT')
     or has_table_privilege('authenticated', 'public.issue_report_followups', 'INSERT')
     or has_table_privilege('authenticated', 'public.issue_report_followups', 'UPDATE') then
    raise exception 'ASSERT FAILED: issue_report_followups has direct grants';
  end if;

  -- 10-arg submit replaces the 9-arg variant (older arities must be gone)
  if not has_function_privilege('anon', 'public.submit_issue_report(text, text, text, text, text, text, jsonb, text, text, jsonb)', 'EXECUTE') then
    raise exception 'ASSERT FAILED: anon cannot execute 10-arg submit_issue_report';
  end if;
  if not has_function_privilege('authenticated', 'public.submit_issue_report(text, text, text, text, text, text, jsonb, text, text, jsonb)', 'EXECUTE') then
    raise exception 'ASSERT FAILED: authenticated cannot execute 10-arg submit_issue_report';
  end if;
  if to_regprocedure('public.submit_issue_report(text,text,text,text,text,text,jsonb,text,text)') is not null then
    raise exception 'ASSERT FAILED: legacy 9-arg submit_issue_report still exists';
  end if;
  if to_regprocedure('public.submit_issue_report(text,text,text,text,text,text,jsonb,text)') is not null then
    raise exception 'ASSERT FAILED: legacy 8-arg submit_issue_report still exists';
  end if;

  -- status lookup + follow-up: public (anon + authenticated)
  if not has_function_privilege('anon', 'public.get_issue_report_status(text)', 'EXECUTE') then
    raise exception 'ASSERT FAILED: anon cannot execute get_issue_report_status';
  end if;
  if not has_function_privilege('authenticated', 'public.get_issue_report_status(text)', 'EXECUTE') then
    raise exception 'ASSERT FAILED: authenticated cannot execute get_issue_report_status';
  end if;
  if not has_function_privilege('anon', 'public.add_issue_followup(text, text, text)', 'EXECUTE') then
    raise exception 'ASSERT FAILED: anon cannot execute add_issue_followup';
  end if;
  if not has_function_privilege('authenticated', 'public.add_issue_followup(text, text, text)', 'EXECUTE') then
    raise exception 'ASSERT FAILED: authenticated cannot execute add_issue_followup';
  end if;

  -- screenshot deletion: authenticated only (RPC enforces super_admin)
  if has_function_privilege('anon', 'public.owner_delete_issue_screenshot(uuid)', 'EXECUTE') then
    raise exception 'ASSERT FAILED: anon can execute owner_delete_issue_screenshot';
  end if;
  if not has_function_privilege('authenticated', 'public.owner_delete_issue_screenshot(uuid)', 'EXECUTE') then
    raise exception 'ASSERT FAILED: authenticated cannot execute owner_delete_issue_screenshot';
  end if;
end $$;

set local role authenticated;
select tests.expect_error($$select count(*) from public.issue_report_screenshots$$, '');
select tests.expect_error($$select count(*) from public.issue_report_followups$$, '');
select tests.expect_error($$insert into public.issue_report_followups (issue_id, kind, body) values (gen_random_uuid(), 'feedback', 'nope')$$, '');
reset role;

-- ───────────────────────────── submit with screenshot (anon) ─────────────────────────────
set local role anon;
select tests.assert_true(
  (public.submit_issue_report(
    'Submit button hidden behind footer', 'On a 360px screen the report submit button is covered by the footer.',
    'bug', 'high', '/report', 'test-agent/2.0', '{"viewport":"360x640"}'::jsonb, 'issue', 'Only on the report page.',
    jsonb_build_object(
      'imageData', 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAusB9Wl2nWQAAAAASUVORK5CYII=',
      'width', 640,
      'height', 480,
      'annotations', jsonb_build_array(
        jsonb_build_object('id', 'a1', 'kind', 'pin', 'x', 0.5, 'y', 0.25),
        jsonb_build_object('id', 'a2', 'kind', 'arrow', 'x', 0.1, 'y', 0.2, 'x2', 0.8, 'y2', 0.6),
        jsonb_build_object('id', 'a3', 'kind', 'circle', 'x', 0.2, 'y', 0.2, 'x2', 0.6, 'y2', 0.7),
        jsonb_build_object('id', 'a4', 'kind', 'comment', 'x', 0.3, 'y', 0.4, 'text', 'Footer overlaps the button')
      )
    )
  ) -> 'screenshot' ->> 'width')::int = 640,
  'submit with screenshot returns the stored screenshot width');
select tests.assert_true(
  jsonb_array_length(
    (public.submit_issue_report(
      'Second report without screenshot', 'No screenshot attached to this report at all.',
      'bug', 'low', null, null, '{}'::jsonb, 'issue', null, null
    )) -> 'followups'
  ) = 0,
  'submit without screenshot returns empty followups');
reset role;

do $$
declare
  v_first public.issue_reports;
  v_second public.issue_reports;
  v_shot public.issue_report_screenshots;
  v_ref text;
begin
  select * into v_first from public.issue_reports where title = 'Submit button hidden behind footer';
  select * into v_second from public.issue_reports where title = 'Second report without screenshot';
  if v_first.id is null or v_second.id is null then
    raise exception 'ASSERT FAILED: expected two reports after anonymous submits';
  end if;
  select * into v_shot from public.issue_report_screenshots where issue_id = v_first.id;
  if v_shot.issue_id is null or v_shot.width <> 640 or v_shot.height <> 480 then
    raise exception 'ASSERT FAILED: screenshot row not stored correctly';
  end if;
  if jsonb_array_length(v_shot.annotations) <> 4 or v_shot.annotations -> 3 ->> 'text' <> 'Footer overlaps the button' then
    raise exception 'ASSERT FAILED: annotations not stored: %', v_shot.annotations;
  end if;
  if exists (select 1 from public.issue_report_screenshots where issue_id = v_second.id) then
    raise exception 'ASSERT FAILED: report without screenshot should have no screenshot row';
  end if;
  if v_first.correction <> 'Only on the report page.' then
    raise exception 'ASSERT FAILED: correction not persisted with screenshot submit';
  end if;
end $$;

-- ───────────────────────────── screenshot validation ─────────────────────────────
set local role anon;

select tests.expect_error($$select public.submit_issue_report('Valid title', 'Long enough description', 'bug', 'low', null, null, '{}'::jsonb, 'issue', null, '[]'::jsonb)$$, 'VALIDATION');
select tests.expect_error($$select public.submit_issue_report('Valid title', 'Long enough description', 'bug', 'low', null, null, '{}'::jsonb, 'issue', null, '{"imageData":"https://example.com/x.png","width":10,"height":10}'::jsonb)$$, 'VALIDATION');
select tests.expect_error($$select public.submit_issue_report('Valid title', 'Long enough description', 'bug', 'low', null, null, '{}'::jsonb, 'issue', null, '{"imageData":"data:image/gif;base64,AAAA","width":10,"height":10}'::jsonb)$$, 'VALIDATION');
select tests.expect_error($$select public.submit_issue_report('Valid title', 'Long enough description', 'bug', 'low', null, null, '{}'::jsonb, 'issue', null, jsonb_build_object('imageData', 'data:image/png;base64,' || repeat('A', 1400000), 'width', 10, 'height', 10))$$, 'VALIDATION');
select tests.expect_error($$select public.submit_issue_report('Valid title', 'Long enough description', 'bug', 'low', null, null, '{}'::jsonb, 'issue', null, '{"imageData":"data:image/jpeg;base64,AAAA","width":0,"height":10}'::jsonb)$$, 'VALIDATION');
select tests.expect_error($$select public.submit_issue_report('Valid title', 'Long enough description', 'bug', 'low', null, null, '{}'::jsonb, 'issue', null, '{"imageData":"data:image/webp;base64,AAAA","width":10,"height":20000}'::jsonb)$$, 'VALIDATION');
select tests.expect_error($$select public.submit_issue_report('Valid title', 'Long enough description', 'bug', 'low', null, null, '{}'::jsonb, 'issue', null, '{"imageData":"data:image/png;base64,AAAA","width":"wide","height":10}'::jsonb)$$, 'VALIDATION');
select tests.expect_error($$select public.submit_issue_report('Valid title', 'Long enough description', 'bug', 'low', null, null, '{}'::jsonb, 'issue', null, '{"imageData":"data:image/png;base64,AAAA","width":10,"height":10,"annotations":{"a":1}}'::jsonb)$$, 'VALIDATION');
select tests.expect_error($$select public.submit_issue_report('Valid title', 'Long enough description', 'bug', 'low', null, null, '{}'::jsonb, 'issue', null, jsonb_build_object('imageData', 'data:image/png;base64,AAAA', 'width', 10, 'height', 10, 'annotations', (select jsonb_agg(jsonb_build_object('id', 'a' || g, 'kind', 'pin', 'x', 0.1, 'y', 0.1)) from generate_series(1, 41) g)))$$, 'VALIDATION');
select tests.expect_error($$select public.submit_issue_report('Valid title', 'Long enough description', 'bug', 'low', null, null, '{}'::jsonb, 'issue', null, '{"imageData":"data:image/png;base64,AAAA","width":10,"height":10,"annotations":[{"id":"a1","kind":"star","x":0.1,"y":0.1}]}'::jsonb)$$, 'VALIDATION');
select tests.expect_error($$select public.submit_issue_report('Valid title', 'Long enough description', 'bug', 'low', null, null, '{}'::jsonb, 'issue', null, '{"imageData":"data:image/png;base64,AAAA","width":10,"height":10,"annotations":[{"id":"a1","kind":"pin","x":1.2,"y":0.1}]}'::jsonb)$$, 'VALIDATION');
select tests.expect_error($$select public.submit_issue_report('Valid title', 'Long enough description', 'bug', 'low', null, null, '{}'::jsonb, 'issue', null, '{"imageData":"data:image/png;base64,AAAA","width":10,"height":10,"annotations":[{"id":"a1","kind":"arrow","x":0.1,"y":0.1}]}'::jsonb)$$, 'VALIDATION');
select tests.expect_error($$select public.submit_issue_report('Valid title', 'Long enough description', 'bug', 'low', null, null, '{}'::jsonb, 'issue', null, '{"imageData":"data:image/png;base64,AAAA","width":10,"height":10,"annotations":[{"id":"a1","kind":"comment","x":0.1,"y":0.1,"text":"   "}]}'::jsonb)$$, 'VALIDATION');

-- ───────────────────────────── public status lookup ─────────────────────────────
reset role;

do $$
declare
  v_ref text;
begin
  v_ref := 'HOS-' || upper(substr(replace((select id::text from public.issue_reports where title = 'Submit button hidden behind footer'), '-', ''), 1, 8));
  perform set_config('test.first_ref', v_ref, true);

  if (public.get_issue_report_status(v_ref) ->> 'status') <> 'open' then
    raise exception 'ASSERT FAILED: new report should be open';
  end if;
  if (public.get_issue_report_status(v_ref) -> 'screenshot' ->> 'width')::int <> 640 then
    raise exception 'ASSERT FAILED: status lookup should include screenshot';
  end if;
  if jsonb_array_length(public.get_issue_report_status(v_ref) -> 'followups') <> 0 then
    raise exception 'ASSERT FAILED: status lookup should start with no follow-ups';
  end if;
  -- public-safe projection only
  if (public.get_issue_report_status(v_ref) ? 'reporterEmail')
     or (public.get_issue_report_status(v_ref) ? 'reporterProfileId')
     or (public.get_issue_report_status(v_ref) ? 'reporterName')
     or (public.get_issue_report_status(v_ref) ? 'diagnostics')
     or (public.get_issue_report_status(v_ref) ? 'userAgent') then
    raise exception 'ASSERT FAILED: status lookup leaks private fields: %', public.get_issue_report_status(v_ref);
  end if;
  if lower(public.get_issue_report_status(lower(v_ref)) ->> 'reference') <> lower(v_ref) then
    raise exception 'ASSERT FAILED: status lookup should be case-insensitive';
  end if;
end $$;

set local role anon;
select tests.expect_error($$select public.get_issue_report_status('not-a-ref')$$, 'VALIDATION');
select tests.expect_error($$select public.get_issue_report_status('HOS-00000000')$$, 'NOT_FOUND');

-- ───────────────────────────── follow-up blocked before resolution ─────────────────────────────
select tests.expect_error(
  $$select public.add_issue_followup(current_setting('test.first_ref'), 'feedback', 'The fix works for me now.')$$,
  'INVALID_TRANSITION');
select tests.expect_error($$select public.add_issue_followup('bad-ref', 'feedback', 'The fix works for me now.')$$, 'VALIDATION');
select tests.expect_error($$select public.add_issue_followup(current_setting('test.first_ref'), 'complaint', 'The fix works for me now.')$$, 'VALIDATION');
select tests.expect_error($$select public.add_issue_followup(current_setting('test.first_ref'), 'feedback', 'ok')$$, 'VALIDATION');
select tests.expect_error($$select public.add_issue_followup(current_setting('test.first_ref'), 'feedback', repeat('x', 1201))$$, 'VALIDATION');
reset role;

-- ───────────────────────────── owner resolves ─────────────────────────────
do $$
declare
  v_ref text := current_setting('test.first_ref');
  v_id uuid;
  v_updated jsonb;
begin
  select id into v_id from public.issue_reports where ('HOS-' || upper(substr(replace(id::text, '-', ''), 1, 8))) = v_ref;
  perform set_config('test.first_id', v_id::text, true);
  perform set_config('request.jwt.claim.sub', 'a5000000-0000-0000-0000-000000000001', true);
  v_updated := public.owner_update_issue_report(v_id, 'resolved', 'Footer padding fixed; screenshot no longer needed.');
  if v_updated ->> 'status' <> 'resolved' then
    raise exception 'ASSERT FAILED: owner could not resolve the report';
  end if;
  if v_updated -> 'screenshot' ->> 'height' <> '480' then
    raise exception 'ASSERT FAILED: owner update should return the screenshot';
  end if;
  perform set_config('request.jwt.claim.sub', '', true);
end $$;

-- ───────────────────────────── follow-ups after resolution ─────────────────────────────
set local role anon;
select tests.assert_true(
  (public.add_issue_followup(current_setting('test.first_ref'), 'feedback', 'Works on my phone now, thank you!') ->> 'authorProfileId') is null,
  'anonymous follow-up has no author profile');
reset role;

set local role authenticated;
select set_config('request.jwt.claim.sub', 'a5000000-0000-0000-0000-000000000002', false);
select tests.assert_true(
  (public.add_issue_followup(current_setting('test.first_ref'), 'suggestion', 'Please add the same padding fix to the feedback form.') ->> 'authorName') = 'Student Screenshot',
  'signed-in follow-up records the author name');
select tests.assert_true(
  (public.add_issue_followup(current_setting('test.first_ref'), 'feedback', 'Verified on Android Chrome.') ->> 'authorRole') = 'student',
  'signed-in follow-up records the author role');
reset role;

do $$
declare
  v_status jsonb;
  v_followups jsonb;
  v_ref text := current_setting('test.first_ref');
begin
  v_status := public.get_issue_report_status(v_ref);
  v_followups := v_status -> 'followups';
  if v_status ->> 'status' <> 'resolved' or v_status ->> 'resolutionNote' <> 'Footer padding fixed; screenshot no longer needed.' then
    raise exception 'ASSERT FAILED: status lookup should reflect resolution: %', v_status;
  end if;
  if v_status ->> 'resolvedAt' is null then
    raise exception 'ASSERT FAILED: resolved report should expose resolvedAt';
  end if;
  if jsonb_array_length(v_followups) <> 3 then
    raise exception 'ASSERT FAILED: expected 3 follow-ups, got %', jsonb_array_length(v_followups);
  end if;
  if v_followups -> 0 ->> 'kind' <> 'feedback' or v_followups -> 0 ->> 'authorProfileId' is not null then
    raise exception 'ASSERT FAILED: first follow-up should be anonymous feedback: %', v_followups -> 0;
  end if;
  if v_followups -> 1 ->> 'kind' <> 'suggestion' or v_followups -> 1 ->> 'authorName' <> 'Student Screenshot' then
    raise exception 'ASSERT FAILED: second follow-up should be the student suggestion: %', v_followups -> 1;
  end if;
  if (select count(*) from public.issue_report_followups where issue_id = current_setting('test.first_id')::uuid) <> 3 then
    raise exception 'ASSERT FAILED: follow-up rows not persisted';
  end if;
end $$;

-- ───────────────────────────── owner-only screenshot deletion ─────────────────────────────
set local role anon;
select tests.expect_error(
  $$select public.owner_delete_issue_screenshot(current_setting('test.first_id')::uuid)$$, '');
reset role;

set local role authenticated;
select set_config('request.jwt.claim.sub', 'a5000000-0000-0000-0000-000000000003', false); -- warden
select tests.expect_error(
  $$select public.owner_delete_issue_screenshot(current_setting('test.first_id')::uuid)$$, 'FORBIDDEN');
select set_config('request.jwt.claim.sub', 'a5000000-0000-0000-0000-000000000002', false); -- student
select tests.expect_error(
  $$select public.owner_delete_issue_screenshot(current_setting('test.first_id')::uuid)$$, 'FORBIDDEN');
reset role;

-- An open report with a screenshot cannot have its screenshot deleted yet.
set local role anon;
select tests.assert_true(
  (public.submit_issue_report(
    'Open report with screenshot', 'This report stays open to test the deletion gate.',
    'bug', 'medium', null, null, '{}'::jsonb, 'issue', null,
    '{"imageData":"data:image/png;base64,AAAA","width":20,"height":20,"annotations":[]}'::jsonb
  ) ->> 'reference') like 'HOS-%',
  'open report with screenshot submitted');
reset role;

do $$
declare
  v_open_id uuid;
  v_owner_id uuid := 'a5000000-0000-0000-0000-000000000001';
  v_ref text := current_setting('test.first_ref');
  v_result jsonb;
begin
  select id into v_open_id from public.issue_reports where title = 'Open report with screenshot';
  perform set_config('test.open_id', v_open_id::text, true);
  perform set_config('request.jwt.claim.sub', v_owner_id::text, false);

  -- open status gate
  begin
    perform public.owner_delete_issue_screenshot(v_open_id);
    raise exception 'ASSERT FAILED: screenshot deletion should be blocked while report is open';
  exception when others then
    if sqlerrm not like 'INVALID_TRANSITION%' then
      raise exception 'ASSERT FAILED: unexpected error (%) deleting screenshot of open report', sqlerrm;
    end if;
  end;

  -- resolved report: owner deletes the screenshot and gets the updated report back
  v_result := public.owner_delete_issue_screenshot(current_setting('test.first_id')::uuid);
  if v_result ->> 'reference' <> v_ref then
    raise exception 'ASSERT FAILED: delete should return the updated report: %', v_result;
  end if;
  if v_result -> 'screenshot' is not null and v_result -> 'screenshot' <> 'null'::jsonb then
    raise exception 'ASSERT FAILED: screenshot should be null after deletion: %', v_result -> 'screenshot';
  end if;
  if jsonb_array_length(v_result -> 'followups') <> 3 then
    raise exception 'ASSERT FAILED: deleting the screenshot must not touch follow-ups';
  end if;
  if exists (select 1 from public.issue_report_screenshots where issue_id = current_setting('test.first_id')::uuid) then
    raise exception 'ASSERT FAILED: screenshot row still exists after deletion';
  end if;
  if (public.get_issue_report_status(v_ref) -> 'screenshot') is not null
     and (public.get_issue_report_status(v_ref) -> 'screenshot') <> 'null'::jsonb then
    raise exception 'ASSERT FAILED: status lookup still shows a deleted screenshot';
  end if;
  if not exists (
    select 1 from public.administrative_audit_logs
     where action = 'issue_report.delete_screenshot'
       and entity_type = 'issue_report'
       and entity_id = current_setting('test.first_id')
       and metadata ->> 'reference' = v_ref
  ) then
    raise exception 'ASSERT FAILED: screenshot deletion was not audited';
  end if;

  -- second delete / unknown issue
  begin
    perform public.owner_delete_issue_screenshot(current_setting('test.first_id')::uuid);
    raise exception 'ASSERT FAILED: deleting a missing screenshot should fail';
  exception when others then
    if sqlerrm not like 'NOT_FOUND%' then
      raise exception 'ASSERT FAILED: unexpected error (%) deleting missing screenshot', sqlerrm;
    end if;
  end;
  begin
    perform public.owner_delete_issue_screenshot('00000000-0000-0000-0000-000000000000');
    raise exception 'ASSERT FAILED: deleting for a missing report should fail';
  exception when others then
    if sqlerrm not like 'NOT_FOUND%' then
      raise exception 'ASSERT FAILED: unexpected error (%) deleting screenshot for missing report', sqlerrm;
    end if;
  end;

  -- owner list exposes screenshot + follow-ups
  declare
    v_list jsonb;
    v_resolved jsonb;
    v_open jsonb;
  begin
    v_list := public.owner_list_issue_reports(null, null);
    select value into v_resolved from jsonb_array_elements(v_list) where value ->> 'reference' = v_ref;
    if v_resolved is null then
      raise exception 'ASSERT FAILED: owner list missing resolved report';
    end if;
    if jsonb_array_length(v_resolved -> 'followups') <> 3 then
      raise exception 'ASSERT FAILED: owner list follow-ups missing';
    end if;
    if v_resolved -> 'screenshot' is not null and v_resolved -> 'screenshot' <> 'null'::jsonb then
      raise exception 'ASSERT FAILED: owner list should reflect deleted screenshot';
    end if;

    select value into v_open from jsonb_array_elements(v_list) where value ->> 'id' = current_setting('test.open_id');
    if v_open -> 'screenshot' ->> 'width' <> '20' then
      raise exception 'ASSERT FAILED: owner list missing open report screenshot';
    end if;
    if jsonb_array_length(v_open -> 'followups') <> 0 then
      raise exception 'ASSERT FAILED: open report should have no follow-ups';
    end if;
  end;
  perform set_config('request.jwt.claim.sub', '', false);
end $$;

reset role;

-- ───────────────────────────── closed reports also unlock follow-ups + deletion ─────────────────────────────
do $$
declare
  v_open_id uuid := current_setting('test.open_id')::uuid;
  v_followup jsonb;
begin
  perform set_config('request.jwt.claim.sub', 'a5000000-0000-0000-0000-000000000001', false);
  perform public.owner_update_issue_report(v_open_id, 'closed', 'Closing as duplicate.');
  v_followup := public.add_issue_followup(
    'HOS-' || upper(substr(replace(v_open_id::text, '-', ''), 1, 8)),
    'suggestion',
    'A duplicate is fine, thanks for explaining.'
  );
  if v_followup ->> 'kind' <> 'suggestion' then
    raise exception 'ASSERT FAILED: closed reports should accept follow-ups';
  end if;
  if public.owner_delete_issue_screenshot(v_open_id) -> 'screenshot' <> 'null'::jsonb then
    raise exception 'ASSERT FAILED: closed reports should allow screenshot deletion';
  end if;
end $$;

rollback;
\echo 'PASS 17_issue_screenshots_followups.sql (DB-30 screenshots, annotations, public status, follow-ups, gated deletion)'

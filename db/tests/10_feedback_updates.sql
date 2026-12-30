-- 10_feedback_updates.sql — DB-27: kind-aware feedback + owner site updates.
-- Anyone can submit issue/suggestion/feedback with kind-specific categories;
-- only the owner (super_admin) can filter issue reports by kind and manage
-- site updates; public reads only published site updates; direct table access
-- is denied to anon/authenticated; site update writes are audited.
\set ON_ERROR_STOP on
begin;

-- ───────────────────────────── fixtures (as postgres) ─────────────────────────────
insert into public.profiles (id, role, full_name, email, status) values
  ('a3000000-0000-0000-0000-000000000001', 'super_admin', 'Owner Feedback', 'owner@feedback.test', 'active'),
  ('a3000000-0000-0000-0000-000000000002', 'warden', 'Warden Feedback', 'warden@feedback.test', 'active'),
  ('a3000000-0000-0000-0000-000000000003', 'monitor', 'Monitor Feedback', 'monitor@feedback.test', 'active'),
  ('a3000000-0000-0000-0000-000000000004', 'student', 'Student Feedback', 'student@feedback.test', 'active');

-- ───────────────────────────── DB-27: privileges + RLS backstop ─────────────────────────────
select tests.assert_true(
  (select relrowsecurity from pg_class where oid = 'public.site_updates'::regclass),
  'site_updates has row level security enabled');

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
  if to_regprocedure('public.submit_issue_report(text,text,text,text,text,text,jsonb)') is not null then
    raise exception 'ASSERT FAILED: legacy 7-arg submit_issue_report still exists';
  end if;
  if to_regprocedure('public.owner_list_issue_reports(text)') is not null then
    raise exception 'ASSERT FAILED: legacy 1-arg owner_list_issue_reports still exists';
  end if;
  if not has_function_privilege('anon', 'public.list_published_site_updates()', 'EXECUTE') then
    raise exception 'ASSERT FAILED: anon cannot execute list_published_site_updates';
  end if;
  if not has_function_privilege('authenticated', 'public.list_published_site_updates()', 'EXECUTE') then
    raise exception 'ASSERT FAILED: authenticated cannot execute list_published_site_updates';
  end if;
  if has_function_privilege('anon', 'public.owner_list_issue_reports(text, text)', 'EXECUTE') then
    raise exception 'ASSERT FAILED: anon can execute owner_list_issue_reports';
  end if;
  if has_function_privilege('anon', 'public.owner_list_site_updates()', 'EXECUTE') then
    raise exception 'ASSERT FAILED: anon can execute owner_list_site_updates';
  end if;
  if has_function_privilege('anon', 'public.owner_save_site_update(uuid, text, text, text, text, uuid)', 'EXECUTE') then
    raise exception 'ASSERT FAILED: anon can execute owner_save_site_update';
  end if;
  if has_function_privilege('anon', 'public.owner_delete_site_update(uuid)', 'EXECUTE') then
    raise exception 'ASSERT FAILED: anon can execute owner_delete_site_update';
  end if;
  if has_table_privilege('anon', 'public.site_updates', 'SELECT') then
    raise exception 'ASSERT FAILED: anon can SELECT site_updates directly';
  end if;
  if has_table_privilege('authenticated', 'public.site_updates', 'SELECT') then
    raise exception 'ASSERT FAILED: authenticated can SELECT site_updates directly';
  end if;
  if has_table_privilege('anon', 'public.site_updates', 'INSERT') then
    raise exception 'ASSERT FAILED: anon can INSERT site_updates directly';
  end if;
  if has_table_privilege('authenticated', 'public.site_updates', 'INSERT') then
    raise exception 'ASSERT FAILED: authenticated can INSERT site_updates directly';
  end if;
  if has_table_privilege('authenticated', 'public.site_updates', 'UPDATE') then
    raise exception 'ASSERT FAILED: authenticated can UPDATE site_updates directly';
  end if;
  if has_table_privilege('authenticated', 'public.site_updates', 'DELETE') then
    raise exception 'ASSERT FAILED: authenticated can DELETE site_updates directly';
  end if;
end $$;

set local role anon;
select tests.assert_true(
  public.list_published_site_updates() = '[]'::jsonb,
  'anon can call list_published_site_updates before any publish');
select tests.expect_error($$select public.owner_list_issue_reports(null, null)$$, '');
select tests.expect_error($$select public.owner_list_site_updates()$$, '');
select tests.expect_error($$select public.owner_save_site_update(null, 'Valid title', 'Long enough body')$$, '');
select tests.expect_error($$select public.owner_delete_site_update(gen_random_uuid())$$, '');
select tests.expect_error($$select count(*) from public.site_updates$$, '');
select tests.expect_error($$insert into public.site_updates (title, body) values ('Direct write', 'Should not be allowed directly')$$, '');
reset role;

set local role authenticated;
select tests.assert_true(
  jsonb_typeof(public.list_published_site_updates()) = 'array',
  'authenticated can call list_published_site_updates');
select tests.expect_error($$select count(*) from public.site_updates$$, '');
select tests.expect_error($$insert into public.site_updates (title, body) values ('Direct write', 'Should not be allowed directly')$$, '');
select tests.expect_error($$update public.site_updates set status = 'published'$$, '');
select tests.expect_error($$delete from public.site_updates$$, '');
reset role;

-- ───────────────────────────── DB-27: owner RPCs enforce super_admin ─────────────────────────────
set local role authenticated;

select set_config('request.jwt.claim.sub', 'a3000000-0000-0000-0000-000000000002', false); -- warden
select tests.expect_error($$select public.owner_list_issue_reports(null, null)$$, 'FORBIDDEN');
select tests.expect_error($$select public.owner_list_site_updates()$$, 'FORBIDDEN');
select tests.expect_error($$select public.owner_save_site_update(null, 'Valid title', 'Long enough body')$$, 'FORBIDDEN');
select tests.expect_error($$select public.owner_delete_site_update(gen_random_uuid())$$, 'FORBIDDEN');

select set_config('request.jwt.claim.sub', 'a3000000-0000-0000-0000-000000000003', false); -- monitor
select tests.expect_error($$select public.owner_list_issue_reports(null, null)$$, 'FORBIDDEN');
select tests.expect_error($$select public.owner_list_site_updates()$$, 'FORBIDDEN');
select tests.expect_error($$select public.owner_save_site_update(null, 'Valid title', 'Long enough body')$$, 'FORBIDDEN');
select tests.expect_error($$select public.owner_delete_site_update(gen_random_uuid())$$, 'FORBIDDEN');

select set_config('request.jwt.claim.sub', 'a3000000-0000-0000-0000-000000000004', false); -- student
select tests.expect_error($$select public.owner_list_issue_reports(null, null)$$, 'FORBIDDEN');
select tests.expect_error($$select public.owner_list_site_updates()$$, 'FORBIDDEN');
select tests.expect_error($$select public.owner_save_site_update(null, 'Valid title', 'Long enough body')$$, 'FORBIDDEN');
select tests.expect_error($$select public.owner_delete_site_update(gen_random_uuid())$$, 'FORBIDDEN');

-- ───────────────────────────── DB-27: kind-aware submissions ─────────────────────────────
-- anonymous suggestion with normalization (clear the owner/warden claims set above)
select set_config('request.jwt.claim.sub', '', false);
set local role anon;
with submitted as (
  select public.submit_issue_report(
    'Anonymous suggestion',
    'Please add a dark theme toggle to the dashboard.',
    ' Feature ', ' LOW ', '/student', 'anon-agent/2.0', '{"route":"/student"}'::jsonb, ' Suggestion '
  ) as j
)
select tests.assert_true(
  (select (j ->> 'kind') = 'suggestion'
          and (j ->> 'category') = 'feature'
          and (j ->> 'severity') = 'low'
          and (j ->> 'reference') like 'HOS-%'
     from submitted),
  'anonymous suggestion stores normalized kind/category/severity and returns a HOS- reference');

-- existing 7-argument call still submits a default kind=issue
with submitted as (
  select public.submit_issue_report(
    'Legacy issue submission',
    'Submitted with the original seven arguments.',
    'bug', 'medium', null, null, '{}'::jsonb
  ) as j
)
select tests.assert_true(
  (select (j ->> 'kind') = 'issue'
          and (j ->> 'category') = 'bug'
          and (j ->> 'severity') = 'medium'
     from submitted),
  'existing seven-argument submit still creates a default issue');

-- invalid kind and category/kind mismatches
select tests.expect_error(
  $$select public.submit_issue_report('Valid title', 'Long enough description', 'bug', 'low', null, null, '{}'::jsonb, 'nonsense')$$,
  'VALIDATION');
select tests.expect_error(
  $$select public.submit_issue_report('Mismatched suggestion', 'Bug category is not allowed for suggestions.', 'bug', 'low', null, null, '{}'::jsonb, 'suggestion')$$,
  'VALIDATION');
select tests.expect_error(
  $$select public.submit_issue_report('Mismatched feedback', 'Feature category is not allowed for feedback.', 'feature', 'low', null, null, '{}'::jsonb, 'feedback')$$,
  'VALIDATION');
select tests.expect_error(
  $$select public.submit_issue_report('Mismatched issue', 'Praise category is not allowed for issues.', 'praise', 'low', null, null, '{}'::jsonb, 'issue')$$,
  'VALIDATION');
reset role;

-- signed-in student feedback
set local role authenticated;
select set_config('request.jwt.claim.sub', 'a3000000-0000-0000-0000-000000000004', false); -- student
with submitted as (
  select public.submit_issue_report(
    'Student praise feedback',
    'The new leave request flow is very clear.',
    ' Praise ', ' low ', '/student', 'student-agent', '{}'::jsonb, ' Feedback '
  ) as j
)
select tests.assert_true(
  (select (j ->> 'kind') = 'feedback'
          and (j ->> 'category') = 'praise'
          and (j ->> 'reporterProfileId') = 'a3000000-0000-0000-0000-000000000004'
     from submitted),
  'signed-in student feedback captures kind feedback and reporter profile');
reset role;

do $$
declare
  v_row public.issue_reports;
  v_count int;
begin
  select count(*) into v_count from public.issue_reports;
  if v_count <> 3 then
    raise exception 'ASSERT FAILED: expected 3 valid submissions, got %', v_count;
  end if;

  select * into v_row from public.issue_reports where title = 'Anonymous suggestion';
  if v_row.kind is distinct from 'suggestion' or v_row.category <> 'feature' or v_row.severity <> 'low' then
    raise exception 'ASSERT FAILED: anonymous suggestion fields wrong: kind=%, category=%, severity=%',
      v_row.kind, v_row.category, v_row.severity;
  end if;
  if v_row.reporter_profile_id is not null or v_row.reporter_email is not null then
    raise exception 'ASSERT FAILED: anonymous suggestion captured reporter identity';
  end if;

  select * into v_row from public.issue_reports where title = 'Legacy issue submission';
  if v_row.kind is distinct from 'issue' or v_row.category <> 'bug' or v_row.severity <> 'medium' then
    raise exception 'ASSERT FAILED: legacy submission did not default to kind issue';
  end if;

  select * into v_row from public.issue_reports where title = 'Student praise feedback';
  if v_row.kind is distinct from 'feedback' or v_row.category <> 'praise' or v_row.severity <> 'low' then
    raise exception 'ASSERT FAILED: student feedback fields wrong: kind=%, category=%, severity=%',
      v_row.kind, v_row.category, v_row.severity;
  end if;
  if v_row.reporter_profile_id is distinct from 'a3000000-0000-0000-0000-000000000004'::uuid
     or v_row.reporter_role <> 'student' or v_row.reporter_email <> 'student@feedback.test' then
    raise exception 'ASSERT FAILED: student feedback attribution wrong';
  end if;
end $$;

-- ───────────────────────────── DB-27: owner list filters (status + kind) ─────────────────────────────
set local role authenticated;
select set_config('request.jwt.claim.sub', 'a3000000-0000-0000-0000-000000000001', false); -- owner
do $$
declare
  v_suggestions jsonb;
  v_open jsonb;
  v_open_default jsonb;
  v_feedback jsonb;
  v_wrong_kind int;
begin
  v_suggestions := public.owner_list_issue_reports(null, 'suggestion');
  if jsonb_array_length(v_suggestions) <> 1 then
    raise exception 'ASSERT FAILED: expected 1 suggestion, got %', jsonb_array_length(v_suggestions);
  end if;
  select count(*) into v_wrong_kind
    from jsonb_array_elements(v_suggestions) e
   where e ->> 'kind' <> 'suggestion';
  if v_wrong_kind <> 0 then
    raise exception 'ASSERT FAILED: suggestion filter returned wrong kinds';
  end if;
  if v_suggestions -> 0 ->> 'title' <> 'Anonymous suggestion' then
    raise exception 'ASSERT FAILED: suggestion filter returned wrong row: %', v_suggestions;
  end if;

  v_open := public.owner_list_issue_reports('open', null);
  if jsonb_array_length(v_open) <> 3 then
    raise exception 'ASSERT FAILED: expected 3 open reports, got %', jsonb_array_length(v_open);
  end if;
  v_open_default := public.owner_list_issue_reports('open');
  if jsonb_array_length(v_open_default) <> 3 then
    raise exception 'ASSERT FAILED: one-argument owner_list_issue_reports default broke';
  end if;
  v_feedback := public.owner_list_issue_reports('open', 'feedback');
  if jsonb_array_length(v_feedback) <> 1 or v_feedback -> 0 ->> 'kind' <> 'feedback' then
    raise exception 'ASSERT FAILED: status+kind filter wrong: %', v_feedback;
  end if;
end $$;
select tests.expect_error($$select public.owner_list_issue_reports(null, 'nonsense')$$, 'VALIDATION');
select tests.expect_error($$select public.owner_list_issue_reports('bogus', null)$$, 'VALIDATION');

-- ───────────────────────────── DB-27: owner site updates lifecycle ─────────────────────────────
do $$
declare
  v_issue_id uuid;
  v_issue_ref text;
  v_draft jsonb;
  v_a_id uuid;
  v_published jsonb;
  v_a_published_at text;
  v_b_draft jsonb;
  v_b_id uuid;
  v_b_pub jsonb;
  v_b_cleared jsonb;
  v_linked jsonb;
  v_linked_id uuid;
  v_published_list jsonb;
  v_all_list jsonb;
  v_republished jsonb;
  v_deleted jsonb;
begin
  select e ->> 'id', e ->> 'reference'
    into v_issue_id, v_issue_ref
    from jsonb_array_elements(public.owner_list_issue_reports(null, null)) e
   where e ->> 'title' = 'Legacy issue submission';
  if v_issue_id is null then
    raise exception 'ASSERT FAILED: could not locate an issue report to link';
  end if;

  -- save draft A
  v_draft := public.owner_save_site_update(
    null, '  Draft site update  ', '  This draft should stay hidden.  ', 'improvement', 'draft', null
  );
  v_a_id := (v_draft ->> 'id')::uuid;
  if v_a_id is null then
    raise exception 'ASSERT FAILED: save draft returned no id';
  end if;
  if v_draft ->> 'title' is distinct from 'Draft site update'
     or v_draft ->> 'body' is distinct from 'This draft should stay hidden.' then
    raise exception 'ASSERT FAILED: site update title/body were not trimmed: %', v_draft;
  end if;
  if v_draft ->> 'kind' is distinct from 'improvement' or v_draft ->> 'status' is distinct from 'draft' then
    raise exception 'ASSERT FAILED: draft defaults wrong: %', v_draft;
  end if;
  if v_draft ->> 'publishedAt' is not null then
    raise exception 'ASSERT FAILED: draft must not have publishedAt: %', v_draft;
  end if;
  if (v_draft ->> 'issueId') is not null or (v_draft ->> 'issueReference') is not null then
    raise exception 'ASSERT FAILED: unlinked draft should have null issue fields: %', v_draft;
  end if;
  if jsonb_array_length(public.list_published_site_updates()) <> 0 then
    raise exception 'ASSERT FAILED: drafts must not be listed publicly';
  end if;
  if jsonb_array_length(public.owner_list_site_updates()) <> 1 then
    raise exception 'ASSERT FAILED: owner list should show the draft';
  end if;

  -- publish A
  v_published := public.owner_save_site_update(
    v_a_id, 'Published site update', 'The changelog entry is now live.', ' NEW ', ' Published ', null
  );
  if (v_published ->> 'id')::uuid is distinct from v_a_id then
    raise exception 'ASSERT FAILED: publish changed id: %', v_published;
  end if;
  if v_published ->> 'status' is distinct from 'published' or v_published ->> 'kind' is distinct from 'new' then
    raise exception 'ASSERT FAILED: publish did not normalize kind/status: %', v_published;
  end if;
  if v_published ->> 'publishedAt' is null then
    raise exception 'ASSERT FAILED: publishing must stamp publishedAt: %', v_published;
  end if;
  v_a_published_at := v_published ->> 'publishedAt';
  v_published_list := public.list_published_site_updates();
  if jsonb_array_length(v_published_list) <> 1
     or (v_published_list -> 0 ->> 'id')::uuid is distinct from v_a_id then
    raise exception 'ASSERT FAILED: published list should contain only the published update: %', v_published_list;
  end if;

  -- draft B
  v_b_draft := public.owner_save_site_update(
    null, 'Hidden draft update', 'Still being drafted by the owner.', 'fix', 'draft', null
  );
  v_b_id := (v_b_draft ->> 'id')::uuid;
  if v_b_id is null or v_b_draft ->> 'publishedAt' is not null then
    raise exception 'ASSERT FAILED: second draft invalid: %', v_b_draft;
  end if;
  if jsonb_array_length(public.list_published_site_updates()) <> 1 then
    raise exception 'ASSERT FAILED: adding a draft must not affect published list';
  end if;

  -- publish B, then revert B to draft (clears published_at)
  v_b_pub := public.owner_save_site_update(
    v_b_id, 'Second published update', 'This second update is also published.', 'fix', 'published', null
  );
  if v_b_pub ->> 'publishedAt' is null then
    raise exception 'ASSERT FAILED: publishing second update must stamp publishedAt';
  end if;
  if jsonb_array_length(public.list_published_site_updates()) <> 2 then
    raise exception 'ASSERT FAILED: expected 2 published updates before unpublishing';
  end if;

  v_b_cleared := public.owner_save_site_update(
    v_b_id, 'Hidden draft update', 'Unpublished back to draft.', 'fix', 'draft', null
  );
  if v_b_cleared ->> 'status' is distinct from 'draft' or v_b_cleared ->> 'publishedAt' is not null then
    raise exception 'ASSERT FAILED: reverting to draft must clear publishedAt: %', v_b_cleared;
  end if;
  if jsonb_array_length(public.list_published_site_updates()) <> 1 then
    raise exception 'ASSERT FAILED: unpublished draft must disappear from public list';
  end if;

  -- linked published update C
  v_linked := public.owner_save_site_update(
    null, 'Linked issue update', 'This update references a submitted issue.', 'fix', 'published', v_issue_id
  );
  v_linked_id := (v_linked ->> 'id')::uuid;
  if (v_linked ->> 'issueId') is distinct from v_issue_id::text then
    raise exception 'ASSERT FAILED: linked issueId not stored: %', v_linked;
  end if;
  if v_linked ->> 'issueReference' is distinct from v_issue_ref
     or v_linked ->> 'issueReference' not like 'HOS-%' then
    raise exception 'ASSERT FAILED: linked issueReference wrong: % (expected %)', v_linked, v_issue_ref;
  end if;
  if v_linked ->> 'publishedAt' is null then
    raise exception 'ASSERT FAILED: linked published update missing publishedAt';
  end if;
  v_published_list := public.list_published_site_updates();
  if jsonb_array_length(v_published_list) <> 2 then
    raise exception 'ASSERT FAILED: expected 2 published updates with linked update, got %',
      jsonb_array_length(v_published_list);
  end if;
  if not exists (
    select 1 from jsonb_array_elements(v_published_list) e
     where (e ->> 'id')::uuid = v_linked_id and e ->> 'issueReference' = v_issue_ref
  ) then
    raise exception 'ASSERT FAILED: public list missing linked issue reference';
  end if;

  -- owner list shows both drafts and published
  v_all_list := public.owner_list_site_updates();
  if jsonb_array_length(v_all_list) <> 3 then
    raise exception 'ASSERT FAILED: owner list should contain all 3 updates, got %', jsonb_array_length(v_all_list);
  end if;
  if not exists (
    select 1 from jsonb_array_elements(v_all_list) e
     where (e ->> 'id')::uuid = v_b_id and e ->> 'status' = 'draft'
  ) then
    raise exception 'ASSERT FAILED: owner list missing draft row';
  end if;

  -- re-saving a published row keeps its original published_at
  v_republished := public.owner_save_site_update(
    v_a_id, 'Published site update', 'The changelog entry is now live.', 'new', 'published', null
  );
  if v_republished ->> 'publishedAt' is distinct from v_a_published_at then
    raise exception 'ASSERT FAILED: republishing kept row should preserve publishedAt';
  end if;

  -- delete linked C
  v_deleted := public.owner_delete_site_update(v_linked_id);
  if (v_deleted ->> 'id')::uuid is distinct from v_linked_id then
    raise exception 'ASSERT FAILED: delete did not return deleted id: %', v_deleted;
  end if;
  v_all_list := public.owner_list_site_updates();
  if jsonb_array_length(v_all_list) <> 2 then
    raise exception 'ASSERT FAILED: owner list should have 2 rows after delete, got %', jsonb_array_length(v_all_list);
  end if;
  if jsonb_array_length(public.list_published_site_updates()) <> 1 then
    raise exception 'ASSERT FAILED: deleting linked update should leave 1 published update';
  end if;
end $$;

-- validation and missing-row errors
select tests.expect_error(
  $$select public.owner_save_site_update(null, 'ab', 'Long enough body')$$, 'VALIDATION');
select tests.expect_error(
  $$select public.owner_save_site_update(null, 'Valid title', 'x')$$, 'VALIDATION');
select tests.expect_error(
  $$select public.owner_save_site_update(null, 'Valid title', 'Long enough body', 'shiny', 'draft', null)$$, 'VALIDATION');
select tests.expect_error(
  $$select public.owner_save_site_update(null, 'Valid title', 'Long enough body', 'fix', 'archived', null)$$, 'VALIDATION');
select tests.expect_error(
  $$select public.owner_save_site_update(gen_random_uuid(), 'Valid title', 'Long enough body', 'fix', 'draft', null)$$, 'NOT_FOUND');
select tests.expect_error(
  $$select public.owner_save_site_update(null, 'Valid title', 'Long enough body', 'fix', 'published', gen_random_uuid())$$, 'NOT_FOUND');
select tests.expect_error(
  $$select public.owner_delete_site_update(gen_random_uuid())$$, 'NOT_FOUND');
reset role;

-- public read path still returns only published rows for anon + signed-in users
set local role anon;
select tests.assert_true(
  jsonb_array_length(public.list_published_site_updates()) = 1,
  'anon sees exactly one published site update');
select tests.assert_true(
  (public.list_published_site_updates() -> 0 ->> 'title') = 'Published site update',
  'anon sees only the published update title');
reset role;

set local role authenticated;
select set_config('request.jwt.claim.sub', 'a3000000-0000-0000-0000-000000000004', false); -- student
select tests.assert_true(
  jsonb_array_length(public.list_published_site_updates()) = 1,
  'signed-in student sees only published site updates');
reset role;

-- ───────────────────────────── DB-27: persisted rows + audit trail ─────────────────────────────
do $$
declare
  v_row public.site_updates;
  v_count int;
begin
  select count(*) into v_count from public.site_updates;
  if v_count <> 2 then
    raise exception 'ASSERT FAILED: expected 2 site_updates rows after delete, got %', v_count;
  end if;

  select * into v_row from public.site_updates where title = 'Published site update';
  if v_row.id is null then
    raise exception 'ASSERT FAILED: published site update row missing';
  end if;
  if v_row.status <> 'published' or v_row.kind <> 'new'
     or v_row.created_by is distinct from 'a3000000-0000-0000-0000-000000000001'::uuid then
    raise exception 'ASSERT FAILED: published row fields wrong: %', row_to_json(v_row);
  end if;
  if v_row.published_at is null or v_row.issue_id is not null then
    raise exception 'ASSERT FAILED: published row published_at/issue_id wrong';
  end if;

  select * into v_row from public.site_updates where title = 'Hidden draft update';
  if v_row.id is null then
    raise exception 'ASSERT FAILED: draft site update row missing';
  end if;
  if v_row.status <> 'draft' or v_row.published_at is not null
     or v_row.created_by is distinct from 'a3000000-0000-0000-0000-000000000001'::uuid then
    raise exception 'ASSERT FAILED: draft row state wrong after update: %', row_to_json(v_row);
  end if;
  if v_row.body <> 'Unpublished back to draft.' then
    raise exception 'ASSERT FAILED: draft update body was not persisted';
  end if;

  if (select count(*) from public.administrative_audit_logs
       where action = 'site_update.save' and entity_type = 'site_update') <> 7 then
    raise exception 'ASSERT FAILED: expected 7 site_update.save audit rows';
  end if;
  if not exists (
    select 1 from public.administrative_audit_logs
     where action = 'site_update.save' and entity_type = 'site_update'
       and actor_profile_id = 'a3000000-0000-0000-0000-000000000001'::uuid
       and summary = 'Site update saved: Published site update (published)'
       and metadata ->> 'status' = 'published'
       and metadata ->> 'kind' = 'new'
  ) then
    raise exception 'ASSERT FAILED: published site_update.save audit details missing';
  end if;
  if not exists (
    select 1 from public.administrative_audit_logs
     where action = 'site_update.save' and entity_type = 'site_update'
       and metadata ->> 'issueId' = (select id::text from public.issue_reports where title = 'Legacy issue submission')
  ) then
    raise exception 'ASSERT FAILED: linked site_update.save audit missing issueId metadata';
  end if;
  if not exists (
    select 1 from public.administrative_audit_logs
     where action = 'site_update.delete' and entity_type = 'site_update'
       and summary like 'Site update deleted: Linked issue update%'
       and metadata ->> 'status' = 'published'
       and metadata ->> 'kind' = 'fix'
  ) then
    raise exception 'ASSERT FAILED: site_update.delete audit row missing';
  end if;
end $$;

rollback;
\echo 'PASS 10_feedback_updates.sql (DB-27 feedback kinds, owner filters, site updates, audit, privileges)'

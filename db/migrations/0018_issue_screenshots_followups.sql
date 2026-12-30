-- HOSTELOS — 0018_issue_screenshots_followups.sql
-- Issue-report screenshots (with normalized annotation metadata) and
-- post-resolution follow-ups from the reporter.
--
-- Tables stay private (RLS enabled, no grants); every read/write goes through
-- SECURITY DEFINER RPCs:
--   submit_issue_report(...)       10-arg superset of 0013 (p_screenshot jsonb)
--   get_issue_report_status(ref)   public-safe lookup by HOS-XXXXXXXX reference
--   add_issue_followup(ref, ...)   reporter feedback/suggestion after resolution
--   owner_delete_issue_screenshot  super_admin-only deletion after resolution
--   owner_list/owner_update        now include screenshot + followups via
--                                  private.issue_report_json

-- ───────────────────────────── 1. tables ─────────────────────────────
create table if not exists public.issue_report_screenshots (
  issue_id uuid primary key references public.issue_reports(id) on delete cascade,
  image_data text not null,
  width integer not null,
  height integer not null,
  annotations jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint issue_report_screenshots_data_check check (
    char_length(image_data) between 1 and 1400000
    and image_data ~ '^data:image/(png|jpeg|webp);base64,[A-Za-z0-9+/]+={0,2}$'
  ),
  constraint issue_report_screenshots_dims_check check (
    width between 1 and 10000 and height between 1 and 10000
  ),
  constraint issue_report_screenshots_annotations_check check (
    jsonb_typeof(annotations) = 'array'
    and jsonb_array_length(annotations) <= 40
    and pg_column_size(annotations) <= 32000
  )
);

alter table public.issue_report_screenshots enable row level security;
revoke all on table public.issue_report_screenshots from public, anon, authenticated;

create table if not exists public.issue_report_followups (
  id uuid primary key default gen_random_uuid(),
  seq bigint generated always as identity,
  issue_id uuid not null references public.issue_reports(id) on delete cascade,
  author_profile_id uuid references public.profiles(id) on delete set null,
  author_name text,
  author_role text,
  kind text not null,
  body text not null,
  created_at timestamptz not null default now(),
  constraint issue_report_followups_kind_check check (kind in ('feedback', 'suggestion')),
  constraint issue_report_followups_body_check check (char_length(body) between 3 and 1200),
  constraint issue_report_followups_author_name_check check (author_name is null or char_length(author_name) <= 200),
  constraint issue_report_followups_author_role_check check (author_role is null or char_length(author_role) <= 40)
);

create index if not exists issue_report_followups_issue_idx
  on public.issue_report_followups (issue_id, created_at);

alter table public.issue_report_followups enable row level security;
revoke all on table public.issue_report_followups from public, anon, authenticated;

-- ───────────────────────────── 2. JSON helpers ─────────────────────────────
create or replace function private.issue_screenshot_json(s public.issue_report_screenshots)
returns jsonb
language sql stable set search_path = '' as $$
  select jsonb_build_object(
    'imageData', s.image_data,
    'width', s.width,
    'height', s.height,
    'annotations', s.annotations,
    'createdAt', s.created_at,
    'updatedAt', s.updated_at
  );
$$;

revoke all on function private.issue_screenshot_json(public.issue_report_screenshots) from public, anon, authenticated;

create or replace function private.issue_followup_json(f public.issue_report_followups)
returns jsonb
language sql immutable set search_path = '' as $$
  select jsonb_build_object(
    'id', f.id,
    'kind', f.kind,
    'body', f.body,
    'authorProfileId', f.author_profile_id,
    'authorName', f.author_name,
    'authorRole', f.author_role,
    'createdAt', f.created_at
  );
$$;

revoke all on function private.issue_followup_json(public.issue_report_followups) from public, anon, authenticated;

create or replace function private.issue_followups_json(p_issue_id uuid)
returns jsonb
language sql stable set search_path = '' as $$
  select coalesce(
    jsonb_agg(private.issue_followup_json(f) order by f.seq asc),
    '[]'::jsonb
  )
  from public.issue_report_followups f
  where f.issue_id = p_issue_id;
$$;

revoke all on function private.issue_followups_json(uuid) from public, anon, authenticated;

-- ───────────────────────────── 3. screenshot validator ─────────────────────────────
create or replace function private.validate_issue_screenshot(p_screenshot jsonb)
returns jsonb
language plpgsql immutable set search_path = '' as $$
declare
  v_image text;
  v_width_text text;
  v_height_text text;
  v_width integer;
  v_height integer;
  v_annotations jsonb;
  v_item jsonb;
  v_kind text;
  v_x numeric;
  v_y numeric;
  v_x2 numeric;
  v_y2 numeric;
  v_text text;
  v_index integer := 0;
  v_num constant text := '^[0-9]+(\.[0-9]+)?([eE][-+]?[0-9]+)?$';
begin
  if p_screenshot is null then
    return null;
  end if;
  if jsonb_typeof(p_screenshot) <> 'object' then
    raise exception 'VALIDATION: screenshot must be a JSON object';
  end if;
  if pg_column_size(p_screenshot) > 1500000 then
    raise exception 'VALIDATION: screenshot is too large';
  end if;

  v_image := p_screenshot ->> 'imageData';
  if v_image is null or char_length(v_image) = 0 then
    raise exception 'VALIDATION: screenshot imageData is required';
  end if;
  if char_length(v_image) > 1400000 then
    raise exception 'VALIDATION: screenshot image is too large';
  end if;
  if position(E'\n' in v_image) > 0 or position(E'\r' in v_image) > 0
     or v_image !~ '^data:image/(png|jpeg|webp);base64,[A-Za-z0-9+/]+={0,2}$' then
    raise exception 'VALIDATION: screenshot must be a PNG, JPEG or WebP data URL';
  end if;

  v_width_text := p_screenshot ->> 'width';
  v_height_text := p_screenshot ->> 'height';
  if v_width_text is null or v_width_text !~ '^[0-9]{1,5}$'
     or v_height_text is null or v_height_text !~ '^[0-9]{1,5}$' then
    raise exception 'VALIDATION: screenshot width and height must be positive integers';
  end if;
  v_width := v_width_text::integer;
  v_height := v_height_text::integer;
  if v_width < 1 or v_width > 10000 or v_height < 1 or v_height > 10000 then
    raise exception 'VALIDATION: screenshot dimensions must be between 1 and 10000 pixels';
  end if;

  v_annotations := coalesce(p_screenshot -> 'annotations', '[]'::jsonb);
  if jsonb_typeof(v_annotations) <> 'array' then
    raise exception 'VALIDATION: screenshot annotations must be an array';
  end if;
  if jsonb_array_length(v_annotations) > 40 then
    raise exception 'VALIDATION: at most 40 annotations are allowed';
  end if;

  for v_item in select value from jsonb_array_elements(v_annotations)
  loop
    v_index := v_index + 1;
    if jsonb_typeof(v_item) <> 'object' then
      raise exception 'VALIDATION: annotation % must be an object', v_index;
    end if;
    v_kind := v_item ->> 'kind';
    if v_kind is null or v_kind not in ('arrow', 'pin', 'circle', 'comment') then
      raise exception 'VALIDATION: annotation % has an unknown kind', v_index;
    end if;
    if coalesce(v_item ->> 'x', '') !~ v_num or coalesce(v_item ->> 'y', '') !~ v_num then
      raise exception 'VALIDATION: annotation % is missing valid coordinates', v_index;
    end if;
    v_x := (v_item ->> 'x')::numeric;
    v_y := (v_item ->> 'y')::numeric;
    if v_x < 0 or v_x > 1 or v_y < 0 or v_y > 1 then
      raise exception 'VALIDATION: annotation % coordinates must be between 0 and 1', v_index;
    end if;
    if v_kind in ('arrow', 'circle') then
      if coalesce(v_item ->> 'x2', '') !~ v_num or coalesce(v_item ->> 'y2', '') !~ v_num then
        raise exception 'VALIDATION: annotation % needs end coordinates', v_index;
      end if;
      v_x2 := (v_item ->> 'x2')::numeric;
      v_y2 := (v_item ->> 'y2')::numeric;
      if v_x2 < 0 or v_x2 > 1 or v_y2 < 0 or v_y2 > 1 then
        raise exception 'VALIDATION: annotation % end coordinates must be between 0 and 1', v_index;
      end if;
    end if;
    if v_kind = 'comment' then
      v_text := btrim(coalesce(v_item ->> 'text', ''));
      if char_length(v_text) < 1 or char_length(v_text) > 200 then
        raise exception 'VALIDATION: comment annotation % text must be 1..200 characters', v_index;
      end if;
    elsif v_item ? 'text' and v_item ->> 'text' is not null and char_length(v_item ->> 'text') > 200 then
      raise exception 'VALIDATION: annotation % text is too long', v_index;
    end if;
  end loop;

  return jsonb_build_object(
    'imageData', v_image,
    'width', v_width,
    'height', v_height,
    'annotations', v_annotations
  );
end;
$$;

revoke all on function private.validate_issue_screenshot(jsonb) from public, anon, authenticated;

-- ───────────────────────────── 4. issue_report_json (+ screenshot, followups) ─────────────────────────────
create or replace function private.issue_report_json(
  r public.issue_reports,
  p_reporter_name text default null,
  p_reporter_email text default null,
  p_reporter_role text default null
) returns jsonb
language sql stable set search_path = '' as $$
  select jsonb_build_object(
    'id', r.id,
    'reference', private.issue_report_ref(r.id),
    'kind', r.kind,
    'title', r.title,
    'description', r.description,
    'category', r.category,
    'severity', r.severity,
    'status', r.status,
    'reporterProfileId', r.reporter_profile_id,
    'reporterName', p_reporter_name,
    'reporterEmail', coalesce(r.reporter_email, p_reporter_email),
    'reporterRole', coalesce(r.reporter_role, p_reporter_role),
    'pageUrl', r.page_url,
    'correction', r.correction,
    'userAgent', r.user_agent,
    'diagnostics', r.diagnostics,
    'resolutionNote', r.resolution_note,
    'resolvedAt', r.resolved_at,
    'createdAt', r.created_at,
    'updatedAt', r.updated_at,
    'screenshot', (
      select private.issue_screenshot_json(s)
        from public.issue_report_screenshots s
       where s.issue_id = r.id
    ),
    'followups', private.issue_followups_json(r.id)
  );
$$;

revoke all on function private.issue_report_json(public.issue_reports, text, text, text) from public, anon, authenticated;

-- ───────────────────────────── 5. submit (adds optional p_screenshot) ─────────────────────────────
drop function if exists public.submit_issue_report(text, text, text, text, text, text, jsonb, text, text);

create or replace function public.submit_issue_report(
  p_title text,
  p_description text,
  p_category text default 'bug',
  p_severity text default 'medium',
  p_page_url text default null,
  p_user_agent text default null,
  p_diagnostics jsonb default '{}'::jsonb,
  p_kind text default 'issue',
  p_correction text default null,
  p_screenshot jsonb default null
) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_profile public.profiles;
  v_title text := btrim(coalesce(p_title, ''));
  v_description text := btrim(coalesce(p_description, ''));
  v_kind text := lower(btrim(coalesce(p_kind, 'issue')));
  v_category text := lower(btrim(coalesce(p_category, 'bug')));
  v_severity text := lower(btrim(coalesce(p_severity, 'medium')));
  v_page_url text := nullif(btrim(coalesce(p_page_url, '')), '');
  v_correction text := nullif(btrim(coalesce(p_correction, '')), '');
  v_user_agent text := nullif(btrim(coalesce(p_user_agent, '')), '');
  v_diag jsonb := coalesce(p_diagnostics, '{}'::jsonb);
  v_screenshot jsonb;
  v_row public.issue_reports;
begin
  if char_length(v_title) < 3 or char_length(v_title) > 140 then
    raise exception 'VALIDATION: title must be between 3 and 140 characters';
  end if;
  if char_length(v_description) < 5 or char_length(v_description) > 4000 then
    raise exception 'VALIDATION: description must be between 5 and 4000 characters';
  end if;
  if v_kind not in ('issue', 'suggestion', 'feedback') then
    raise exception 'VALIDATION: unknown feedback kind';
  end if;
  if v_kind = 'issue' and v_category not in ('bug', 'error', 'data', 'access', 'performance', 'other') then
    raise exception 'VALIDATION: category "%" is not valid for an issue', v_category;
  end if;
  if v_kind = 'suggestion' and v_category not in ('feature', 'improvement', 'content', 'accessibility', 'other') then
    raise exception 'VALIDATION: category "%" is not valid for a suggestion', v_category;
  end if;
  if v_kind = 'feedback' and v_category not in ('experience', 'praise', 'complaint', 'other') then
    raise exception 'VALIDATION: category "%" is not valid for feedback', v_category;
  end if;
  if v_severity not in ('low', 'medium', 'high', 'critical') then
    raise exception 'VALIDATION: unknown issue severity';
  end if;
  if v_page_url is not null and char_length(v_page_url) > 500 then
    raise exception 'VALIDATION: page URL must be 500 characters or fewer';
  end if;
  if v_correction is not null and char_length(v_correction) > 2000 then
    raise exception 'VALIDATION: correction must be 2000 characters or fewer';
  end if;
  if v_user_agent is not null and char_length(v_user_agent) > 500 then
    raise exception 'VALIDATION: user agent must be 500 characters or fewer';
  end if;
  if v_diag is null or jsonb_typeof(v_diag) <> 'object' or pg_column_size(v_diag) > 8192 then
    raise exception 'VALIDATION: diagnostics must be a small JSON object';
  end if;
  if p_screenshot is not null and jsonb_typeof(p_screenshot) <> 'null' then
    v_screenshot := private.validate_issue_screenshot(p_screenshot);
  end if;

  if v_uid is not null then
    select * into v_profile from public.profiles where id = v_uid;
    if v_profile.id is not null and v_profile.status <> 'active' then
      v_profile := null;
    end if;
  end if;

  insert into public.issue_reports (
    kind, title, description, category, severity, reporter_profile_id, reporter_email, reporter_role,
    page_url, correction, user_agent, diagnostics
  ) values (
    v_kind, v_title, v_description, v_category, v_severity, v_profile.id, v_profile.email, v_profile.role,
    v_page_url, v_correction, v_user_agent, v_diag
  )
  returning * into v_row;

  if v_screenshot is not null then
    insert into public.issue_report_screenshots (issue_id, image_data, width, height, annotations)
    values (
      v_row.id,
      v_screenshot ->> 'imageData',
      (v_screenshot ->> 'width')::integer,
      (v_screenshot ->> 'height')::integer,
      coalesce(v_screenshot -> 'annotations', '[]'::jsonb)
    );
  end if;

  return private.issue_report_json(v_row, v_profile.full_name, v_profile.email, v_profile.role);
end;
$$;

revoke all on function public.submit_issue_report(text, text, text, text, text, text, jsonb, text, text, jsonb) from public;
grant execute on function public.submit_issue_report(text, text, text, text, text, text, jsonb, text, text, jsonb) to anon, authenticated;

-- ───────────────────────────── 6. public status lookup ─────────────────────────────
create or replace function public.get_issue_report_status(p_reference text)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_ref text := upper(btrim(coalesce(p_reference, '')));
  v_row public.issue_reports;
  v_result jsonb;
begin
  if v_ref !~ '^HOS-[0-9A-F]{8}$' then
    raise exception 'VALIDATION: reference must look like HOS-XXXXXXXX';
  end if;
  select * into v_row
    from public.issue_reports r
   where private.issue_report_ref(r.id) = v_ref
   order by r.created_at desc
   limit 1;
  if v_row.id is null then
    raise exception 'NOT_FOUND: issue report not found';
  end if;
  -- Public-safe projection: no reporter identity, email, diagnostics, UA or profile id.
  v_result := jsonb_build_object(
    'reference', v_ref,
    'kind', v_row.kind,
    'title', v_row.title,
    'description', v_row.description,
    'category', v_row.category,
    'severity', v_row.severity,
    'status', v_row.status,
    'correction', v_row.correction,
    'resolutionNote', v_row.resolution_note,
    'resolvedAt', v_row.resolved_at,
    'createdAt', v_row.created_at,
    'updatedAt', v_row.updated_at,
    'screenshot', (
      select private.issue_screenshot_json(s)
        from public.issue_report_screenshots s
       where s.issue_id = v_row.id
    ),
    'followups', private.issue_followups_json(v_row.id)
  );
  return v_result;
end;
$$;

revoke all on function public.get_issue_report_status(text) from public;
grant execute on function public.get_issue_report_status(text) to anon, authenticated;

-- ───────────────────────────── 7. reporter follow-up (after resolution) ─────────────────────────────
create or replace function public.add_issue_followup(
  p_reference text,
  p_kind text default 'feedback',
  p_body text default null
) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_ref text := upper(btrim(coalesce(p_reference, '')));
  v_kind text := lower(btrim(coalesce(p_kind, 'feedback')));
  v_body text := btrim(coalesce(p_body, ''));
  v_report public.issue_reports;
  v_profile public.profiles;
  v_uid uuid := auth.uid();
  v_followup public.issue_report_followups;
begin
  if v_ref !~ '^HOS-[0-9A-F]{8}$' then
    raise exception 'VALIDATION: reference must look like HOS-XXXXXXXX';
  end if;
  if v_kind not in ('feedback', 'suggestion') then
    raise exception 'VALIDATION: follow-up kind must be feedback or suggestion';
  end if;
  if char_length(v_body) < 3 or char_length(v_body) > 1200 then
    raise exception 'VALIDATION: follow-up must be between 3 and 1200 characters';
  end if;

  select * into v_report
    from public.issue_reports r
   where private.issue_report_ref(r.id) = v_ref
   order by r.created_at desc
   limit 1;
  if v_report.id is null then
    raise exception 'NOT_FOUND: issue report not found';
  end if;
  if v_report.status not in ('resolved', 'closed') then
    raise exception 'INVALID_TRANSITION: follow-ups open after the report is resolved or closed';
  end if;

  if v_uid is not null then
    select * into v_profile from public.profiles where id = v_uid;
    if v_profile.id is not null and v_profile.status <> 'active' then
      v_profile := null;
    end if;
  end if;

  insert into public.issue_report_followups (issue_id, author_profile_id, author_name, author_role, kind, body)
  values (v_report.id, v_profile.id, v_profile.full_name, v_profile.role, v_kind, v_body)
  returning * into v_followup;

  return private.issue_followup_json(v_followup);
end;
$$;

revoke all on function public.add_issue_followup(text, text, text) from public;
grant execute on function public.add_issue_followup(text, text, text) to anon, authenticated;

-- ───────────────────────────── 8. owner screenshot deletion (after resolution) ─────────────────────────────
create or replace function public.owner_delete_issue_screenshot(p_issue_id uuid)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_actor public.profiles;
  v_row public.issue_reports;
  v_deleted public.issue_report_screenshots;
  v_reporter_name text;
  v_reporter_email text;
  v_reporter_role text;
  v_ref text;
begin
  v_actor := private.require_super_admin();
  if p_issue_id is null then
    raise exception 'VALIDATION: issue id is required';
  end if;

  select * into v_row from public.issue_reports where id = p_issue_id for update;
  if v_row.id is null then
    raise exception 'NOT_FOUND: issue report not found';
  end if;
  if v_row.status not in ('resolved', 'closed') then
    raise exception 'INVALID_TRANSITION: screenshots can be deleted only after the report is resolved or closed';
  end if;

  delete from public.issue_report_screenshots where issue_id = p_issue_id returning * into v_deleted;
  if v_deleted.issue_id is null then
    raise exception 'NOT_FOUND: issue report has no screenshot';
  end if;

  v_ref := private.issue_report_ref(v_row.id);
  perform private.write_audit(
    v_actor.id,
    'issue_report.delete_screenshot',
    'issue_report',
    v_row.id::text,
    format('Screenshot deleted for issue %s', v_ref),
    jsonb_build_object('reference', v_ref, 'status', v_row.status)
  );

  if v_row.reporter_profile_id is not null then
    select p.full_name, p.email, p.role
      into v_reporter_name, v_reporter_email, v_reporter_role
      from public.profiles p
     where p.id = v_row.reporter_profile_id;
  end if;

  return private.issue_report_json(v_row, v_reporter_name, v_reporter_email, v_reporter_role);
end;
$$;

revoke all on function public.owner_delete_issue_screenshot(uuid) from public, anon;
grant execute on function public.owner_delete_issue_screenshot(uuid) to authenticated;

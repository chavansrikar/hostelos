-- HOSTELOS — 0013_correction_field.sql
-- Adds an optional "clear correction or clarification" field to issue /
-- suggestion / feedback reports. Reporters can correct a detail or clarify
-- what they meant; the owner sees it in the triage inbox. Existing reports
-- keep correction = null. Public submission stays a SECURITY DEFINER RPC and
-- direct table access remains revoked.

-- ───────────────────────────── 1. issue_reports: correction column ─────────────────────────────
alter table public.issue_reports
  add column if not exists correction text;

alter table public.issue_reports
  drop constraint if exists issue_reports_correction_check;
alter table public.issue_reports
  add constraint issue_reports_correction_check
  check (correction is null or char_length(correction) between 1 and 2000);

-- ───────────────────────────── 2. JSON shape helper (now includes correction) ─────────────────────────────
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
    'updatedAt', r.updated_at
  );
$$;

revoke all on function private.issue_report_json(public.issue_reports, text, text, text) from public, anon, authenticated;

-- ───────────────────────────── 3. submit (now accepts optional correction) ─────────────────────────────
drop function if exists public.submit_issue_report(text, text, text, text, text, text, jsonb, text);

create or replace function public.submit_issue_report(
  p_title text,
  p_description text,
  p_category text default 'bug',
  p_severity text default 'medium',
  p_page_url text default null,
  p_user_agent text default null,
  p_diagnostics jsonb default '{}'::jsonb,
  p_kind text default 'issue',
  p_correction text default null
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

  return private.issue_report_json(v_row, v_profile.full_name, v_profile.email, v_profile.role);
end;
$$;

revoke all on function public.submit_issue_report(text, text, text, text, text, text, jsonb, text, text) from public;
grant execute on function public.submit_issue_report(text, text, text, text, text, text, jsonb, text, text) to anon, authenticated;

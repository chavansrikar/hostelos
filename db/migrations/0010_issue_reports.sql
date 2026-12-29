-- HOSTELOS — 0010_issue_reports.sql
-- Live issue / bug reporting. Anyone (signed in or anonymous) can submit a
-- report through submit_issue_report(); only the owner (super_admin) can list
-- and triage reports through owner_list_issue_reports() and
-- owner_update_issue_report(). Direct table access is revoked from anon and
-- authenticated; RLS stays enabled with no policies, so the SECURITY DEFINER
-- RPCs are the only access path.

-- ───────────────────────────── 1. table ─────────────────────────────
create table if not exists public.issue_reports (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  description text not null,
  category text not null default 'bug',
  severity text not null default 'medium',
  status text not null default 'open',
  reporter_profile_id uuid references public.profiles(id) on delete set null,
  reporter_email text,
  reporter_role text,
  page_url text,
  user_agent text,
  diagnostics jsonb not null default '{}'::jsonb,
  resolution_note text,
  resolved_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint issue_reports_category_check check (category in ('bug', 'error', 'data', 'access', 'performance', 'other')),
  constraint issue_reports_severity_check check (severity in ('low', 'medium', 'high', 'critical')),
  constraint issue_reports_status_check check (status in ('open', 'triaged', 'resolved', 'closed')),
  constraint issue_reports_title_check check (char_length(title) between 3 and 140),
  constraint issue_reports_description_check check (char_length(description) between 5 and 4000),
  constraint issue_reports_note_check check (resolution_note is null or char_length(resolution_note) <= 1000),
  constraint issue_reports_page_url_check check (page_url is null or char_length(page_url) <= 500),
  constraint issue_reports_user_agent_check check (user_agent is null or char_length(user_agent) <= 500),
  constraint issue_reports_email_check check (reporter_email is null or char_length(reporter_email) <= 200),
  constraint issue_reports_diagnostics_check check (jsonb_typeof(diagnostics) = 'object' and pg_column_size(diagnostics) <= 8192)
);
create index if not exists issue_reports_status_created_idx on public.issue_reports (status, created_at desc);
create index if not exists issue_reports_created_idx on public.issue_reports (created_at desc);

alter table public.issue_reports enable row level security;
revoke all on public.issue_reports from public, anon, authenticated;

-- ───────────────────────────── 2. JSON shape helper ─────────────────────────────
create or replace function private.issue_report_ref(p_id uuid) returns text
language sql immutable set search_path = '' as $$
  select 'HOS-' || upper(substr(replace(p_id::text, '-', ''), 1, 8));
$$;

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
    'userAgent', r.user_agent,
    'diagnostics', r.diagnostics,
    'resolutionNote', r.resolution_note,
    'resolvedAt', r.resolved_at,
    'createdAt', r.created_at,
    'updatedAt', r.updated_at
  );
$$;

revoke all on function private.issue_report_ref(uuid) from public, anon, authenticated;
revoke all on function private.issue_report_json(public.issue_reports, text, text, text) from public, anon, authenticated;

-- ───────────────────────────── 3. submit (anon or authenticated) ─────────────────────────────
create or replace function public.submit_issue_report(
  p_title text,
  p_description text,
  p_category text default 'bug',
  p_severity text default 'medium',
  p_page_url text default null,
  p_user_agent text default null,
  p_diagnostics jsonb default '{}'::jsonb
) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_profile public.profiles;
  v_title text := btrim(coalesce(p_title, ''));
  v_description text := btrim(coalesce(p_description, ''));
  v_category text := lower(btrim(coalesce(p_category, 'bug')));
  v_severity text := lower(btrim(coalesce(p_severity, 'medium')));
  v_page_url text := nullif(btrim(coalesce(p_page_url, '')), '');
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
  if v_category not in ('bug', 'error', 'data', 'access', 'performance', 'other') then
    raise exception 'VALIDATION: unknown issue category';
  end if;
  if v_severity not in ('low', 'medium', 'high', 'critical') then
    raise exception 'VALIDATION: unknown issue severity';
  end if;
  if v_page_url is not null and char_length(v_page_url) > 500 then
    raise exception 'VALIDATION: page URL must be 500 characters or fewer';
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
    title, description, category, severity, reporter_profile_id, reporter_email, reporter_role, page_url, user_agent, diagnostics
  ) values (
    v_title, v_description, v_category, v_severity, v_profile.id, v_profile.email, v_profile.role, v_page_url, v_user_agent, v_diag
  )
  returning * into v_row;

  return private.issue_report_json(v_row, v_profile.full_name, v_profile.email, v_profile.role);
end;
$$;

revoke all on function public.submit_issue_report(text, text, text, text, text, text, jsonb) from public;
grant execute on function public.submit_issue_report(text, text, text, text, text, text, jsonb) to anon, authenticated;

-- ───────────────────────────── 4. owner list ─────────────────────────────
create or replace function public.owner_list_issue_reports(p_status text default null)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_actor public.profiles;
  v_status text := nullif(lower(btrim(coalesce(p_status, ''))), '');
  v_result jsonb;
begin
  v_actor := private.require_super_admin();
  if v_status is not null and v_status not in ('open', 'triaged', 'resolved', 'closed') then
    raise exception 'VALIDATION: unknown issue status filter';
  end if;
  select coalesce(
           jsonb_agg(private.issue_report_json(r, p.full_name, p.email, p.role) order by r.created_at desc),
           '[]'::jsonb
         )
    into v_result
    from public.issue_reports r
    left join public.profiles p on p.id = r.reporter_profile_id
   where v_status is null or r.status = v_status;
  return v_result;
end;
$$;

revoke all on function public.owner_list_issue_reports(text) from public, anon;
grant execute on function public.owner_list_issue_reports(text) to authenticated;

-- ───────────────────────────── 5. owner triage/update ─────────────────────────────
create or replace function public.owner_update_issue_report(
  p_id uuid,
  p_status text,
  p_note text default null
) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_actor public.profiles;
  v_status text := lower(btrim(coalesce(p_status, '')));
  v_note text := nullif(btrim(coalesce(p_note, '')), '');
  v_row public.issue_reports;
  v_reporter_name text;
  v_reporter_email text;
  v_reporter_role text;
  v_ref text;
begin
  v_actor := private.require_super_admin();
  if v_status not in ('open', 'triaged', 'resolved', 'closed') then
    raise exception 'VALIDATION: unknown issue status';
  end if;
  if v_note is not null and char_length(v_note) > 1000 then
    raise exception 'VALIDATION: resolution note must be 1000 characters or fewer';
  end if;

  update public.issue_reports
     set status = v_status,
         resolution_note = case when p_note is null then resolution_note else v_note end,
         resolved_at = case when v_status in ('resolved', 'closed') then coalesce(resolved_at, now()) else null end,
         updated_at = now()
   where id = p_id
  returning * into v_row;

  if v_row.id is null then
    raise exception 'NOT_FOUND: issue report not found';
  end if;

  if v_row.reporter_profile_id is not null then
    select p.full_name, p.email, p.role
      into v_reporter_name, v_reporter_email, v_reporter_role
      from public.profiles p
     where p.id = v_row.reporter_profile_id;
  end if;
  v_ref := private.issue_report_ref(v_row.id);

  perform private.write_audit(
    v_actor.id,
    'issue_report.update',
    'issue_report',
    v_row.id::text,
    format('Issue %s marked %s', v_ref, v_status),
    jsonb_build_object('status', v_status, 'resolutionNote', v_note, 'reference', v_ref)
  );

  return private.issue_report_json(v_row, v_reporter_name, v_reporter_email, v_reporter_role);
end;
$$;

revoke all on function public.owner_update_issue_report(uuid, text, text) from public, anon;
grant execute on function public.owner_update_issue_report(uuid, text, text) to authenticated;

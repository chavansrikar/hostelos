-- HOSTELOS — 0011_feedback_updates.sql
-- Extends issue reporting into kind-aware feedback (issue / suggestion /
-- feedback) and adds owner-managed site updates (changelog) that can link to
-- an issue report. Public reads only published site updates through
-- list_published_site_updates(); all writes are super_admin-only SECURITY
-- DEFINER RPCs. Direct table access is revoked everywhere.

-- ───────────────────────────── 1. issue_reports: kind + categories ─────────────────────────────
alter table public.issue_reports
  add column if not exists kind text not null default 'issue';

alter table public.issue_reports
  drop constraint if exists issue_reports_kind_check;
alter table public.issue_reports
  add constraint issue_reports_kind_check check (kind in ('issue', 'suggestion', 'feedback'));

alter table public.issue_reports
  drop constraint if exists issue_reports_category_check;
alter table public.issue_reports
  add constraint issue_reports_category_check check (category in (
    'bug', 'error', 'data', 'access', 'performance', 'other',
    'feature', 'improvement', 'content', 'accessibility',
    'experience', 'praise', 'complaint'
  ));

-- ───────────────────────────── 2. JSON shape helper (now includes kind) ─────────────────────────────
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
    'userAgent', r.user_agent,
    'diagnostics', r.diagnostics,
    'resolutionNote', r.resolution_note,
    'resolvedAt', r.resolved_at,
    'createdAt', r.created_at,
    'updatedAt', r.updated_at
  );
$$;

revoke all on function private.issue_report_json(public.issue_reports, text, text, text) from public, anon, authenticated;

-- ───────────────────────────── 3. submit (anon or authenticated) ─────────────────────────────
drop function if exists public.submit_issue_report(text, text, text, text, text, text, jsonb);

create or replace function public.submit_issue_report(
  p_title text,
  p_description text,
  p_category text default 'bug',
  p_severity text default 'medium',
  p_page_url text default null,
  p_user_agent text default null,
  p_diagnostics jsonb default '{}'::jsonb,
  p_kind text default 'issue'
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
    kind, title, description, category, severity, reporter_profile_id, reporter_email, reporter_role, page_url, user_agent, diagnostics
  ) values (
    v_kind, v_title, v_description, v_category, v_severity, v_profile.id, v_profile.email, v_profile.role, v_page_url, v_user_agent, v_diag
  )
  returning * into v_row;

  return private.issue_report_json(v_row, v_profile.full_name, v_profile.email, v_profile.role);
end;
$$;

revoke all on function public.submit_issue_report(text, text, text, text, text, text, jsonb, text) from public;
grant execute on function public.submit_issue_report(text, text, text, text, text, text, jsonb, text) to anon, authenticated;

-- ───────────────────────────── 4. owner list (status + kind filters) ─────────────────────────────
drop function if exists public.owner_list_issue_reports(text);

create or replace function public.owner_list_issue_reports(
  p_status text default null,
  p_kind text default null
) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_actor public.profiles;
  v_status text := nullif(lower(btrim(coalesce(p_status, ''))), '');
  v_kind text := nullif(lower(btrim(coalesce(p_kind, ''))), '');
  v_result jsonb;
begin
  v_actor := private.require_super_admin();
  if v_status is not null and v_status not in ('open', 'triaged', 'resolved', 'closed') then
    raise exception 'VALIDATION: unknown issue status filter';
  end if;
  if v_kind is not null and v_kind not in ('issue', 'suggestion', 'feedback') then
    raise exception 'VALIDATION: unknown feedback kind filter';
  end if;
  select coalesce(
           jsonb_agg(private.issue_report_json(r, p.full_name, p.email, p.role) order by r.created_at desc),
           '[]'::jsonb
         )
    into v_result
    from public.issue_reports r
    left join public.profiles p on p.id = r.reporter_profile_id
   where (v_status is null or r.status = v_status)
     and (v_kind is null or r.kind = v_kind);
  return v_result;
end;
$$;

revoke all on function public.owner_list_issue_reports(text, text) from public, anon;
grant execute on function public.owner_list_issue_reports(text, text) to authenticated;

-- ───────────────────────────── 5. owner_update_issue_report unchanged ─────────────────────────────
-- Its signature stays (uuid, text, text); it audits issue_report.update and
-- returns private.issue_report_json(), which now includes kind.

-- ───────────────────────────── 6. site_updates table ─────────────────────────────
create table if not exists public.site_updates (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  body text not null,
  kind text not null default 'improvement',
  status text not null default 'draft',
  issue_id uuid references public.issue_reports(id) on delete set null,
  created_by uuid references public.profiles(id) on delete set null,
  published_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint site_updates_title_check check (char_length(title) between 3 and 140),
  constraint site_updates_body_check check (char_length(body) between 5 and 4000),
  constraint site_updates_kind_check check (kind in ('fix', 'improvement', 'new')),
  constraint site_updates_status_check check (status in ('draft', 'published'))
);

create index if not exists site_updates_status_published_idx
  on public.site_updates (status, published_at desc);
create index if not exists site_updates_created_idx
  on public.site_updates (created_at desc);

alter table public.site_updates enable row level security;
revoke all on public.site_updates from public, anon, authenticated;

-- ───────────────────────────── 7. site update JSON helper ─────────────────────────────
create or replace function private.site_update_json(u public.site_updates) returns jsonb
language sql stable set search_path = '' as $$
  select jsonb_build_object(
    'id', u.id,
    'title', u.title,
    'body', u.body,
    'kind', u.kind,
    'status', u.status,
    'issueId', u.issue_id,
    'issueReference', case
      when u.issue_id is not null then private.issue_report_ref(u.issue_id)
      else null
    end,
    'publishedAt', u.published_at,
    'createdAt', u.created_at,
    'updatedAt', u.updated_at
  );
$$;

revoke all on function private.site_update_json(public.site_updates) from public, anon, authenticated;

-- ───────────────────────────── 8. public published list ─────────────────────────────
create or replace function public.list_published_site_updates() returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(
           jsonb_agg(
             private.site_update_json(u)
             order by u.published_at desc nulls last, u.created_at desc
           ),
           '[]'::jsonb
         )
    from public.site_updates u
   where u.status = 'published';
$$;

revoke all on function public.list_published_site_updates() from public;
grant execute on function public.list_published_site_updates() to anon, authenticated;

-- ───────────────────────────── 9. owner list ─────────────────────────────
create or replace function public.owner_list_site_updates() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_actor public.profiles;
  v_result jsonb;
begin
  v_actor := private.require_super_admin();
  select coalesce(
           jsonb_agg(private.site_update_json(u) order by u.created_at desc),
           '[]'::jsonb
         )
    into v_result
    from public.site_updates u;
  return v_result;
end;
$$;

revoke all on function public.owner_list_site_updates() from public, anon;
grant execute on function public.owner_list_site_updates() to authenticated;

-- ───────────────────────────── 10. owner save ─────────────────────────────
create or replace function public.owner_save_site_update(
  p_id uuid default null,
  p_title text default null,
  p_body text default null,
  p_kind text default 'improvement',
  p_status text default 'draft',
  p_issue_id uuid default null
) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_actor public.profiles;
  v_title text := btrim(coalesce(p_title, ''));
  v_body text := btrim(coalesce(p_body, ''));
  v_kind text := lower(btrim(coalesce(p_kind, 'improvement')));
  v_status text := lower(btrim(coalesce(p_status, 'draft')));
  v_row public.site_updates;
begin
  v_actor := private.require_super_admin();

  if char_length(v_title) < 3 or char_length(v_title) > 140 then
    raise exception 'VALIDATION: title must be between 3 and 140 characters';
  end if;
  if char_length(v_body) < 5 or char_length(v_body) > 4000 then
    raise exception 'VALIDATION: body must be between 5 and 4000 characters';
  end if;
  if v_kind not in ('fix', 'improvement', 'new') then
    raise exception 'VALIDATION: unknown site update kind';
  end if;
  if v_status not in ('draft', 'published') then
    raise exception 'VALIDATION: unknown site update status';
  end if;
  if p_issue_id is not null then
    if not exists (select 1 from public.issue_reports ir where ir.id = p_issue_id) then
      raise exception 'NOT_FOUND: linked issue report not found';
    end if;
  end if;

  if p_id is null then
    insert into public.site_updates (
      title, body, kind, status, issue_id, created_by, published_at, created_at, updated_at
    ) values (
      v_title, v_body, v_kind, v_status, p_issue_id, v_actor.id,
      case when v_status = 'published' then now() else null end,
      now(), now()
    )
    returning * into v_row;
  else
    select * into v_row from public.site_updates where id = p_id for update;
    if v_row.id is null then
      raise exception 'NOT_FOUND: site update not found';
    end if;

    update public.site_updates
       set title = v_title,
           body = v_body,
           kind = v_kind,
           status = v_status,
           issue_id = p_issue_id,
           published_at = case
             when v_status = 'published' then coalesce(published_at, now())
             else null
           end,
           updated_at = now()
     where id = p_id
    returning * into v_row;
  end if;

  perform private.write_audit(
    v_actor.id,
    'site_update.save',
    'site_update',
    v_row.id::text,
    format('Site update saved: %s (%s)', v_title, v_status),
    jsonb_build_object('status', v_status, 'kind', v_kind, 'issueId', p_issue_id)
  );

  return private.site_update_json(v_row);
end;
$$;

revoke all on function public.owner_save_site_update(uuid, text, text, text, text, uuid) from public, anon;
grant execute on function public.owner_save_site_update(uuid, text, text, text, text, uuid) to authenticated;

-- ───────────────────────────── 11. owner delete ─────────────────────────────
create or replace function public.owner_delete_site_update(p_id uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_actor public.profiles;
  v_row public.site_updates;
begin
  v_actor := private.require_super_admin();

  delete from public.site_updates where id = p_id returning * into v_row;
  if v_row.id is null then
    raise exception 'NOT_FOUND: site update not found';
  end if;

  perform private.write_audit(
    v_actor.id,
    'site_update.delete',
    'site_update',
    p_id::text,
    format('Site update deleted: %s (%s)', v_row.title, v_row.status),
    jsonb_build_object('status', v_row.status, 'kind', v_row.kind, 'issueId', v_row.issue_id)
  );

  return jsonb_build_object('id', p_id);
end;
$$;

revoke all on function public.owner_delete_site_update(uuid) from public, anon;
grant execute on function public.owner_delete_site_update(uuid) to authenticated;

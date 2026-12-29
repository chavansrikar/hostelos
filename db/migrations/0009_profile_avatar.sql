-- HOSTELOS — 0009_profile_avatar.sql
-- Self-service profile photos. Every signed-in user (owner, warden, student,
-- monitor) can upload or remove their own photo. The client compresses the
-- image to a small square JPEG/PNG/WebP data URL; the database validates the
-- format and size. Only update_my_avatar() (SECURITY DEFINER) may change
-- profiles.avatar_url — authenticated has no column UPDATE grant for it, so a
-- user can never edit another profile's photo (or their own role/email, which
-- the profiles_guard trigger already protects).

-- ───────────────────────────── 1. column + constraint ─────────────────────────────
alter table public.profiles add column if not exists avatar_url text;

do $$
begin
  if not exists (
    select 1
      from pg_constraint con
      join pg_class rel on rel.oid = con.conrelid
      join pg_namespace nsp on nsp.oid = rel.relnamespace
     where nsp.nspname = 'public'
       and rel.relname = 'profiles'
       and con.conname = 'profiles_avatar_url_check'
  ) then
    alter table public.profiles
      add constraint profiles_avatar_url_check
      check (
        avatar_url is null
        or (
          char_length(avatar_url) <= 400000
          and avatar_url ~ '^data:image/(png|jpeg|webp);base64,[A-Za-z0-9+/]+={0,2}$'
        )
      );
  end if;
end $$;

-- ───────────────────────────── 2. self-service RPC ─────────────────────────────
create or replace function public.update_my_avatar(p_avatar_url text)
returns public.profiles
language plpgsql security definer set search_path = '' as $$
declare
  v_actor public.profiles;
  v_clean text;
begin
  v_actor := private.require_actor();

  if p_avatar_url is null then
    v_clean := null;
  else
    v_clean := btrim(p_avatar_url);
    if char_length(v_clean) > 400000 then
      raise exception 'VALIDATION: avatar image is too large';
    end if;
    if v_clean !~ '^data:image/(png|jpeg|webp);base64,[A-Za-z0-9+/]+={0,2}$' then
      raise exception 'VALIDATION: avatar must be a base64 PNG, JPEG or WebP image';
    end if;
  end if;

  update public.profiles
     set avatar_url = v_clean,
         updated_at = now()
   where id = v_actor.id
   returning * into v_actor;

  perform private.write_audit(
    v_actor.id,
    'profile.update_avatar',
    'profile',
    v_actor.id::text,
    case
      when v_clean is null then format('%s removed their profile photo', v_actor.full_name)
      else format('%s updated their profile photo', v_actor.full_name)
    end,
    jsonb_build_object('hasAvatar', v_clean is not null)
  );

  return v_actor;
end;
$$;

revoke all on function public.update_my_avatar(text) from public;
revoke all on function public.update_my_avatar(text) from anon;
grant execute on function public.update_my_avatar(text) to authenticated;

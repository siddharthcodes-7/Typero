-- Typero Supabase Postgres Schema & Row Level Security
-- Run this migration in the Supabase SQL Editor before enabling Google OAuth.

create extension if not exists pgcrypto;

-- 1. User profiles, synced preferences/progress, and anti-cheat moderation state
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  username text unique not null check (username ~ '^[A-Za-z0-9._-]{2,24}$'),
  avatar_url text,
  banned boolean not null default false,
  ban_reason text,
  banned_at timestamptz,
  lb_opt_out boolean not null default false,
  anticheat_strikes jsonb not null default '{"count":0,"lastStrikeAt":0,"logs":[]}'::jsonb,
  settings jsonb not null default '{}'::jsonb,
  learn_progress jsonb not null default '{}'::jsonb,
  garage jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

alter table public.profiles enable row level security;
revoke all on public.profiles from anon, authenticated;
grant select on public.profiles to authenticated;
grant insert (id, username, avatar_url, lb_opt_out, settings, learn_progress, garage) on public.profiles to authenticated;
grant update (username, avatar_url, lb_opt_out, settings, learn_progress, garage) on public.profiles to authenticated;

drop policy if exists "read own profile" on public.profiles;
create policy "read own profile" on public.profiles
  for select to authenticated
  using ((select auth.uid()) = id);

-- Prevent direct tampering of banned, ban_reason, banned_at, or anticheat_strikes and enforce blocklist on renames
create or replace function public.protect_profile_moderation()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  jwt_role text := coalesce(current_setting('request.jwt.claim.role', true), '');
  new_hash text;
begin
  if jwt_role <> 'service_role' then
    if tg_op = 'INSERT' then
      new.banned := false;
      new.ban_reason := null;
      new.banned_at := null;
      new.anticheat_strikes := '{"count":0,"lastStrikeAt":0,"logs":[]}'::jsonb;
    elsif tg_op = 'UPDATE' then
      if new.banned is distinct from old.banned
         or new.ban_reason is distinct from old.ban_reason
         or new.banned_at is distinct from old.banned_at
         or new.anticheat_strikes is distinct from old.anticheat_strikes then
        raise exception 'Moderation fields can only be updated by server verifier';
      end if;
      if old.banned = true and new.username is distinct from old.username then
        raise exception 'Banned users cannot change their username or reset their account';
      end if;
    end if;

    new_hash := encode(digest(lower(trim(new.username)), 'sha256'), 'hex');
    if exists (select 1 from public.blocklist b where b.username_hash = new_hash or b.email_hash = new_hash) then
      raise exception 'This username is blocked due to an anti-cheat ban';
    end if;
  end if;
  return new;
end;
$$;

drop policy if exists "insert own unbanned profile" on public.profiles;
create policy "insert own unbanned profile" on public.profiles
  for insert to authenticated
  with check (
    (select auth.uid()) = id
    and banned = false
    and ban_reason is null
    and banned_at is null
  );

drop policy if exists "update own safe profile fields" on public.profiles;
create policy "update own safe profile fields" on public.profiles
  for update to authenticated
  using ((select auth.uid()) = id)
  with check ((select auth.uid()) = id);

drop trigger if exists trg_protect_profile_moderation on public.profiles;
create trigger trg_protect_profile_moderation
  before insert or update on public.profiles
  for each row execute function public.protect_profile_moderation();

-- 2. Verified typing results (writes strictly via Vercel Serverless Function / service_role)
create table if not exists public.typing_results (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references public.profiles(id) on delete cascade not null,
  mode text not null check (mode in ('type', 'practice', 'race', 'learn', 'ngram')),
  submode text not null check (length(submode) between 1 and 80),
  wpm numeric(6,2) not null check (wpm >= 0 and wpm <= 450),
  raw_wpm numeric(6,2) not null check (raw_wpm >= 0 and raw_wpm <= 520),
  accuracy numeric(5,2) not null check (accuracy >= 0 and accuracy <= 100),
  consistency numeric(5,2) not null default 0 check (consistency >= 0 and consistency <= 100),
  chars text,
  duration_ms integer not null check (duration_ms >= 100 and duration_ms <= 3600000),
  is_pb boolean not null default false,
  created_at timestamptz not null default now()
);

alter table public.typing_results enable row level security;
revoke all on public.typing_results from anon, authenticated;
grant select on public.typing_results to anon, authenticated;

drop policy if exists "read own or public leaderboard results" on public.typing_results;
create policy "read own or public leaderboard results" on public.typing_results
  for select to anon, authenticated
  using (
    (select auth.uid()) = user_id
    or exists (
      select 1 from public.profiles p
      where p.id = typing_results.user_id and p.banned = false and p.lb_opt_out = false
    )
  );

create index if not exists idx_typing_results_user_created on public.typing_results (user_id, created_at desc);
create index if not exists idx_typing_results_leaderboard on public.typing_results (mode, submode, wpm desc, accuracy desc);

-- 3. Persistent SHA-256 anti-ban-evasion blocklist (service_role only)
create table if not exists public.blocklist (
  id uuid primary key default gen_random_uuid(),
  email_hash text unique,
  username_hash text,
  reason text,
  created_at timestamptz not null default now()
);

alter table public.blocklist enable row level security;
revoke all on public.blocklist from anon, authenticated;
create index if not exists idx_blocklist_username_hash on public.blocklist (username_hash);

-- Typero Supabase Schema with Anti-Cheat Strike Escalation, Account Moderation & Hashed Blocklist

create extension if not exists pgcrypto;

create table if not exists public.typero_accounts (
  user_id uuid primary key references auth.users(id) on delete cascade,
  username text not null check (username ~ '^[A-Za-z0-9._-]{2,24}$'),
  banned boolean not null default false,
  ban_reason text,
  banned_at timestamptz,
  lb_opt_out boolean not null default false,
  anticheat_strikes jsonb not null default '{"count":0,"lastStrikeAt":0,"logs":[]}'::jsonb,
  updated_at timestamptz not null default now()
);
alter table public.typero_accounts enable row level security;
revoke all on public.typero_accounts from anon, authenticated;
grant select (user_id, username, banned, ban_reason, banned_at, lb_opt_out, anticheat_strikes, updated_at)
  on public.typero_accounts to authenticated;
grant insert (user_id, username, lb_opt_out) on public.typero_accounts to authenticated;
grant update (lb_opt_out, updated_at) on public.typero_accounts to authenticated;

drop policy if exists "read own moderation" on public.typero_accounts;
create policy "read own moderation" on public.typero_accounts for select to authenticated
  using ((select auth.uid()) = user_id);
drop policy if exists "insert own account" on public.typero_accounts;
create policy "insert own account" on public.typero_accounts for insert to authenticated
  with check ((select auth.uid()) = user_id);
drop policy if exists "update own opt out" on public.typero_accounts;
create policy "update own opt out" on public.typero_accounts for update to authenticated
  using ((select auth.uid()) = user_id and banned = false)
  with check ((select auth.uid()) = user_id and banned = false);

-- Persistent SHA-256 blocklist survives account deletion so banned users cannot delete and re-register.
create table if not exists public.typero_blocklist (
  hash text primary key check (hash ~ '^[a-f0-9]{64}$'),
  kind text not null check (kind in ('email', 'username', 'oauth')),
  reason text,
  created_at timestamptz not null default now()
);
alter table public.typero_blocklist enable row level security;
revoke all on public.typero_blocklist from anon, authenticated;

create table if not exists public.typero_saves (
  user_id uuid not null references auth.users(id) on delete cascade,
  device text not null check (length(device) between 1 and 80),
  display_name text not null check (length(display_name) <= 24),
  state jsonb not null check (jsonb_typeof(state) = 'object' and octet_length(state::text) <= 2000000),
  primary key (user_id, device)
);
alter table public.typero_saves enable row level security;
revoke all on public.typero_saves from anon, authenticated;
grant select, insert, update on public.typero_saves to authenticated;
drop policy if exists "sync own saves" on public.typero_saves;
create policy "sync own saves" on public.typero_saves for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

create table if not exists public.typero_scores (
  user_id uuid not null references auth.users(id) on delete cascade,
  run_id text not null check (length(run_id) between 1 and 100),
  display_name text not null check (display_name ~ '^[A-Za-z0-9._-]{2,24}$'),
  wpm integer not null check (wpm between 0 and 450),
  raw_wpm integer check (raw_wpm between 0 and 520),
  accuracy integer not null check (accuracy between 0 and 100),
  char_count integer check (char_count between 0 and 50000),
  duration_ms integer check (duration_ms between 100 and 3600000),
  mode text not null check (length(mode) <= 60),
  created_at timestamptz not null default now(),
  primary key (user_id, run_id)
);
alter table public.typero_scores enable row level security;
revoke all on public.typero_scores from anon, authenticated;
grant select (display_name, wpm, accuracy, mode, created_at) on public.typero_scores to anon, authenticated;
grant insert (user_id, run_id, display_name, wpm, raw_wpm, accuracy, char_count, duration_ms, mode)
  on public.typero_scores to authenticated;

drop policy if exists "read leaderboard" on public.typero_scores;
create policy "read leaderboard" on public.typero_scores for select to anon, authenticated
  using (
    not exists (
      select 1 from public.typero_accounts a
      where a.user_id = typero_scores.user_id and (a.banned = true or a.lb_opt_out = true)
    )
  );

drop policy if exists "submit own scores" on public.typero_scores;
create policy "submit own scores" on public.typero_scores for insert to authenticated
  with check (
    (select auth.uid()) = user_id
    and not exists (
      select 1 from public.typero_accounts a
      where a.user_id = (select auth.uid()) and (a.banned = true or a.lb_opt_out = true)
    )
    and not exists (
      select 1 from public.typero_blocklist b
      where b.hash = encode(digest(lower(trim(typero_scores.display_name)), 'sha256'), 'hex')
    )
  );

create index if not exists typero_score_order on public.typero_scores (wpm desc, accuracy desc, created_at);

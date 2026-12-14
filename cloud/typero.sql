-- Use a Supabase project with GitHub and Google enabled only if you want those sign-in options.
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
  wpm integer not null check (wpm between 0 and 500),
  accuracy integer not null check (accuracy between 0 and 100),
  mode text not null check (length(mode) <= 60),
  created_at timestamptz not null default now(),
  primary key (user_id, run_id)
);
alter table public.typero_scores enable row level security;
revoke all on public.typero_scores from anon, authenticated;
grant select (display_name, wpm, accuracy, mode, created_at) on public.typero_scores to anon, authenticated;
grant insert (user_id, run_id, display_name, wpm, accuracy, mode) on public.typero_scores to authenticated;
drop policy if exists "read leaderboard" on public.typero_scores;
create policy "read leaderboard" on public.typero_scores for select to anon, authenticated using (true);
drop policy if exists "submit own scores" on public.typero_scores;
create policy "submit own scores" on public.typero_scores for insert to authenticated
  with check ((select auth.uid()) = user_id);
create index if not exists typero_score_order on public.typero_scores (wpm desc, accuracy desc, created_at);

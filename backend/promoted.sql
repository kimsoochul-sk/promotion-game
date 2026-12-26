-- Leaderboard for Promoted. Paste all of this into Supabase > SQL Editor > Run.
-- Safe to run again: it keeps existing scores.
-- Browsers can only call the promo_* functions granted at the end, never the tables.

create table if not exists promo_players(
  id uuid primary key,              -- random secret kept in the player's browser; never sent to other players
  name text not null,
  company text,
  team text,                        -- company in lower case without spaces or punctuation, for grouping
  hidden boolean not null default false,  -- set to true in the Table Editor to remove someone from the boards
  created timestamptz not null default now());
create table if not exists promo_runs(
  id uuid primary key default gen_random_uuid(),
  player uuid not null,
  day int not null,
  started timestamptz not null default now(),
  finished timestamptz,
  floors int);
create index if not exists promo_runs_day on promo_runs(day, player);
create index if not exists promo_runs_player on promo_runs(player, day);
alter table promo_players enable row level security;
alter table promo_runs enable row level security;
revoke all on promo_players, promo_runs from public, anon, authenticated;

-- Day 1 is 26 December 2026. Days change at midnight UTC, for everyone at once.
create or replace function promo_today() returns int language sql stable set search_path = '' as
$$ select (now() at time zone 'utc')::date - date '2026-12-25' $$;

-- Replays a run from the position of each dropped floor and returns the floors built.
-- Same whole-number rules as settle() in promoted/index.html: change both together.
create or replace function promo_replay(p_day int, p_xs int[]) returns int
language plpgsql immutable set search_path = '' as $$
declare
  m int := p_day % 7;
  base int := case m when 2 then 2300 when 3 then 1500 else 1900 end;
  tol int := case m when 6 then 25 else 50 end;
  grow int := case m when 1 then 0 when 6 then 400 else 200 end;
  amp int := case m when 5 then 1800 else 1500 end;
  w int := base; l int := -base / 2; bl int; d int; g int;
  streak int := 0; n int := 0; i int; c int := coalesce(cardinality(p_xs), 0);
begin
  if c < 1 or c > 400 then raise exception 'bad run'; end if;
  for i in 1..c loop
    if p_xs[i] is null or p_xs[i] not between -amp and amp then raise exception 'bad run'; end if;
    bl := p_xs[i] - w / 2; d := bl - l;
    if abs(d) >= w - 40 then
      if i < c then raise exception 'bad run'; end if;
      return n;
    end if;
    if abs(d) <= tol then
      streak := streak + 1;
      if streak % 3 = 0 and w < base then g := least(base - w, grow); l := l - g / 2; w := w + g; end if;
    else
      streak := 0; if d > 0 then l := bl; end if; w := w - abs(d);
    end if;
    n := n + 1;
  end loop;
  raise exception 'bad run';  -- every run ends with a miss
end $$;

create or replace function promo_profile(p_player uuid, p_name text, p_company text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  n text := btrim(regexp_replace(coalesce(p_name, ''), '\s+', ' ', 'g'));
  c text := nullif(btrim(regexp_replace(coalesce(p_company, ''), '\s+', ' ', 'g')), '');
  t text := nullif(regexp_replace(lower(coalesce(c, '')), '[[:space:][:punct:]]+', '', 'g'), '');
begin
  if p_player is null or char_length(n) not between 2 and 24 or char_length(c) > 40 then raise exception 'bad name'; end if;
  if (n || ' ' || coalesce(c, '')) ~* '[<>@/\\[:cntrl:]]|https?:|www\.|fuck|nigg(a|er)|faggot|\mcunt|hitler' then raise exception 'bad name'; end if;
  insert into public.promo_players(id, name, company, team) values (p_player, n, case when t is null then null else c end, t)
  on conflict (id) do update set name = excluded.name, company = excluded.company, team = excluded.team;
end $$;

-- Opens one of the day's three attempts.
create or replace function promo_start(p_player uuid, p_day int) returns uuid
language plpgsql security definer set search_path = '' as $$
declare r uuid;
begin
  if p_player is null or p_day is distinct from public.promo_today() then raise exception 'wrong day'; end if;
  perform pg_advisory_xact_lock(hashtext(p_player::text));
  if (select count(*) from public.promo_runs where player = p_player and day = p_day) >= 3 then raise exception 'no attempts left'; end if;
  insert into public.promo_runs(player, day) values (p_player, p_day) returning id into r;
  return r;
end $$;

create or replace function promo_submit(p_player uuid, p_run uuid, p_xs int[]) returns int
language plpgsql security definer set search_path = '' as $$
declare r public.promo_runs; f int;
begin
  select * into r from public.promo_runs where id = p_run and player = p_player for update;
  if not found then raise exception 'no such run'; end if;
  if r.finished is not null then return r.floors; end if;  -- a retry after a lost reply
  if now() - r.started > interval '6 hours' or now() - r.started < cardinality(p_xs) * interval '0.25 seconds' then raise exception 'bad timing'; end if;
  f := public.promo_replay(r.day, p_xs);
  update public.promo_runs set finished = now(), floors = f where id = p_run;
  return f;
end $$;

-- p_board: today | team | companies | career. Returns the top 25, the caller's own row, and the number of entries.
create or replace function promo_board(p_player uuid, p_board text, p_day int) returns json
language sql stable security definer set search_path = '' as $$
  with me as (select team from public.promo_players where id = p_player),
  best as (  -- each named player's best run per day
    select p.id, p.name, p.company, p.team, r.day, max(r.floors) as f
    from public.promo_runs r join public.promo_players p on p.id = r.player
    where r.floors is not null and not p.hidden and (p_board = 'career' or r.day = p_day)
      and (p_board <> 'team' or p.team = (select team from me))
    group by p.id, r.day),
  top5 as (select *, row_number() over (partition by team order by f desc, id) as k from best where p_board = 'companies' and team is not null),
  rows as (
    select name, company, f::bigint as score, 1::bigint as n, id = p_player as you from best where p_board in ('today', 'team')
    union all
    select name, company, sum(f), count(*), id = p_player from best where p_board = 'career' group by id, name, company
    union all
    select min(company), null, sum(f) filter (where k <= 5), count(*), team = (select team from me) from top5 group by team),
  ranked as (select *, rank() over (order by score desc) as rank from rows)
  select json_build_object(
    'total', (select count(*) from ranked),
    'you', (select row_to_json(x) from (select * from ranked where you limit 1) x),
    'top', coalesce((select json_agg(x) from (select * from ranked order by rank, you desc nulls last, name limit 25) x), '[]'::json))
$$;

revoke all on function promo_today(), promo_replay(int, int[]), promo_profile(uuid, text, text), promo_start(uuid, int), promo_submit(uuid, uuid, int[]), promo_board(uuid, text, int) from public, anon, authenticated;
grant execute on function promo_profile(uuid, text, text), promo_start(uuid, int), promo_submit(uuid, uuid, int[]), promo_board(uuid, text, int) to anon, authenticated;
notify pgrst, 'reload schema';

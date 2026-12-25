-- The daily top heists board. As with saves, the table is not exposed: the two public functions are the only way in.
-- The game never sends a loot total. It sends what happened at each lock and the server works out the loot.
create table crackr.heists (
  day         integer not null,          -- days since launch, 2026-12-25 is day 0
  player_hash bytea not null,            -- hash of a random id kept in the player's save
  loot        integer not null,
  run         text not null,             -- see crackr.run_loot
  alias_a     smallint not null check (alias_a between 0 and 39),
  alias_b     smallint not null check (alias_b between 0 and 39),
  posted_at   timestamptz not null default now(),
  primary key (day, player_hash)
);
create index heists_rank on crackr.heists (day, loot desc, posted_at);
create index heists_posted_at on crackr.heists (posted_at);
alter table crackr.heists enable row level security;

-- A run is seven locks in the vault's fixed order, separated by spaces. Each lock is how it ended
-- (w won, k saved by a skeleton key, a alarm, m missed) and the tier, 0 to 4, of each good answer.
-- Returns the loot, or raises when the rules of the game do not allow the run.
create function crackr.run_loot(run text) returns integer
language plpgsql immutable set search_path = '' as $$
declare
  tier_value constant integer[] := array[10000, 25000, 50000, 80000, 100000];
  doubled_mult constant integer[] := array[2, 3, 4];
  lock_text text;
  tiers text;
  held integer;
  loot integer := 0;
begin
  if run is null or run !~ '^(w[0-4]{1,3}|[ak][0-4]{1,2}|m)( (w[0-4]{1,3}|[ak][0-4]{1,2}|m)){6}$'
     or run ~ 'k.*k' then
    raise exception 'bad_run';
  end if;
  foreach lock_text in array pg_catalog.string_to_array(run, ' ') loop
    continue when lock_text = 'm';
    tiers := pg_catalog.substr(lock_text, 2);
    -- Every answer is rarer than the one before, so tiers never go down.
    for i in 2..pg_catalog.length(tiers) loop
      if pg_catalog.substr(tiers, i, 1)::integer < pg_catalog.substr(tiers, i - 1, 1)::integer then
        raise exception 'bad_run';
      end if;
    end loop;
    held := tier_value[pg_catalog.right(tiers, 1)::integer + 1] * doubled_mult[pg_catalog.length(tiers)] / 2;
    loot := loot + case when pg_catalog.left(lock_text, 1) = 'a' then held / 2 else held end;
  end loop;
  return loot;
end $$;

create function crackr.hash_player(player text) returns bytea
language sql immutable set search_path = '' as $$
  select pg_catalog.sha256(pg_catalog.convert_to(player, 'UTF8'))
$$;

-- The day's ten best heists, how many were posted, and the caller's own place if they posted one.
create function public.crackr_board(day integer, player text default null) returns jsonb
language sql stable security definer set search_path = '' as $$
  with mine as (
    select h.* from crackr.heists h
    where h.day = crackr_board.day and h.player_hash = crackr.hash_player(crackr_board.player)
  ), top as (
    select h.* from crackr.heists h where h.day = crackr_board.day
    order by h.loot desc, h.posted_at, h.player_hash limit 10
  )
  select pg_catalog.jsonb_build_object(
    'total', (select count(*) from crackr.heists h where h.day = crackr_board.day),
    'top', coalesce((select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
        'loot', t.loot, 'run', t.run, 'a', t.alias_a, 'b', t.alias_b,
        'me', exists (select 1 from mine m where m.player_hash = t.player_hash))
      order by t.loot desc, t.posted_at, t.player_hash) from top t), '[]'::jsonb),
    'me', (select pg_catalog.jsonb_build_object('loot', m.loot, 'run', m.run, 'a', m.alias_a, 'b', m.alias_b,
        'rank', 1 + (select count(*) from crackr.heists h where h.day = m.day
          and (h.loot > m.loot or (h.loot = m.loot and (h.posted_at, h.player_hash) < (m.posted_at, m.player_hash)))))
      from mine m))
$$;

-- Posts a heist and returns the board. A player's first heist of the day stands: posting again only changes the alias.
create function public.crackr_post(day integer, player text, run text, a integer, b integer) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  launch constant date := date '2026-12-25';
  utc timestamp := now() at time zone 'utc';
begin
  if player is null or player !~ '^[0-9a-f]{32}$' then raise exception 'bad_player'; end if;
  if a is null or b is null or a not between 0 and 39 or b not between 0 and 39 then raise exception 'bad_alias'; end if;
  -- The day must be today somewhere on Earth, with an hour to finish a heist begun before midnight.
  if day is null or day < (utc - interval '13 hours')::date - launch or day > (utc + interval '14 hours')::date - launch then
    raise exception 'bad_day';
  end if;
  if (select count(*) from crackr.heists h where h.posted_at > now() - interval '1 hour') >= 5000 then
    raise exception 'too_many_posts';
  end if;
  insert into crackr.heists (day, player_hash, loot, run, alias_a, alias_b)
    values (crackr_post.day, crackr.hash_player(player), crackr.run_loot(run), run, a, b)
    on conflict on constraint heists_pkey do update set alias_a = excluded.alias_a, alias_b = excluded.alias_b;
  return public.crackr_board(crackr_post.day, player);
end $$;

revoke all on function crackr.run_loot(text), crackr.hash_player(text) from public;
revoke all on function public.crackr_board(integer, text), public.crackr_post(integer, text, text, integer, integer) from public;
grant execute on function public.crackr_board(integer, text), public.crackr_post(integer, text, text, integer, integer) to anon;

-- Visitor stats: how many players reach each step of the day, and nothing about who they are.
-- The browser reports each step at most once a day, and the server only adds one to that day's total.
-- No visitor ids, addresses, answers or times are stored, so there is nothing here to trace to a person.

create table crackr.stats (
  day   integer not null,          -- days since launch, 2026-12-25 is day 0
  event text not null,             -- see public.crackr_count
  n     integer not null default 1,
  primary key (day, event)
);
alter table crackr.stats enable row level security;

-- The key that opens stats.html. Only its hash is kept.
create table crackr.stats_key (
  only_row boolean primary key default true check (only_row),
  key_hash bytea not null
);
alter table crackr.stats_key enable row level security;

create function public.crackr_count(day integer, events text[]) returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  known constant text[] := array['visit', 'new', 'start', 'lock1', 'lock2', 'lock3', 'lock4', 'lock5', 'lock6', 'lock7',
    'practice', 'share'];
  launch constant date := date '2026-12-25';
  utc timestamp := now() at time zone 'utc';
begin
  if events is null or pg_catalog.cardinality(events) not between 1 and 12 or not events <@ known then
    raise exception 'bad_events';
  end if;
  -- The same window as crackr_post: today somewhere on Earth, with an hour to finish a heist begun before midnight.
  if day is null or day < (utc - interval '13 hours')::date - launch or day > (utc + interval '14 hours')::date - launch then
    raise exception 'bad_day';
  end if;
  -- Sorted, so that two calls at once take their row locks in the same order.
  insert into crackr.stats as s (day, event)
    select crackr_count.day, e from (select distinct unnest(events) as e order by e) x
    on conflict on constraint stats_pkey do update set n = s.n + 1;
  return true;
end $$;

-- Every day's totals for the holder of the key, or null for anyone else.
create function public.crackr_stats(key text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select pg_catalog.jsonb_build_object(
    'days', coalesce((select pg_catalog.jsonb_object_agg(d.day, d.counts) from (
      select s.day, pg_catalog.jsonb_object_agg(s.event, s.n) as counts from crackr.stats s group by s.day) d), '{}'::jsonb),
    'posts', coalesce((select pg_catalog.jsonb_object_agg(d.day, d.n) from (
      select h.day, count(*) as n from crackr.heists h group by h.day) d), '{}'::jsonb),
    'accounts', coalesce((select pg_catalog.jsonb_object_agg(d.day, d.n) from (
      select (p.created_at at time zone 'utc')::date - date '2026-12-25' as day, count(*) as n
      from crackr.players p group by 1) d), '{}'::jsonb))
  from crackr.stats_key k
  where k.key_hash = pg_catalog.sha256(pg_catalog.convert_to(crackr_stats.key, 'UTF8'))
$$;

-- Makes a new key, returns it, and retires the old one. For the SQL editor only.
create function crackr.new_stats_key() returns text
language plpgsql set search_path = '' as $$
declare
  key text := pg_catalog.replace(pg_catalog.gen_random_uuid()::text || pg_catalog.gen_random_uuid()::text, '-', '');
begin
  insert into crackr.stats_key (key_hash) values (pg_catalog.sha256(pg_catalog.convert_to(key, 'UTF8')))
    on conflict (only_row) do update set key_hash = excluded.key_hash;
  return key;
end $$;

revoke all on function crackr.new_stats_key() from public;
revoke all on function public.crackr_count(integer, text[]), public.crackr_stats(text) from public, anon, authenticated;
grant execute on function public.crackr_count(integer, text[]), public.crackr_stats(text) to anon;

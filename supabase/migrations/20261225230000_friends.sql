-- Friends: invite links, friendships, and results shared between friends.
-- Results here are private to friends. They are separate from crackr.heists, the public board a player chooses to join.
-- Uses crackr.run_loot from the board migration to check runs and work out the loot.

create table crackr.results (
  code_hash  bytea not null references crackr.players on delete cascade,
  day        integer not null,          -- days since launch, as in crackr.heists
  loot       integer not null,
  run        text not null,             -- see crackr.run_loot
  vault      smallint not null,
  answers    jsonb,                     -- seven lists of positions in the vault's answer lists, or null when unknown
  created_at timestamptz not null default now(),
  primary key (code_hash, day)
);
alter table crackr.results enable row level security;

-- One invite token per player. Anyone holding it can become that player's friend, until it is replaced.
create table crackr.invites (
  code_hash  bytea primary key references crackr.players on delete cascade,
  token      text not null unique
);
alter table crackr.invites enable row level security;

-- A friendship is two rows, one for each side. `id` lets a player point at a friend without learning anything else about them.
create table crackr.friends (
  code_hash   bytea not null references crackr.players on delete cascade,
  friend_hash bytea not null references crackr.players on delete cascade,
  label       text check (pg_catalog.length(label) <= 20), -- this player's own name for the friend, never shown to anyone else
  id          uuid not null unique default pg_catalog.gen_random_uuid(),
  created_at  timestamptz not null default now(),
  primary key (code_hash, friend_hash),
  check (code_hash <> friend_hash)
);
create index friends_friend_hash on crackr.friends (friend_hash);
alter table crackr.friends enable row level security;

create function crackr.player_of(code text) returns bytea
language plpgsql stable set search_path = '' as $$
declare
  me bytea;
begin
  select p.code_hash into me from crackr.players p where p.code_hash = crackr.hash_code(code);
  if me is null then raise exception 'no_account'; end if;
  return me;
end $$;

-- The two alias word positions a player goes by. The board identity comes first; its private id must never leave the server.
create function crackr.alias_of(save jsonb) returns jsonb
language sql immutable set search_path = '' as $$
  select case
    when save->>'board' ~ '^[0-9a-f]{32}[.][0-9]{1,2}[.][0-9]{1,2}$' then pg_catalog.jsonb_build_array(
      pg_catalog.split_part(save->>'board', '.', 2)::integer, pg_catalog.split_part(save->>'board', '.', 3)::integer)
    when save->>'alias' ~ '^[0-9]{1,2}[.][0-9]{1,2}$' then pg_catalog.jsonb_build_array(
      pg_catalog.split_part(save->>'alias', '.', 1)::integer, pg_catalog.split_part(save->>'alias', '.', 2)::integer)
  end
$$;

-- Returns this player's invite token, making one if needed. `replace` makes a new one, so the old link stops working.
create function public.crackr_invite(code text, replace boolean default false) returns text
language plpgsql security definer set search_path = '' as $$
declare
  me bytea := crackr.player_of(code);
  fresh text := pg_catalog.substr(pg_catalog.replace(pg_catalog.gen_random_uuid()::text, '-', ''), 1, 12)
             || pg_catalog.substr(pg_catalog.replace(pg_catalog.gen_random_uuid()::text, '-', ''), 1, 12);
  result text;
begin
  insert into crackr.invites as i (code_hash, token) values (me, fresh)
    on conflict (code_hash) do update
      set token = case when crackr_invite.replace then excluded.token else i.token end
    returning i.token into result;
  return result;
end $$;

-- Who an invite is from, or null when the link no longer works.
create function public.crackr_invite_from(token text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select pg_catalog.jsonb_build_object('alias', crackr.alias_of(p.save))
  from crackr.invites i join crackr.players p using (code_hash)
  where i.token = crackr_invite_from.token
$$;

-- Accepts an invite. Status is one of: ok, already, self, gone, full.
create function public.crackr_befriend(code text, token text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  me bytea := crackr.player_of(code);
  them bytea;
  their_alias jsonb;
  max_friends constant integer := 50;
begin
  select p.code_hash, crackr.alias_of(p.save) into them, their_alias
    from crackr.invites i join crackr.players p using (code_hash)
    where i.token = crackr_befriend.token;
  if them is null then return '{"status": "gone"}'; end if;
  if them = me then return '{"status": "self"}'; end if;
  -- Lock both players in a fixed order, so the limit holds and two people accepting each other at once cannot deadlock.
  perform 1 from crackr.players p where p.code_hash in (me, them) order by p.code_hash for no key update;
  if exists (select 1 from crackr.friends f where f.code_hash = me and f.friend_hash = them) then
    return pg_catalog.jsonb_build_object('status', 'already', 'alias', their_alias);
  end if;
  if (select count(*) from crackr.friends f where f.code_hash = me) >= max_friends
  or (select count(*) from crackr.friends f where f.code_hash = them) >= max_friends then
    return '{"status": "full"}';
  end if;
  insert into crackr.friends (code_hash, friend_hash) values (me, them), (them, me);
  return pg_catalog.jsonb_build_object('status', 'ok', 'alias', their_alias);
end $$;

-- Ends a friendship for both sides.
create function public.crackr_unfriend(code text, friend uuid) returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  me bytea := crackr.player_of(code);
  them bytea;
begin
  select f.friend_hash into them from crackr.friends f where f.id = friend and f.code_hash = me;
  if them is null then return false; end if;
  delete from crackr.friends f
    where (f.code_hash = me and f.friend_hash = them) or (f.code_hash = them and f.friend_hash = me);
  return true;
end $$;

-- Sets this player's own label for a friend. An empty label goes back to the friend's alias.
create function public.crackr_label(code text, friend uuid, label text) returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  me bytea := crackr.player_of(code);
begin
  update crackr.friends f set label = nullif(pg_catalog.left(pg_catalog.btrim(crackr_label.label), 20), '')
    where f.id = friend and f.code_hash = me;
  return found;
end $$;

-- This player's own result for a day and each friend's, plus days won and lost against each friend.
-- Friends' runs and answers are only sent once this player has finished that day's heist.
create function public.crackr_friends(code text, day integer) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  me bytea := crackr.player_of(code);
  mine crackr.results;
begin
  select h.* into mine from crackr.results h where h.code_hash = me and h.day = crackr_friends.day;
  return pg_catalog.jsonb_build_object(
    'me', case when mine.code_hash is not null then pg_catalog.jsonb_build_object(
      'loot', mine.loot, 'run', mine.run, 'vault', mine.vault, 'answers', mine.answers) end,
    'friends', coalesce((
      select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
          'id', f.id, 'alias', crackr.alias_of(p.save), 'label', f.label, 'loot', h.loot, 'vault', h.vault,
          'run', case when mine.code_hash is not null then h.run end,
          'answers', case when mine.code_hash is not null then h.answers end,
          'won', r.won, 'lost', r.lost)
        order by h.loot desc nulls last, f.created_at)
      from crackr.friends f
      join crackr.players p on p.code_hash = f.friend_hash
      left join crackr.results h on h.code_hash = f.friend_hash and h.day = crackr_friends.day
      cross join lateral (
        select count(*) filter (where a.loot > b.loot) as won, count(*) filter (where a.loot < b.loot) as lost
        from crackr.results a join crackr.results b on b.day = a.day and b.code_hash = f.friend_hash
        where a.code_hash = me) r
      where f.code_hash = me), '[]'::jsonb));
end $$;

-- Shares a finished heist with this player's friends and returns crackr_friends. The first result of the day stands.
create function public.crackr_share(code text, day integer, run text, vault integer, answers jsonb default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  me bytea := crackr.player_of(code);
  launch constant date := date '2026-12-25';
  utc timestamp := now() at time zone 'utc';
begin
  -- The same window as crackr_post: today somewhere on Earth, with an hour to finish.
  if day is null or day < (utc - interval '13 hours')::date - launch or day > (utc + interval '14 hours')::date - launch then
    raise exception 'bad_day';
  end if;
  if vault is null or vault not between 0 and 9999 then raise exception 'bad_vault'; end if;
  if answers is not null and answers::text !~ '^\[(\[([0-9]{1,3}(, [0-9]{1,3}){0,2})?\](, )?){7}\]$' then
    raise exception 'bad_answers';
  end if;
  insert into crackr.results (code_hash, day, loot, run, vault, answers)
    values (me, crackr_share.day, crackr.run_loot(run), run, vault, answers)
    on conflict on constraint results_pkey do nothing;
  return public.crackr_friends(code, day);
end $$;

revoke all on function crackr.player_of(text), crackr.alias_of(jsonb) from public;
revoke all on function public.crackr_invite(text, boolean), public.crackr_invite_from(text), public.crackr_befriend(text, text),
  public.crackr_unfriend(text, uuid), public.crackr_label(text, uuid, text), public.crackr_friends(text, integer),
  public.crackr_share(text, integer, text, integer, jsonb) from public;
grant execute on function public.crackr_invite(text, boolean), public.crackr_invite_from(text), public.crackr_befriend(text, text),
  public.crackr_unfriend(text, uuid), public.crackr_label(text, uuid, text), public.crackr_friends(text, integer),
  public.crackr_share(text, integer, text, integer, jsonb) to anon;

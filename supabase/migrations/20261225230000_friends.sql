-- Friends: invite links, friendships, and friends' results for a day.
-- Reads player names (crackr.players.name) and checked results (crackr.heists), which come from the leaderboard migration.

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
  select pg_catalog.jsonb_build_object('name', p.name)
  from crackr.invites i join crackr.players p using (code_hash)
  where i.token = crackr_invite_from.token
$$;

-- Accepts an invite. Status is one of: ok, already, self, gone, full.
create function public.crackr_befriend(code text, token text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  me bytea := crackr.player_of(code);
  them bytea;
  their_name text;
  max_friends constant integer := 50;
begin
  select p.code_hash, p.name into them, their_name
    from crackr.invites i join crackr.players p using (code_hash)
    where i.token = crackr_befriend.token;
  if them is null then return '{"status": "gone"}'; end if;
  if them = me then return '{"status": "self"}'; end if;
  -- Lock both players in a fixed order, so the limit holds and two people accepting each other at once cannot deadlock.
  perform 1 from crackr.players p where p.code_hash in (me, them) order by p.code_hash for no key update;
  if exists (select 1 from crackr.friends f where f.code_hash = me and f.friend_hash = them) then
    return pg_catalog.jsonb_build_object('status', 'already', 'name', their_name);
  end if;
  if (select count(*) from crackr.friends f where f.code_hash = me) >= max_friends
  or (select count(*) from crackr.friends f where f.code_hash = them) >= max_friends then
    return '{"status": "full"}';
  end if;
  insert into crackr.friends (code_hash, friend_hash) values (me, them), (them, me);
  return pg_catalog.jsonb_build_object('status', 'ok', 'name', their_name);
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

-- This player's own result for a day and each friend's, plus days won and lost against each friend.
-- Friends' locks hold their answers, so they are only sent once this player has finished that day's heist.
create function public.crackr_friends(code text, day integer) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  me bytea := crackr.player_of(code);
  mine crackr.heists;
begin
  select h.* into mine from crackr.heists h where h.code_hash = me and h.day = crackr_friends.day;
  return pg_catalog.jsonb_build_object(
    'name', (select p.name from crackr.players p where p.code_hash = me),
    'me', case when mine.code_hash is null then null
          else pg_catalog.jsonb_build_object('loot', mine.loot, 'vault', mine.vault, 'locks', mine.locks) end,
    'friends', coalesce((
      select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
          'id', f.id, 'name', p.name, 'loot', h.loot, 'vault', h.vault,
          'locks', case when mine.code_hash is not null then h.locks end,
          'won', r.won, 'lost', r.lost)
        order by h.loot desc nulls last, f.created_at)
      from crackr.friends f
      join crackr.players p on p.code_hash = f.friend_hash
      left join crackr.heists h on h.code_hash = f.friend_hash and h.day = crackr_friends.day
      cross join lateral (
        select count(*) filter (where a.loot > b.loot) as won, count(*) filter (where a.loot < b.loot) as lost
        from crackr.heists a join crackr.heists b on b.day = a.day and b.code_hash = f.friend_hash
        where a.code_hash = me) r
      where f.code_hash = me), '[]'::jsonb));
end $$;

revoke all on function crackr.player_of(text) from public;
revoke all on function public.crackr_invite(text, boolean), public.crackr_invite_from(text), public.crackr_befriend(text, text),
  public.crackr_unfriend(text, uuid), public.crackr_friends(text, integer) from public;
grant execute on function public.crackr_invite(text, boolean), public.crackr_invite_from(text), public.crackr_befriend(text, text),
  public.crackr_unfriend(text, uuid), public.crackr_friends(text, integer) to anon;

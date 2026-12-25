-- Player saves, keyed by a private safe code. Only a hash of the code is stored.
-- The table sits in a schema the API does not expose; the three functions below are the only way in.
create schema if not exists crackr;
revoke all on schema crackr from public;

create table crackr.players (
  code_hash  bytea primary key,
  save       jsonb not null,
  rev        integer not null default 1,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index players_created_at on crackr.players (created_at);
alter table crackr.players enable row level security;

-- Codes are typed by hand, so case, spaces and dashes do not matter.
create function crackr.hash_code(code text) returns bytea
language sql immutable set search_path = '' as $$
  select pg_catalog.sha256(pg_catalog.convert_to(
    pg_catalog.regexp_replace(pg_catalog.upper(code), '[^A-Z0-9]', '', 'g'), 'UTF8'))
$$;

create function crackr.check_save(save jsonb) returns void
language plpgsql immutable set search_path = '' as $$
begin
  if save is null or pg_catalog.jsonb_typeof(save) <> 'object' or pg_catalog.length(save::text) > 8000 then
    raise exception 'bad_save';
  end if;
end $$;

-- Makes a new account and returns its code. This is the only time the server knows the code.
create function public.crackr_create(save jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  -- 32 characters, leaving out I, L, O and U. 12 of them give 60 random bits.
  alphabet constant text := '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
  bytes bytea := pg_catalog.sha256(pg_catalog.uuid_send(pg_catalog.gen_random_uuid())
                                || pg_catalog.uuid_send(pg_catalog.gen_random_uuid()));
  code text := '';
begin
  perform crackr.check_save(save);
  if (select count(*) from crackr.players p where p.created_at > now() - interval '1 hour') >= 1000 then
    raise exception 'too_many_new_accounts';
  end if;
  for i in 0..11 loop
    if i in (4, 8) then code := code || '-'; end if;
    code := code || pg_catalog.substr(alphabet, pg_catalog.get_byte(bytes, i) % 32 + 1, 1);
  end loop;
  insert into crackr.players (code_hash, save) values (crackr.hash_code(code), save);
  return pg_catalog.jsonb_build_object('code', code, 'rev', 1, 'save', save);
end $$;

-- Returns the save, or null when no account has this code.
create function public.crackr_load(code text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select pg_catalog.jsonb_build_object('rev', p.rev, 'save', p.save)
  from crackr.players p where p.code_hash = crackr.hash_code(code)
$$;

-- Writes only when the caller has seen the latest revision. Otherwise returns that revision to merge.
create function public.crackr_put(code text, base_rev integer, save jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  new_rev integer;
begin
  perform crackr.check_save(save);
  update crackr.players p set save = crackr_put.save, rev = p.rev + 1, updated_at = now()
    where p.code_hash = crackr.hash_code(code) and p.rev = base_rev
    returning p.rev into new_rev;
  if found then
    return pg_catalog.jsonb_build_object('ok', true, 'rev', new_rev);
  end if;
  return public.crackr_load(code) || '{"ok": false}'::jsonb;
end $$;

revoke all on function crackr.hash_code(text), crackr.check_save(jsonb) from public;
revoke all on function public.crackr_create(jsonb), public.crackr_load(text), public.crackr_put(text, integer, jsonb) from public;
grant execute on function public.crackr_create(jsonb), public.crackr_load(text), public.crackr_put(text, integer, jsonb) to anon;

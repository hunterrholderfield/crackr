-- The vault pack store: what is for sale, who bought it, and the packs themselves.
-- As with saves, the tables sit in a schema the API does not expose and the functions below are the only way in.
-- Nothing is for sale until a product is marked active.

create table crackr.products (
  id              text primary key check (id ~ '^[a-z0-9-]{1,40}$'),
  name            text not null,
  blurb           text not null default '',
  price           text not null,               -- as shown to players, such as '$5'. Stripe decides what is charged.
  payment_url     text check (payment_url like 'https://%'),
  payment_link_id text unique,                 -- Stripe's plink_ id, checked when a payment arrives
  active          boolean not null default false,
  position        integer not null default 0,
  vaults          jsonb not null default '[]' check (pg_catalog.jsonb_typeof(vaults) = 'array'),
  constraint can_be_sold check (not active or (payment_url is not null and payment_link_id is not null and vaults <> '[]'))
);

-- One row per account and product. Its ref goes to Stripe in place of the safe code, which must stay private.
create table crackr.orders (
  ref        uuid primary key default gen_random_uuid(),
  code_hash  bytea not null references crackr.players on delete cascade,
  product_id text not null references crackr.products,
  created_at timestamptz not null default now(),
  unique (code_hash, product_id)
);

create table crackr.payments (
  session_id     text primary key,             -- Stripe may report a payment more than once
  ref            uuid not null references crackr.orders on delete cascade,
  payment_intent text,
  paid_at        timestamptz not null default now(),
  refunded_at    timestamptz
);
create index payments_ref on crackr.payments (ref);
create index payments_intent on crackr.payments (payment_intent);

alter table crackr.products enable row level security;
alter table crackr.orders enable row level security;
alter table crackr.payments enable row level security;

create function crackr.owns(hash bytea, product text) returns boolean
language sql stable set search_path = '' as $$
  select exists (
    select 1 from crackr.orders o join crackr.payments p on p.ref = o.ref
    where o.code_hash = hash and o.product_id = product and p.refunded_at is null)
$$;

-- What to show in the store. The code may be null. Packs a player owns stay listed after they leave sale.
create function public.crackr_store(code text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
      'id', s.id, 'name', s.name, 'blurb', s.blurb, 'price', s.price, 'count', pg_catalog.jsonb_array_length(s.vaults), 'owned', s.owned)
    order by s.position, s.id), '[]')
  from (select d.*, code is not null and crackr.owns(crackr.hash_code(code), d.id) as owned from crackr.products d) s
  where s.active or s.owned
$$;

-- Where to pay for a pack. Null when the account or the pack does not exist or the pack is already owned.
create function public.crackr_checkout(code text, product text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  hash bytea := crackr.hash_code(code);
  url text;
  order_ref uuid;
begin
  select d.payment_url into url from crackr.products d where d.id = product and d.active;
  if url is null or not exists (select 1 from crackr.players p where p.code_hash = hash) or crackr.owns(hash, product) then
    return null;
  end if;
  insert into crackr.orders (code_hash, product_id) values (hash, product)
    on conflict (code_hash, product_id) do update set product_id = excluded.product_id
    returning ref into order_ref;
  return pg_catalog.jsonb_build_object('url', url || '?client_reference_id=' || order_ref);
end $$;

-- The vaults in a pack, for its owners only.
create function public.crackr_pack(code text, product text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select d.vaults from crackr.products d where d.id = product and crackr.owns(crackr.hash_code(code), product)
$$;

-- Records a payment Stripe confirmed. False when it matches no order, or was made on another product's link.
create function public.crackr_paid(session_id text, ref text, payment_link text, payment_intent text) returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  order_ref uuid;
begin
  select o.ref into order_ref from crackr.orders o join crackr.products d on d.id = o.product_id
    where o.ref::text = crackr_paid.ref and d.payment_link_id = payment_link;
  if order_ref is null then return false; end if;
  insert into crackr.payments (session_id, ref, payment_intent) values (crackr_paid.session_id, order_ref, crackr_paid.payment_intent)
    on conflict do nothing;
  return true;
end $$;

-- Takes a pack back after a full refund.
create function public.crackr_refunded(payment_intent text) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  update crackr.payments p set refunded_at = coalesce(p.refunded_at, now()) where p.payment_intent = crackr_refunded.payment_intent;
  return found;
end $$;

-- Supabase grants new public functions to everyone by default, so the roles are named here as well as public.
revoke all on function crackr.owns(bytea, text) from public;
revoke all on function public.crackr_store(text), public.crackr_checkout(text, text), public.crackr_pack(text, text),
  public.crackr_paid(text, text, text, text), public.crackr_refunded(text) from public, anon, authenticated;
grant execute on function public.crackr_store(text), public.crackr_checkout(text, text), public.crackr_pack(text, text) to anon;
grant execute on function public.crackr_paid(text, text, text, text), public.crackr_refunded(text) to service_role;

-- Business pages and storefronts (Gherkin file 10): a business's details, the items it sells, and orders.
-- TRUcoin orders hold the buyer's money in the Storefront Escrow system wallet until the buyer accepts
-- delivery, a Kingdom Connect admin settles a dispute, or 7 days pass. Dollar orders are paid outside the
-- app and confirmed by both sides; no money moves in the ledger for them.

alter table organizations add column category text check (category is null or char_length(category) between 1 and 60);
alter table organizations add column address text check (address is null or char_length(address) between 1 and 200);
alter table organizations add column description text check (description is null or char_length(description) <= 2000);

-- An item for sale. Each price is optional, but an item needs at least one. No stock number means it never runs out.
create table store_items (
  id           uuid primary key default gen_random_uuid(),
  org_id       uuid not null references organizations(id) on delete cascade,
  name         text not null check (char_length(name) between 1 and 80),
  description  text not null default '' check (char_length(description) <= 1000),
  price_usd    bigint check (price_usd is null or price_usd > 0),   -- cents
  price_trug   bigint check (price_trug is null or price_trug > 0), -- TRUgv
  price_trut   bigint check (price_trut is null or price_trut > 0), -- TRUtys
  price_truc   bigint check (price_truc is null or price_truc > 0), -- TRUcys
  stock        integer check (stock is null or stock >= 0),
  photo        bytea check (photo is null or octet_length(photo) < 4194304),
  photo_mime   text check (photo_mime is null or photo_mime in ('image/jpeg', 'image/png', 'image/webp', 'image/gif')),
  photo_version integer not null default 0,
  created_at   timestamptz not null default now(),
  deleted_at   timestamptz,
  check (coalesce(price_usd, price_trug, price_trut, price_truc) is not null)
);
create index store_items_org on store_items (org_id) where deleted_at is null;
alter table store_items enable row level security;

create table store_orders (
  id              uuid primary key default gen_random_uuid(),
  item_id         uuid not null references store_items(id),
  org_id          uuid not null references organizations(id),
  buyer_id        uuid not null references accounts(id),              -- the member who placed it
  payer_type      text not null check (payer_type in ('person', 'church', 'business')),
  payer_id        uuid not null,                                      -- whose wallet paid (and gets a refund)
  item_name       text not null,
  qty             integer not null check (qty between 1 and 1000),
  currency        text not null check (currency in ('USD', 'TRUG', 'TRUT', 'TRUC')),
  unit_price      bigint not null check (unit_price > 0),
  total           bigint not null check (total > 0),
  status          text not null check (status in (
                    'escrowed', 'awaiting_usd_payment', 'pending_seller_confirmation', 'awaiting_delivery',
                    'released', 'complete', 'disputed', 'refunded')),
  dispute_reason  text check (dispute_reason is null or char_length(dispute_reason) between 1 and 1000),
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  resolved_at     timestamptz,
  resolved_by     uuid references accounts(id)
);
create index store_orders_org on store_orders (org_id, created_at desc);
create index store_orders_buyer on store_orders (buyer_id, created_at desc);
create index store_orders_escrowed on store_orders (created_at) where status = 'escrowed';
alter table store_orders enable row level security;

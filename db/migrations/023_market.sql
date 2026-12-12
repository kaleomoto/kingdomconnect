-- The peer Market (Gherkin file 16): sell orders, buy orders, trades and the escrow that holds both.

-- Where a member's ID was verified (file 17 fills these in). Trading needs a verified ID from a place
-- where it's open; when it isn't, the Market names the place.
alter table accounts add column id_country text;
alter table accounts add column id_region text;

-- Sell orders hold the seller's tokens, and buy orders the buyer's payment, in the Market Escrow wallets
alter table wallets drop constraint wallets_kind_check;
alter table wallets add constraint wallets_kind_check check (kind in ('main', 'earned', 'jubilee_supply', 'storefront_escrow', 'ad_budget_escrow', 'mint', 'bridge', 'market_escrow'));

-- An order on the book. Quantities are whole TRUgv, TRUtyu or TRUcys; the price is per whole unit, in
-- the token it's paid in (or dollars). escrow is what's still held for the order: for a sell order the
-- tokens, for a buy order the payment (in whole units of pay_in; nothing for dollars).
create table market_orders (
  id          uuid primary key default gen_random_uuid(),
  side        text not null check (side in ('sell', 'buy')),
  account_id  uuid not null references accounts (id),
  token       text not null check (token in ('TRUG', 'TRUT', 'TRUC')),
  pay_in      text not null check (pay_in in ('TRUG', 'TRUT', 'TRUC', 'USD')),
  price       numeric(38, 18) not null check (price > 0),
  original    numeric(40, 0) not null check (original > 0),
  remaining   numeric(40, 0) not null check (remaining >= 0),
  escrow      numeric(40, 0) not null default 0 check (escrow >= 0),
  status      text not null default 'active' check (status in ('active', 'filled', 'cancelled')),
  created_at  timestamptz not null default now(),
  closed_at   timestamptz,
  check (token <> pay_in)
);
create index market_orders_book on market_orders (token, side, price) where status = 'active';
create index market_orders_mine on market_orders (account_id, created_at desc);
alter table market_orders enable row level security;

-- A fill between a seller and a buyer. Trades paid in tokens settle at once. Trades paid in dollars are
-- paid outside the app: the tokens stay in escrow until the seller confirms the money arrived.
-- usd_price is what one whole unit was worth in dollars when it settled; the last one is the token's price.
create table market_trades (
  id             uuid primary key default gen_random_uuid(),
  token          text not null check (token in ('TRUG', 'TRUT', 'TRUC')),
  pay_in         text not null check (pay_in in ('TRUG', 'TRUT', 'TRUC', 'USD')),
  price          numeric(38, 18) not null,
  qty            numeric(40, 0) not null check (qty > 0),
  pay_total      numeric(40, 2) not null,
  seller_id      uuid not null references accounts (id),
  buyer_id       uuid not null references accounts (id),
  sell_order_id  uuid references market_orders (id),
  buy_order_id   uuid references market_orders (id),
  status         text not null check (status in ('settled', 'awaiting_payment', 'payment_sent')),
  usd_price      numeric(38, 18),
  created_at     timestamptz not null default now(),
  settled_at     timestamptz
);
create index market_trades_prices on market_trades (token, settled_at) where status = 'settled';
create index market_trades_open on market_trades (status) where status <> 'settled';
alter table market_trades enable row level security;

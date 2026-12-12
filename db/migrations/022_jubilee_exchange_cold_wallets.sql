-- The TRUtyu → TRUcys exchange and separate (cold) wallets (Gherkin file 15).

-- Every exchange: TRUtyu sent to the Jubilee Supply, TRUcys minted to the member. TRUc on the ledger must
-- match TRUc on BNB Smart Chain, so each exchange waits until the stewards issue the same TRUcys on chain
-- into custody (chain_issued_at); the nightly chain check counts the ones still waiting.
create table jubilee_exchanges (
  id               uuid primary key default gen_random_uuid(),
  account_id       uuid not null references accounts (id),
  tx_id            uuid not null,
  trutys           numeric(40, 0) not null check (trutys > 0),
  trucys           numeric(40, 0) not null check (trucys > 0),
  created_at       timestamptz not null default now(),
  chain_issued_at  timestamptz
);
create index jubilee_exchanges_waiting on jubilee_exchanges (created_at) where chain_issued_at is null;
alter table jubilee_exchanges enable row level security;

-- A cold wallet: separate TRUg, TRUt and TRUc wallets opened with a private key and a password.
-- The key itself is never stored, only its SHA-256 (to find the wallet; keys are long and random) and the
-- password's scrypt hash. system_kind marks the one system wallet that can be connected this way, the
-- Jubilee Supply; its ledger wallets are the system ones. The storefront escrow can never be connected.
create table cold_wallets (
  id             uuid primary key default gen_random_uuid(),
  address        text not null default kc_wallet_address() check (address ~ '^[a-z0-9]{17}$'),
  key_hash       text not null unique check (key_hash ~ '^[0-9a-f]{64}$'),
  password_hash  text not null,
  system_kind    text unique check (system_kind in ('jubilee_supply')),
  created_by     uuid references accounts (id),
  created_at     timestamptz not null default now()
);
create unique index cold_wallets_address on cold_wallets (address);
alter table cold_wallets enable row level security;

-- Which accounts have connected which cold wallets
create table cold_wallet_connections (
  account_id      uuid not null references accounts (id),
  cold_wallet_id  uuid not null references cold_wallets (id),
  connected_at    timestamptz not null default now(),
  primary key (account_id, cold_wallet_id)
);
alter table cold_wallet_connections enable row level security;

-- Cold wallets own ledger wallets of their own
alter table wallets drop constraint wallets_owner_type_check;
alter table wallets add constraint wallets_owner_type_check check (owner_type in ('person', 'church', 'business', 'group', 'system', 'cold'));

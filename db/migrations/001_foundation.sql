-- Kingdom Connect foundation: accounts, .tru names, organizations, the money ledger, posts and loves,
-- the audit log, and the tables the BNB Smart Chain services use. Runs on Supabase Postgres and on PGlite.

-- ── People ────────────────────────────────────────────────────────────────────
create table accounts (
  id               uuid primary key default gen_random_uuid(),
  email            text not null unique check (email = lower(email)),
  password_hash    text not null,
  display_name     text not null check (char_length(display_name) between 1 and 60),
  plan             text not null default 'free' check (plan in ('free', 'basic', 'pro')),
  grants_paid_through date,
  id_verified      boolean not null default false,
  trading_open     boolean not null default false,   -- false = credits mode (file 17)
  created_at       timestamptz not null default now(),
  deleted_at       timestamptz
);

create table sessions (
  token_hash  text primary key,                     -- only a hash of the cookie is stored
  account_id  uuid not null references accounts(id) on delete cascade,
  created_at  timestamptz not null default now(),
  expires_at  timestamptz not null
);
create index sessions_account on sessions (account_id);

-- Kingdom Connect staff roles (admin powers come from here, never from a password in the app)
create table staff_roles (
  account_id  uuid not null references accounts(id) on delete cascade,
  role        text not null check (role in ('admin', 'moderator', 'compliance')),
  granted_at  timestamptz not null default now(),
  primary key (account_id, role)
);

-- ── .tru names: one table for people, churches, businesses and groups ─────────
create table handles (
  handle      text primary key check (handle ~ '^[a-z0-9_]{3,20}$'),
  owner_type  text not null check (owner_type in ('person', 'church', 'business', 'group')),
  owner_id    uuid not null,
  created_at  timestamptz not null default now(),
  unique (owner_type, owner_id)
);

-- ── Churches and businesses ───────────────────────────────────────────────────
create table organizations (
  id          uuid primary key default gen_random_uuid(),
  kind        text not null check (kind in ('church', 'business')),
  name        text not null,
  created_at  timestamptz not null default now(),
  deleted_at  timestamptz
);
-- Admins manage the team and the wallet; treasurers move the wallet's money but can't manage the team
create table org_roles (
  org_id      uuid not null references organizations(id) on delete cascade,
  account_id  uuid not null references accounts(id) on delete cascade,
  role        text not null check (role in ('admin', 'moderator', 'treasurer')),
  primary key (org_id, account_id, role)
);

-- ── The money ledger (Gherkin file 30) ────────────────────────────────────────
-- One wallet per owner per token. System wallets have no owner.
create table wallets (
  id          uuid primary key default gen_random_uuid(),
  owner_type  text not null check (owner_type in ('person', 'church', 'business', 'group', 'system')),
  owner_id    uuid,
  kind        text not null check (kind in ('main', 'earned', 'jubilee_supply', 'storefront_escrow', 'ad_budget_escrow', 'mint', 'bridge')),
  token       text not null check (token in ('TRUG', 'TRUT', 'TRUC')),
  created_at  timestamptz not null default now(),
  check ((owner_type = 'system') = (owner_id is null))
);
create unique index wallets_owned_unique on wallets (owner_type, owner_id, kind, token) where owner_id is not null;
create unique index wallets_system_unique on wallets (kind, token) where owner_type = 'system';

-- Amounts are exact whole numbers of the smallest unit (TRUgv, TRUtys, TRUcys).
-- numeric(40,0), because 21,000,000 TRUc = 2.1 × 10^19 TRUcys is past 64-bit integers.
create table balances (
  wallet_id   uuid primary key references wallets(id),
  amount      numeric(40,0) not null default 0,
  updated_at  timestamptz not null default now()
);

-- The newest transaction's number and hash; locked while a transaction is written so the chain stays in order
create table ledger_head (
  id         int primary key check (id = 1),
  last_seq   bigint not null,
  last_hash  text not null
);
insert into ledger_head values (1, 0, repeat('0', 64));

create table ledger_tx (
  seq              bigint primary key,
  id               uuid not null unique default gen_random_uuid(),
  type             text not null,
  actor_id         uuid,                 -- the account that asked; null for scheduled jobs
  memo             text,
  ref_type         text,
  ref_id           text,
  reverses_tx      uuid references ledger_tx(id),
  idempotency_key  text unique,          -- the same request twice pays once
  created_at       timestamptz not null, -- the server's clock
  prev_hash        text not null,
  hash             text not null unique
);

create table ledger_entries (
  id        bigint generated always as identity primary key,
  tx_seq    bigint not null references ledger_tx(seq),
  wallet_id uuid not null references wallets(id),
  token     text not null,
  amount    numeric(40,0) not null check (amount <> 0)
);
create index ledger_entries_wallet on ledger_entries (wallet_id, tx_seq);
create index ledger_entries_tx on ledger_entries (tx_seq);

-- The ledger only grows: no edits, no deletions, for anyone
create function ledger_only_grows() returns trigger language plpgsql as $$
begin
  raise exception 'The ledger only grows: % on % is not allowed', tg_op, tg_table_name;
end $$;
create trigger ledger_tx_only_grows before update or delete on ledger_tx
  for each row execute function ledger_only_grows();
create trigger ledger_entries_only_grows before update or delete on ledger_entries
  for each row execute function ledger_only_grows();

-- An entry's token must be its wallet's token
create function ledger_entry_token_matches() returns trigger language plpgsql as $$
begin
  if (select token from wallets where id = new.wallet_id) is distinct from new.token then
    raise exception 'Entry token % does not match its wallet', new.token;
  end if;
  return new;
end $$;
create trigger ledger_entry_token before insert on ledger_entries
  for each row execute function ledger_entry_token_matches();

-- Every transaction adds up to zero for each token, checked when the database commits
create function ledger_tx_adds_up() returns trigger language plpgsql as $$
declare bad text;
begin
  select token into bad from ledger_entries where tx_seq = new.tx_seq
    group by token having sum(amount) <> 0 limit 1;
  if bad is not null then
    raise exception 'Ledger transaction % does not add up to zero for %', new.tx_seq, bad;
  end if;
  return null;
end $$;
create constraint trigger ledger_entries_add_up after insert on ledger_entries
  deferrable initially deferred for each row execute function ledger_tx_adds_up();

-- ── Dollars are recorded, but they aren't tokens ──────────────────────────────
create table payments (
  id              uuid primary key default gen_random_uuid(),
  account_id      uuid references accounts(id),
  kind            text not null check (kind in ('card_purchase', 'pledge')),
  amount_cents    bigint not null check (amount_cents > 0),
  processor_ref   text,
  status          text not null default 'pending' check (status in ('pending', 'confirmed', 'failed', 'refunded')),
  ledger_tx       uuid references ledger_tx(id),
  ref_type        text,
  ref_id          text,
  created_at      timestamptz not null default now()
);

-- ── Posts and loves ───────────────────────────────────────────────────────────
create table posts (
  id          uuid primary key default gen_random_uuid(),
  author_type text not null default 'person' check (author_type in ('person', 'church', 'business')),
  author_id   uuid not null,
  actor_id    uuid not null references accounts(id),   -- the person who wrote it
  type        text not null check (type in ('post', 'offer', 'need', 'testimony')),
  content     text not null check (char_length(content) between 1 and 5000),
  group_id    uuid,
  created_at  timestamptz not null default now(),
  deleted_at  timestamptz
);
create index posts_recent on posts (created_at desc) where deleted_at is null;

create table loves (
  id          uuid primary key default gen_random_uuid(),
  post_id     uuid not null references posts(id),
  account_id  uuid not null references accounts(id),
  amount      numeric(40,0) not null check (amount > 0),
  ledger_tx   uuid not null references ledger_tx(id),
  created_at  timestamptz not null default now()
);
create index loves_post on loves (post_id);

-- ── Audit log: who did what, and nobody can edit it ───────────────────────────
create table audit_log (
  id        bigint generated always as identity primary key,
  at        timestamptz not null default now(),
  actor_id  uuid,
  action    text not null,
  detail    jsonb not null default '{}'
);
create trigger audit_log_only_grows before update or delete on audit_log
  for each row execute function ledger_only_grows();

-- ── BNB Smart Chain (Gherkin file 31) ─────────────────────────────────────────
create table chain_anchors (
  id           bigint generated always as identity primary key,
  last_seq     bigint not null,
  ledger_hash  text not null,
  chain_tx     text,
  status       text not null default 'pending' check (status in ('pending', 'sent', 'failed')),
  error        text,
  created_at   timestamptz not null default now()
);

create table deposit_addresses (
  account_id        uuid primary key references accounts(id),
  address           text not null unique,
  derivation_index  integer not null unique
);

create table chain_withdrawals (
  id          uuid primary key default gen_random_uuid(),
  account_id  uuid not null references accounts(id),
  to_address  text not null,
  amount      numeric(40,0) not null check (amount > 0),
  status      text not null check (status in ('review', 'pending', 'sending', 'sent', 'failed')),
  ledger_tx   uuid not null references ledger_tx(id),
  return_tx   uuid references ledger_tx(id),
  chain_tx    text,
  error       text,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create table chain_deposits (
  chain_tx      text not null,
  log_index     integer not null,
  account_id    uuid not null references accounts(id),
  from_address  text,
  amount        numeric(40,0) not null,
  block_number  bigint not null,
  ledger_tx     uuid references ledger_tx(id),
  created_at    timestamptz not null default now(),
  primary key (chain_tx, log_index)                 -- a deposit is credited once
);

create table chain_state (key text primary key, value text not null);

-- ── Only the server touches these tables ──────────────────────────────────────
-- Row-level security with no policies: Supabase's public API keys can't read or write anything.
-- The server connects with its own database role, which owns the tables.
alter table accounts enable row level security;
alter table sessions enable row level security;
alter table staff_roles enable row level security;
alter table handles enable row level security;
alter table organizations enable row level security;
alter table org_roles enable row level security;
alter table wallets enable row level security;
alter table balances enable row level security;
alter table ledger_head enable row level security;
alter table ledger_tx enable row level security;
alter table ledger_entries enable row level security;
alter table payments enable row level security;
alter table posts enable row level security;
alter table loves enable row level security;
alter table audit_log enable row level security;
alter table chain_anchors enable row level security;
alter table deposit_addresses enable row level security;
alter table chain_withdrawals enable row level security;
alter table chain_deposits enable row level security;
alter table chain_state enable row level security;

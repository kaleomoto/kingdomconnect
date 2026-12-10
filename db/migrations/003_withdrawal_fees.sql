-- Members pay the BNB network fee on withdrawals, out of the TRUc they withdraw (Gherkin file 31)

-- Settings an admin changes, such as the TRUc price until the market opens. Changes go in the audit log.
create table settings (
  key         text primary key,
  value       text not null,
  updated_by  uuid references accounts(id),
  updated_at  timestamptz not null default now()
);
alter table settings enable row level security;

-- The fee a member was shown. Confirming uses this quote, once, within its time.
create table withdrawal_quotes (
  id          uuid primary key default gen_random_uuid(),
  account_id  uuid not null references accounts(id),
  to_address  text not null,
  amount      numeric(40,0) not null check (amount > 0),  -- TRUcys leaving the member's wallet
  fee         numeric(40,0) not null check (fee >= 0),    -- TRUcys to the Jubilee Supply
  fee_wei     numeric(40,0) not null,                     -- the network fee in BNB's smallest unit
  bnb_usd     numeric(30,8) not null,
  truc_usd    numeric(30,8) not null,
  created_at  timestamptz not null default now(),
  expires_at  timestamptz not null,
  used_at     timestamptz,
  check (fee < amount)
);
alter table withdrawal_quotes enable row level security;
create index withdrawal_quotes_account on withdrawal_quotes (account_id, created_at desc);

-- chain_withdrawals.amount stays what is sent on chain; the fee is kept beside it
alter table chain_withdrawals add column fee numeric(40,0) not null default 0 check (fee >= 0);
alter table chain_withdrawals add column quote_id uuid unique references withdrawal_quotes(id);

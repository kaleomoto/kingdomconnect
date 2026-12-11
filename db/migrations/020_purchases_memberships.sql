-- Buying TRUgac and Kingdom Pro memberships (Gherkin file 14).
-- Money comes in through a card payment provider. A purchase or plan change is written down first as
-- 'pending'; TRUgv is minted, or the plan starts, only when the provider confirms the payment.

-- One row per TRUgac purchase
create table trugac_purchases (
  id            uuid primary key default gen_random_uuid(),
  account_id    uuid not null references accounts (id),
  usd_cents     bigint not null check (usd_cents > 0),
  trugv_minted  numeric(40, 0) check (trugv_minted >= 0),   -- set when paid; less than bought if the TRUg cap was near
  status        text not null default 'pending' check (status in ('pending', 'paid', 'failed')),
  provider      text not null,                              -- 'test' outside production
  provider_ref  text,                                       -- the provider's id for the payment
  created_at    timestamptz not null default now(),
  paid_at       timestamptz
);
create index trugac_purchases_by_account on trugac_purchases (account_id, created_at desc);
create unique index trugac_purchases_provider_ref on trugac_purchases (provider, provider_ref) where provider_ref is not null;
alter table trugac_purchases enable row level security;

-- A member's paid plan. Kingdom Free has no row. The plan grants its rate for every day up to period_end;
-- a cancelled plan keeps its access until then, and the days after it pay the free rate.
create table memberships (
  account_id    uuid primary key references accounts (id),
  plan          text not null check (plan in ('basic', 'pro')),
  started_on    date not null,
  period_end    date not null check (period_end >= started_on),
  cancelled_at  timestamptz,
  provider      text not null,
  provider_ref  text,                                       -- the provider's subscription id
  updated_at    timestamptz not null default now()
);
alter table memberships enable row level security;

-- Plan changes waiting for the provider to confirm payment
create table membership_orders (
  id            uuid primary key default gen_random_uuid(),
  account_id    uuid not null references accounts (id),
  plan          text not null check (plan in ('basic', 'pro')),
  usd_cents     bigint not null check (usd_cents > 0),
  status        text not null default 'pending' check (status in ('pending', 'paid', 'failed')),
  provider      text not null,
  provider_ref  text,
  created_at    timestamptz not null default now(),
  paid_at       timestamptz
);
create index membership_orders_by_account on membership_orders (account_id, created_at desc);
alter table membership_orders enable row level security;

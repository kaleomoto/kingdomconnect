-- Credits mode and trading by state (Gherkin file 17).
-- Trading (selling for dollars, the Market and the Chain) is on only for ID-verified members whose ID is
-- from a US state that a Kingdom Connect admin has switched on. Everyone else is in credits mode.

-- The US states where trading is on. An admin turns a state on only once Kingdom Connect or a licensed
-- partner is cleared to offer trading there.
create table trading_states (
  region     text primary key,
  opened_by  uuid references accounts (id),
  opened_at  timestamptz not null default now()
);
alter table trading_states enable row level security;

-- Trading opens first in Montana and Hawaii, in that order
insert into trading_states (region, opened_at) values
  ('MT', now() - interval '1 second'),
  ('HI', now());

-- What the ID check keeps: the result only (verified, legal name, country, state, when and which
-- provider). Never the ID number or a picture of the document.
alter table accounts add column id_legal_name text;
alter table accounts add column id_verified_at timestamptz;
alter table accounts add column id_provider text;

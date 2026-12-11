-- Wallet addresses (Gherkin file 12): every member and page has one base address, 17 lower-case letters and
-- digits. Each token shows it with its own prefix (TRUg-, TRUt-, TRUc-), and the Chain search accepts any form.
-- Addresses are public, so a plain random() is enough; the unique index guards against the (tiny) chance of a repeat.
create function kc_wallet_address() returns text
language sql volatile set search_path = public, pg_temp
as $$
  select string_agg(substr('abcdefghijklmnopqrstuvwxyz0123456789', 1 + floor(random() * 36)::int, 1), '')
  from generate_series(1, 17)
$$;

-- A volatile default gives every existing row its own address as the column is added
alter table accounts add column wallet_address text not null default kc_wallet_address()
  check (wallet_address ~ '^[a-z0-9]{17}$');
create unique index accounts_wallet_address on accounts (wallet_address);

alter table organizations add column wallet_address text not null default kc_wallet_address()
  check (wallet_address ~ '^[a-z0-9]{17}$');
create unique index organizations_wallet_address on organizations (wallet_address);

-- Signing in with Google or Apple (Gherkin file 01)

-- An account made with Google or Apple has no password until the member sets one
alter table accounts alter column password_hash drop not null;

-- Who Google or Apple says a member is. subject is the provider's own permanent ID for the person.
create table account_identities (
  provider    text not null check (provider in ('google', 'apple')),
  subject     text not null,
  account_id  uuid not null references accounts(id) on delete cascade,
  email       text,
  created_at  timestamptz not null default now(),
  primary key (provider, subject),
  unique (account_id, provider)
);
alter table account_identities enable row level security;

-- Someone Google or Apple confirmed, who still has to choose a name and .tru username
create table pending_identities (
  id              uuid primary key default gen_random_uuid(),
  provider        text not null check (provider in ('google', 'apple')),
  subject         text not null,
  email           text not null,
  suggested_name  text,
  created_at      timestamptz not null default now(),
  expires_at      timestamptz not null
);
alter table pending_identities enable row level security;

-- A sign-in in progress, kept on the server so nothing the browser sends can change it.
-- The browser holds only the state, in a cookie, to prove the reply belongs to the sign-in it started.
create table oauth_flows (
  state               text primary key,
  provider            text not null check (provider in ('google', 'apple')),
  code_verifier       text,
  nonce               text not null,
  connect_account_id  uuid references accounts(id) on delete cascade,  -- set when a signed-in member connects a provider
  next_path           text not null default '/feed',
  created_at          timestamptz not null default now(),
  expires_at          timestamptz not null
);
alter table oauth_flows enable row level security;

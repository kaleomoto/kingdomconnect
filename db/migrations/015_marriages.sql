-- Married couples (Gherkin file 08): two members link their profiles once both agree. A request is
-- pending until the other person confirms; each person is in at most one marriage, pending or linked.
create table marriages (
  id              uuid primary key default gen_random_uuid(),
  husband_id      uuid not null references accounts(id) on delete cascade,
  wife_id         uuid not null references accounts(id) on delete cascade,
  requested_by    uuid not null references accounts(id) on delete cascade,
  status          text not null default 'pending' check (status in ('pending', 'linked')),
  -- Both spouses share this: Connect on either profile starts one group chat with both of them
  couple_connect  boolean not null default false,
  -- The requester is told once that the other person confirmed
  announced       boolean not null default false,
  created_at      timestamptz not null default now(),
  linked_at       timestamptz,
  check (husband_id <> wife_id),
  check (requested_by in (husband_id, wife_id))
);
alter table marriages enable row level security;

-- One row per spouse, so nobody can be in two marriages whichever role they hold
create table marriage_spouses (
  account_id   uuid primary key references accounts(id) on delete cascade,
  marriage_id  uuid not null references marriages(id) on delete cascade
);
create index marriage_spouses_marriage on marriage_spouses (marriage_id);
alter table marriage_spouses enable row level security;

-- A post from the marriage is still written by the spouse who posted it (loves and money go to them)
alter table posts add column marriage_id uuid references marriages(id) on delete set null;
create index posts_marriage on posts (marriage_id) where marriage_id is not null;

-- Each member has one couple chat per marriage, which both spouses' Connect buttons reopen
alter table chats add column couple_key text unique;

-- Marriage requests and confirmations show in Activity
alter table notifications drop constraint notifications_kind_check;
alter table notifications add constraint notifications_kind_check check (kind in ('tag', 'reply', 'marriage'));

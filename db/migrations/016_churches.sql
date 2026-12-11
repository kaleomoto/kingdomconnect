-- Church pages (Gherkin file 09): claims, live streams, weekly services, and deleting and restoring pages.

-- A church listed by Kingdom Connect has no admin until someone claims it and an admin approves the claim.
-- Pages members make themselves are theirs from the start.
alter table organizations add column claimed boolean not null default true;
alter table organizations add column website text check (website is null or char_length(website) between 3 and 200);
-- "Go live": the stream link and when it started (it shows as live for 4 hours, or until ended)
alter table organizations add column stream_url text check (stream_url is null or char_length(stream_url) between 8 and 500);
alter table organizations add column live_started_at timestamptz;
-- A Kingdom Connect admin's deletion: why, and who did it
alter table organizations add column deleted_reason text;
alter table organizations add column deleted_by uuid references accounts(id);

-- Weekly services, in the church's own time zone. Minutes after midnight; the end is after the start.
create table church_services (
  id          uuid primary key default gen_random_uuid(),
  org_id      uuid not null references organizations(id) on delete cascade,
  day         smallint not null check (day between 0 and 6), -- 0 is Sunday
  starts_at   smallint not null check (starts_at between 0 and 1439),
  ends_at     smallint not null check (ends_at between 1 and 1440),
  name        text not null check (char_length(name) between 1 and 60),
  check (ends_at > starts_at)
);
create index church_services_org on church_services (org_id);
alter table church_services enable row level security;

-- Someone who runs a listed church asks to become its admin. One pending claim per church per person.
create table church_claims (
  id           uuid primary key default gen_random_uuid(),
  org_id       uuid not null references organizations(id) on delete cascade,
  account_id   uuid not null references accounts(id) on delete cascade,
  website      text not null check (char_length(website) between 3 and 200),
  status       text not null default 'pending' check (status in ('pending', 'approved', 'denied')),
  deny_reason  text,
  created_at   timestamptz not null default now(),
  decided_at   timestamptz,
  decided_by   uuid references accounts(id)
);
create unique index church_claims_one_pending on church_claims (org_id, account_id) where status = 'pending';
alter table church_claims enable row level security;

-- A deleted church's admins can ask Kingdom Connect to bring it back
create table church_petitions (
  id           uuid primary key default gen_random_uuid(),
  org_id       uuid not null references organizations(id) on delete cascade,
  account_id   uuid not null references accounts(id) on delete cascade,
  message      text not null check (char_length(message) between 1 and 1000),
  status       text not null default 'pending' check (status in ('pending', 'approved', 'denied')),
  created_at   timestamptz not null default now(),
  decided_at   timestamptz,
  decided_by   uuid references accounts(id)
);
create unique index church_petitions_one_pending on church_petitions (org_id, account_id) where status = 'pending';
alter table church_petitions enable row level security;

-- Members and supporters hear when their church goes live
alter table notifications drop constraint notifications_kind_check;
alter table notifications add constraint notifications_kind_check check (kind in ('tag', 'reply', 'marriage', 'live'));

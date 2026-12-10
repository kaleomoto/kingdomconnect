-- Profiles, Supporters and Supporting (Gherkin file 02) and profile setup after joining (file 01)

-- What a profile shows. The bio limit (150 characters, an emoji counting as one) is checked in the app;
-- the database only stops anything far past it.
alter table accounts add column bio text not null default '' check (char_length(bio) <= 1000);
alter table accounts add column job_title text not null default '' check (char_length(job_title) <= 60);
alter table accounts add column website text not null default '' check (char_length(website) <= 100);
-- 'auto' means from where the profile says they live; otherwise a time zone name like Pacific/Honolulu
alter table accounts add column time_zone text not null default 'auto' check (char_length(time_zone) between 1 and 64);
-- Goes up by one each time the photo changes, so browsers fetch the new one
alter table accounts add column photo_version integer not null default 0;

-- A profile photo: a centered square JPEG, at most 1024 pixels across and 300 KB
create table profile_photos (
  account_id  uuid primary key references accounts(id) on delete cascade,
  image       bytea not null check (octet_length(image) <= 307200),
  updated_at  timestamptz not null default now()
);
alter table profile_photos enable row level security;

-- Churches a member belongs to, in the order their profile shows them. The first is their primary church.
create table church_members (
  account_id  uuid not null references accounts(id) on delete cascade,
  org_id      uuid not null references organizations(id) on delete cascade,
  position    smallint not null check (position between 1 and 10),
  joined_at   timestamptz not null default now(),
  primary key (account_id, org_id),
  unique (account_id, position)
);
create index church_members_org on church_members (org_id);
alter table church_members enable row level security;

-- Sending a love makes you a supporter. Supporting is read from this same table, so the two lists always agree.
-- Only the supporter can remove their row.
create table supports (
  supporter_id  uuid not null references accounts(id) on delete cascade,
  target_type   text not null check (target_type in ('person', 'church', 'business')),
  target_id     uuid not null,
  created_at    timestamptz not null default now(),
  primary key (supporter_id, target_type, target_id)
);
create index supports_target on supports (target_type, target_id);
alter table supports enable row level security;

-- Everyone who already loved a post supports its author
insert into supports (supporter_id, target_type, target_id, created_at)
select l.account_id, p.author_type, p.author_id, min(l.created_at)
from loves l join posts p on p.id = l.post_id
where not (p.author_type = 'person' and p.author_id = l.account_id)
group by l.account_id, p.author_type, p.author_id
on conflict do nothing;

-- Up to 100 accounts a member features, numbered, at the top of their Supporting or Supporters list
create table support_pins (
  account_id   uuid not null references accounts(id) on delete cascade,
  list         text not null check (list in ('supporting', 'supporters')),
  slot         smallint not null check (slot between 1 and 100),
  pinned_type  text not null check (pinned_type in ('person', 'church', 'business')),
  pinned_id    uuid not null,
  primary key (account_id, list, slot),
  unique (account_id, list, pinned_type, pinned_id)
);
alter table support_pins enable row level security;

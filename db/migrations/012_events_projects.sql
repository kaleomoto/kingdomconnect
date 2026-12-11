-- Events, RSVPs and community projects (Gherkin file 05)

-- An event or project carries its title in its own details, so its description may be left empty
alter table posts drop constraint posts_content_check;
alter table posts add constraint posts_content_check check (
  char_length(content) <= 5000 and (char_length(content) >= 1 or type in ('event', 'project')));

-- An event: a day, a start time, optional end time, place and capacity.
-- `day` is the picked date; older events kept the date exactly as typed in `date_text`.
create table post_events (
  post_id      uuid primary key references posts(id) on delete cascade,
  title        text not null check (char_length(title) between 1 and 120),
  day          date,
  date_text    text check (date_text is null or char_length(date_text) between 1 and 80),
  start_time   text not null check (char_length(start_time) between 1 and 20),
  end_time     text check (end_time is null or char_length(end_time) <= 20),
  venue        text check (venue is null or char_length(venue) <= 120),
  address      text check (address is null or char_length(address) <= 200),
  capacity     int check (capacity is null or capacity > 0),
  rsvp_public  boolean not null default false,
  check (day is not null or date_text is not null)
);
alter table post_events enable row level security;
create index post_events_day on post_events (day) where day is not null;

-- One RSVP per person per event
create table event_rsvps (
  post_id     uuid not null references posts(id) on delete cascade,
  account_id  uuid not null references accounts(id) on delete cascade,
  created_at  timestamptz not null default now(),
  primary key (post_id, account_id)
);
alter table event_rsvps enable row level security;

-- A project: a funding goal in one currency (a whole number of TRUgv, TRUgac, TRUtyu, TRUcys or dollars)
create table post_projects (
  post_id   uuid primary key references posts(id) on delete cascade,
  title     text not null check (char_length(title) between 1 and 120),
  goal      numeric(40,0) not null check (goal > 0),
  currency  text not null check (currency in ('TRUgv', 'TRUgac', 'TRUtyu', 'TRUcys', 'USD'))
);
alter table post_projects enable row level security;

-- Each gift to a project. TRUcoin gifts moved on the ledger (amount in the token's stored unit:
-- TRUgv, TRUtys or TRUcys); dollar pledges were paid outside the app (amount in whole dollars).
create table project_backings (
  id          uuid primary key default gen_random_uuid(),
  post_id     uuid not null references posts(id) on delete cascade,
  backer_type text not null check (backer_type in ('person', 'church', 'business')),
  backer_id   uuid not null,
  actor_id    uuid not null references accounts(id),
  unit        text not null check (unit in ('trugv', 'trutyu', 'trucys', 'usd')),
  amount      numeric(40,0) not null check (amount > 0),
  ledger_tx   uuid references ledger_tx(id),
  created_at  timestamptz not null default now(),
  check ((unit = 'usd') = (ledger_tx is null))
);
alter table project_backings enable row level security;
create index project_backings_post on project_backings (post_id);
create index project_backings_backer on project_backings (backer_type, backer_id);

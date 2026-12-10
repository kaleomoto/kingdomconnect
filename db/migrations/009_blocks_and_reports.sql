-- Blocking (Gherkin files 02 and 23) and reports of time or money fraud (files 02 and 20)

-- Blocking is one-directional and only about what the blocker sees: the blocked account's posts,
-- matches and search results disappear for them. Nothing changes for the blocked account.
create table blocks (
  blocker_id    uuid not null references accounts(id) on delete cascade,
  blocked_type  text not null check (blocked_type in ('person', 'church', 'business')),
  blocked_id    uuid not null,
  created_at    timestamptz not null default now(),
  primary key (blocker_id, blocked_type, blocked_id)
);
alter table blocks enable row level security;

-- A member's report that someone logged time they didn't work, or took money and didn't deliver.
-- It goes to the review team; the reported person isn't told who sent it.
create table fraud_reports (
  id           uuid primary key default gen_random_uuid(),
  reporter_id  uuid not null references accounts(id) on delete cascade,
  subject_id   uuid not null references accounts(id) on delete cascade,
  reason       text not null check (reason in ('time', 'job', 'witness', 'payment', 'other')),
  -- Reports are never word-filtered: they may need to quote what was said
  details      text not null check (char_length(details) between 1 and 2000),
  status       text not null default 'open' check (status in ('open', 'closed')),
  created_at   timestamptz not null default now(),
  closed_at    timestamptz,
  check (reporter_id <> subject_id)
);
-- One open report per person about another
create unique index fraud_reports_one_open on fraud_reports (reporter_id, subject_id) where status = 'open';
alter table fraud_reports enable row level security;

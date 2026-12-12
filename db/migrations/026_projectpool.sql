-- ProjectPool timers and Proof of Act (Gherkin file 19). Job weights are in src/lib/job-weights-data.js;
-- this keeps admin changes to them, members' timers and personal timers, and the claims witnesses review.

-- An admin's change to a job's weight, and every change ever made
create table job_weight_overrides (
  name        text primary key check (name = lower(name) and char_length(name) between 1 and 60),
  weight      integer not null check (weight between 1 and 100),
  changed_by  uuid references accounts (id),
  changed_at  timestamptz not null default now()
);
alter table job_weight_overrides enable row level security;

create table job_weight_log (
  id          uuid primary key default gen_random_uuid(),
  name        text not null,
  old_weight  integer not null,
  new_weight  integer not null check (new_weight between 1 and 100),
  changed_by  uuid references accounts (id),
  changed_at  timestamptz not null default now()
);
alter table job_weight_log enable row level security;

-- Personal timers a member added for themselves ("Choir practice")
create table personal_timers (
  account_id  uuid not null references accounts (id) on delete cascade,
  name        text not null check (char_length(name) between 2 and 40),
  created_at  timestamptz not null default now(),
  primary key (account_id, name)
);
alter table personal_timers enable row level security;

-- A timer with time on it that hasn't been claimed yet. Its weight is fixed when it first starts, so an
-- admin's change reaches timers started afterwards. Time is kept as milliseconds before the current run,
-- plus when the current run began: the time is read from the clock, never counted up by the page.
create table timers (
  account_id      uuid not null references accounts (id) on delete cascade,
  name            text not null,
  kind            text not null check (kind in ('offer', 'personal')),
  weight          integer not null check (weight between 1 and 100),
  elapsed_ms      bigint not null default 0 check (elapsed_ms >= 0),
  run_started_at  timestamptz,           -- set while running
  first_started   timestamptz not null default now(),
  claiming        boolean not null default false,   -- stopped to claim, choosing a witness
  primary key (account_id, name)
);
-- Only one timer runs at a time
create unique index timers_one_running on timers (account_id) where run_started_at is not null;
alter table timers enable row level security;

-- A Proof of Act claim: the time a member gave, sent to a witness who approves or rejects it.
-- Approval mints the TRUtyu earned (less any TRUtyu owed from a reversed claim).
create table time_claims (
  id          uuid primary key default gen_random_uuid(),
  account_id  uuid not null references accounts (id) on delete cascade,
  name        text not null,
  kind        text not null check (kind in ('offer', 'personal')),
  weight      integer not null,
  ms          bigint not null check (ms > 0),
  earned      numeric(40, 0) not null check (earned >= 0),   -- whole TRUtyu
  started_at  timestamptz not null,
  ended_at    timestamptz not null,
  witness_id  uuid not null references accounts (id),
  status      text not null default 'pending' check (status in ('pending', 'approved', 'rejected', 'reversed')),
  note        text check (char_length(note) <= 500),
  reported    boolean not null default false,
  minted      numeric(40, 0),         -- TRUtyu minted on approval
  debt_paid   numeric(40, 0),         -- TRUtyu kept back for what was owed
  ledger_tx   uuid references ledger_tx (id),
  created_at  timestamptz not null default now(),
  decided_at  timestamptz,
  check (witness_id <> account_id)
);
create index time_claims_account on time_claims (account_id, created_at desc);
create index time_claims_witness on time_claims (witness_id, status);
alter table time_claims enable row level security;

-- TRUtyu a member owes from a claim reversed after it was minted; it comes out of their next approvals
create table time_debts (
  account_id  uuid primary key references accounts (id) on delete cascade,
  trutyu      numeric(40, 0) not null default 0 check (trutyu >= 0),
  updated_at  timestamptz not null default now()
);
alter table time_debts enable row level security;

-- Members hear when a witness verifies or rejects their Proof of Act
alter table notifications drop constraint notifications_kind_check;
alter table notifications add constraint notifications_kind_check check (kind in ('tag', 'reply', 'marriage', 'live', 'testimonial', 'prayer', 'work'));

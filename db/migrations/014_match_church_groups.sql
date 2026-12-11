-- MatchConnect's church groups (Gherkin file 06): one group per church a member lists on their profile.
-- Each church's group has its own switch; no row means allowed. Off hides the group and hides the
-- member from it.
create table match_church_settings (
  account_id  uuid not null references accounts(id) on delete cascade,
  org_id      uuid not null references organizations(id) on delete cascade,
  allowed     boolean not null,
  updated_at  timestamptz not null default now(),
  primary key (account_id, org_id)
);
alter table match_church_settings enable row level security;

-- Boosts, paid views, targeted campaigns and the Sabbath (Gherkin file 18).
-- Every ad charge goes into the Jubilee Supply, which pays ID-verified viewers 50% of it, rounded up.

-- A post can carry several boosts, each a budget and a bid per view; the highest bid is spent first.
-- The same payer adding to the same bid on the same post tops up that boost.
alter table post_boosts drop constraint post_boosts_pkey;
alter table post_boosts add column id uuid not null default gen_random_uuid();
alter table post_boosts add primary key (id);
alter table post_boosts add constraint post_boosts_bid_max check (bid <= 10000);
alter table post_boosts add column created_by uuid references accounts (id);
create index post_boosts_post on post_boosts (post_id);

-- A targeted campaign: a budget spent on the members in some cities who list some offers or needs.
-- Each person in the audience is reached at most once.
create table ad_campaigns (
  id          uuid primary key default gen_random_uuid(),
  post_id     uuid not null references posts (id) on delete cascade,
  payer_type  text not null check (payer_type in ('person', 'church', 'business')),
  payer_id    uuid not null,
  created_by  uuid not null references accounts (id),
  cities      jsonb not null default '[]',   -- [{city, region, country}]
  needs       text[] not null default '{}',
  offers      text[] not null default '{}',
  audience    integer not null check (audience > 0),  -- how many matched when it launched
  budget      numeric(40, 0) not null check (budget > 0),
  bid         numeric(40, 0) not null default 1 check (bid between 1 and 10000),
  spent       numeric(40, 0) not null default 0 check (spent >= 0),
  refunded    numeric(40, 0) not null default 0 check (refunded >= 0),
  status      text not null default 'active' check (status in ('active', 'completed', 'cancelled')),
  ledger_tx   uuid not null references ledger_tx (id),
  created_at  timestamptz not null default now(),
  closed_at   timestamptz,
  check (spent + refunded <= budget)
);
alter table ad_campaigns enable row level security;
create index ad_campaigns_post on ad_campaigns (post_id) where status = 'active';

-- Where the feed placed a member's ads, spaced out among regular posts. Only these views can be paid:
-- ads that didn't fit show at the end as ordinary posts and aren't charged.
create table ad_slots (
  viewer_id  uuid not null references accounts (id) on delete cascade,
  post_id    uuid not null references posts (id) on delete cascade,
  shown_at   timestamptz not null default now(),
  primary key (viewer_id, post_id)
);
alter table ad_slots enable row level security;

-- A paid view: what the advertiser was charged and what the viewer earned from the Jubilee Supply.
-- Each person is charged for once per boosted post, and once per campaign.
create table ad_views (
  id           uuid primary key default gen_random_uuid(),
  viewer_id    uuid not null references accounts (id) on delete cascade,
  post_id      uuid not null references posts (id) on delete cascade,
  boost_id     uuid references post_boosts (id),
  campaign_id  uuid references ad_campaigns (id),
  charge       numeric(40, 0) not null check (charge > 0),
  earned       numeric(40, 0) not null default 0 check (earned >= 0),
  ledger_tx    uuid not null references ledger_tx (id),
  created_at   timestamptz not null default now(),
  check ((boost_id is null) <> (campaign_id is null))
);
alter table ad_views enable row level security;
create unique index ad_views_once_per_post on ad_views (viewer_id, post_id) where boost_id is not null;
create unique index ad_views_once_per_campaign on ad_views (viewer_id, campaign_id) where campaign_id is not null;
create index ad_views_viewer on ad_views (viewer_id, created_at);

-- Ad checks: viewing that looks like farming pauses the viewer's ad earnings until an admin reviews it
create table ad_reviews (
  id             uuid primary key default gen_random_uuid(),
  account_id     uuid not null references accounts (id) on delete cascade,
  status         text not null default 'open' check (status in ('open', 'cleared', 'misuse')),
  reasons        jsonb not null,
  paid_day       integer not null default 0,
  engaged_day    integer not null default 0,
  opened_at      timestamptz not null default now(),
  resolved_by    uuid references accounts (id),
  resolved_at    timestamptz,
  returned       numeric(40, 0) not null default 0,
  blocked_until  timestamptz
);
alter table ad_reviews enable row level security;
create unique index ad_reviews_one_open on ad_reviews (account_id) where status = 'open';

-- After confirmed misuse, a member's ad earnings stay off until this date
alter table accounts add column ad_earnings_blocked_until timestamptz;

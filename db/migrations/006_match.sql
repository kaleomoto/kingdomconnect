-- MatchConnect (Gherkin file 06): offers and needs, where people are, and which groups they allow

-- Where a member or page is, for the city, state/region and country groups
alter table accounts add column city text check (city is null or char_length(city) between 1 and 80);
alter table accounts add column region text check (region is null or char_length(region) between 1 and 80);
alter table accounts add column country text check (country is null or char_length(country) between 2 and 8);
alter table organizations add column city text check (city is null or char_length(city) between 1 and 80);
alter table organizations add column region text check (region is null or char_length(region) between 1 and 80);
alter table organizations add column country text check (country is null or char_length(country) between 2 and 8);

-- Items members added under a category; everyone browsing that category sees them
create table match_items (
  item        text primary key check (item = lower(item) and char_length(item) between 2 and 40),
  category    text not null,
  added_by    uuid references accounts(id) on delete set null,
  created_at  timestamptz not null default now()
);
alter table match_items enable row level security;

-- What each person, church or business offers and needs
create table offers_needs (
  owner_type  text not null check (owner_type in ('person', 'church', 'business')),
  owner_id    uuid not null,
  kind        text not null check (kind in ('offer', 'need')),
  item        text not null check (char_length(item) between 2 and 40),
  created_at  timestamptz not null default now(),
  primary key (owner_type, owner_id, kind, item)
);
alter table offers_needs enable row level security;
create index offers_needs_item on offers_needs (lower(item));

-- Which groups a member allows matching in. Off means they don't see that group and aren't shown in it.
create table match_settings (
  account_id  uuid primary key references accounts(id) on delete cascade,
  city        boolean not null default true,
  region      boolean not null default true,
  country     boolean not null default true,
  app_wide    boolean not null default true,
  updated_at  timestamptz not null default now()
);
alter table match_settings enable row level security;

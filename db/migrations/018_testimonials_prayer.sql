-- Testimonials, prayer requests and the Today row (Gherkin file 11).

-- A testimonial a member leaves on a person's profile, a church page or a business page. Marking it
-- favorable or unfavorable is optional. The page's owner can pin some, as many as their plan allows.
create table testimonials (
  id           uuid primary key default gen_random_uuid(),
  target_type  text not null check (target_type in ('person', 'church', 'business')),
  target_id    uuid not null,
  author_id    uuid not null references accounts(id) on delete cascade,
  content      text not null check (char_length(content) between 1 and 2000),
  sentiment    text check (sentiment in ('favorable', 'unfavorable')),
  pinned_at    timestamptz,
  created_at   timestamptz not null default now(),
  deleted_at   timestamptz
);
create index testimonials_target on testimonials (target_type, target_id, created_at desc) where deleted_at is null;
alter table testimonials enable row level security;

create table testimonial_replies (
  id              uuid primary key default gen_random_uuid(),
  testimonial_id  uuid not null references testimonials(id) on delete cascade,
  author_id       uuid not null references accounts(id) on delete cascade,
  content         text not null check (char_length(content) between 1 and 1000),
  created_at      timestamptz not null default now()
);
create index testimonial_replies_of on testimonial_replies (testimonial_id, created_at);
alter table testimonial_replies enable row level security;

-- A prayer request shows in the Today row for 24 hours, with or without the member's name
create table prayer_requests (
  id          uuid primary key default gen_random_uuid(),
  author_id   uuid not null references accounts(id) on delete cascade,
  body        text not null check (char_length(body) between 5 and 280),
  anonymous   boolean not null default false,
  created_at  timestamptz not null default now(),
  removed_at  timestamptz
);
create index prayer_requests_recent on prayer_requests (created_at desc) where removed_at is null;
alter table prayer_requests enable row level security;

-- Who prayed for each request (once each)
create table prayers (
  request_id  uuid not null references prayer_requests(id) on delete cascade,
  account_id  uuid not null references accounts(id) on delete cascade,
  created_at  timestamptz not null default now(),
  primary key (request_id, account_id)
);
alter table prayers enable row level security;

-- Members hear about testimonials on their profile and prayers for their requests
alter table notifications drop constraint notifications_kind_check;
alter table notifications add constraint notifications_kind_check check (kind in ('tag', 'reply', 'marriage', 'live', 'testimonial', 'prayer'));

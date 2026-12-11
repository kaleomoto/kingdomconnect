-- The home feed (Gherkin file 03): five kinds of post, photos, boosts, views and fulfilled needs

-- Events and projects join offers, needs and testimonies ('post' is a plain post).
-- Their dates, places and funding goals come with file 05.
alter table posts drop constraint posts_type_check;
alter table posts add constraint posts_type_check check (type in ('post', 'offer', 'need', 'testimony', 'event', 'project'));

-- A need its poster (or the page's admins) marked as met; everyone sees it
alter table posts add column fulfilled_at timestamptz;
alter table posts add column fulfilled_by uuid references accounts(id);
alter table posts add constraint posts_fulfilled_needs_only check (fulfilled_at is null or type = 'need');

-- One photo per post, under 4 MB, kept as sent (JPEG, PNG, WebP or GIF; checked by its first bytes)
create table post_photos (
  post_id   uuid primary key references posts(id) on delete cascade,
  mime      text not null check (mime in ('image/jpeg', 'image/png', 'image/webp', 'image/gif')),
  image     bytea not null check (octet_length(image) < 4194304),
  created_at timestamptz not null default now()
);
alter table post_photos enable row level security;

-- A boost: TRUgv set aside in the Ad Budget Escrow when the post is made, bidding so much per view.
-- Spending it on views comes with file 18; until then the bid lifts the post in "Top" while budget is left.
create table post_boosts (
  post_id     uuid primary key references posts(id) on delete cascade,
  payer_type  text not null default 'person' check (payer_type in ('person', 'church', 'business')),
  payer_id    uuid not null,
  budget      numeric(40,0) not null check (budget > 0),
  bid         numeric(40,0) not null check (bid > 0 and bid <= budget),
  spent       numeric(40,0) not null default 0 check (spent >= 0 and spent <= budget),
  refunded    numeric(40,0) not null default 0 check (refunded >= 0),
  ledger_tx   uuid not null references ledger_tx(id),
  created_at  timestamptz not null default now()
);
alter table post_boosts enable row level security;

-- Views count people, not looks: one row per person per post, and never the poster
create table post_views (
  post_id    uuid not null references posts(id) on delete cascade,
  viewer_id  uuid not null references accounts(id) on delete cascade,
  viewed_at  timestamptz not null default now(),
  primary key (post_id, viewer_id)
);
alter table post_views enable row level security;

create index posts_author on posts (author_type, author_id) where deleted_at is null;

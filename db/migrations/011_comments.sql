-- Comments, @tags, sharing posts and notifications (Gherkin file 04)

-- A comment under a post, or a reply to a comment (one level). A church or business comments through one
-- of its admins or moderators: the page is the author, and actor_id records the person who wrote it.
create table comments (
  id           uuid primary key default gen_random_uuid(),
  post_id      uuid not null references posts(id) on delete cascade,
  parent_id    uuid references comments(id) on delete cascade,
  author_type  text not null check (author_type in ('person', 'church', 'business')),
  author_id    uuid not null,
  actor_id     uuid not null references accounts(id),
  body         text not null check (char_length(body) between 1 and 2000),
  created_at   timestamptz not null default now(),
  deleted_at   timestamptz
);
create index comments_post on comments (post_id, created_at);
create index comments_parent on comments (parent_id);
alter table comments enable row level security;

-- TRUgv sent to a comment's writer, like a love
create table comment_gifts (
  id          bigint generated always as identity primary key,
  comment_id  uuid not null references comments(id) on delete cascade,
  account_id  uuid not null references accounts(id),
  amount      numeric(40,0) not null check (amount > 0),
  ledger_tx   uuid not null,
  created_at  timestamptz not null default now()
);
create index comment_gifts_comment on comment_gifts (comment_id);
alter table comment_gifts enable row level security;

-- A shared post arrives in a chat as a card, with the sharer's note (if any) as the message's text
alter table messages add column post_id uuid references posts(id) on delete set null;
alter table messages drop constraint messages_check;
alter table messages add constraint messages_check check ((kind = 'text') = ((body is not null or post_id is not null) and sender_type is not null));

-- What happened that concerns a member: being tagged, a reply to their comment
create table notifications (
  id            uuid primary key default gen_random_uuid(),
  recipient_id  uuid not null references accounts(id) on delete cascade,
  kind          text not null check (kind in ('tag', 'reply')),
  actor_type    text not null check (actor_type in ('person', 'church', 'business')),
  actor_id      uuid not null,
  text          text not null,
  snippet       text,
  post_id       uuid references posts(id) on delete cascade,
  chat_id       uuid references chats(id) on delete cascade,
  created_at    timestamptz not null default now(),
  read_at       timestamptz
);
create index notifications_recipient on notifications (recipient_id, created_at desc);
alter table notifications enable row level security;

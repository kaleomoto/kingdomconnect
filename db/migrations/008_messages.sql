-- Connect: messages, group chats and chatgroups (Gherkin file 07)

-- A conversation. 'direct' is one to one (a person with a person, church or business), 'group' is a
-- named group chat of people, and 'notice' is the chat Kingdom Connect's notices arrive in.
create table chats (
  id               uuid primary key default gen_random_uuid(),
  kind             text not null check (kind in ('direct', 'group', 'notice')),
  -- Group chats only; without one, the group is called after its people. 40 characters at most.
  name             text check (name is null or char_length(name) between 1 and 40),
  -- One direct chat per pair: the two sides as 'type:id', sorted and joined with '|'
  direct_key       text unique,
  created_by       uuid references accounts(id) on delete set null,
  created_at       timestamptz not null default now(),
  last_message_at  timestamptz not null default now(),
  check ((kind = 'direct') = (direct_key is not null)),
  check (kind = 'group' or name is null)
);
alter table chats enable row level security;

-- Each member's own folders for organizing their chats ("chatgroups")
create table chatgroups (
  id          uuid primary key default gen_random_uuid(),
  owner_id    uuid not null references accounts(id) on delete cascade,
  name        text not null check (char_length(name) between 1 and 40),
  created_at  timestamptz not null default now()
);
create index chatgroups_owner on chatgroups (owner_id);
alter table chatgroups enable row level security;

-- Who is in a chat. A person, church or business; churches and businesses take part in direct chats.
-- Each row also holds that member's own view of the chat: favorite, chatgroup, left and removed.
create table chat_members (
  chat_id       uuid not null references chats(id) on delete cascade,
  member_type   text not null check (member_type in ('person', 'church', 'business')),
  member_id     uuid not null,
  joined_at     timestamptz not null default now(),
  left_at       timestamptz,          -- left a group: can still read what came before, can't send
  removed_at    timestamptz,          -- cleared out of their chat list
  favorite      boolean not null default false,
  chatgroup_id  uuid references chatgroups(id) on delete set null,
  primary key (chat_id, member_type, member_id)
);
create index chat_members_member on chat_members (member_type, member_id);
alter table chat_members enable row level security;

-- What was said. 'text' has a sender; 'note' is a line the app adds ("You started …"), stored as an
-- event with the people it's about, so each reader sees "You" or a name.
create table messages (
  id           uuid primary key default gen_random_uuid(),
  chat_id      uuid not null references chats(id) on delete cascade,
  kind         text not null check (kind in ('text', 'note')),
  sender_type  text check (sender_type in ('person', 'church', 'business', 'system')),
  sender_id    uuid,
  body         text check (body is null or char_length(body) between 1 and 4000),
  event        jsonb,
  sent_at      timestamptz not null default now(),
  check ((kind = 'text') = (body is not null and sender_type is not null)),
  check ((kind = 'note') = (event is not null))
);
create index messages_chat on messages (chat_id, sent_at);
alter table messages enable row level security;

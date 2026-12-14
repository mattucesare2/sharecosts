-- Schema Sharecosts v2 (Postgres / Neon)
create table users (
  id uuid primary key default gen_random_uuid(),
  username text not null unique check (username ~ '^[a-z0-9_.-]{3,20}$'),
  password_hash text not null,
  created_at timestamptz not null default now()
);
create table lists (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(name) between 1 and 80),
  user_id uuid not null references users(id) on delete cascade,
  username text not null,
  created_at timestamptz not null default now()
);
create table list_members (
  list_id uuid not null references lists(id) on delete cascade,
  username text not null,
  weight numeric(6,2) not null default 1 check (weight > 0),
  primary key (list_id, username)
);
create index on list_members (username);
-- username = chi ha pagato; user_id = chi ha inserito la spesa
create table expenses (
  id uuid primary key default gen_random_uuid(),
  list_id uuid not null references lists(id) on delete cascade,
  user_id uuid not null references users(id) on delete cascade,
  username text not null,
  description text not null check (length(description) between 1 and 120),
  amount numeric(10,2) not null check (amount > 0),
  spent_on date not null default current_date,
  created_at timestamptz not null default now()
);
create index on expenses (list_id, created_at desc);
-- rimborsi già fatti tra partecipanti
create table payments (
  id uuid primary key default gen_random_uuid(),
  list_id uuid not null references lists(id) on delete cascade,
  from_user text not null,
  to_user text not null,
  amount numeric(10,2) not null check (amount > 0),
  created_by text not null,
  created_at timestamptz not null default now(),
  check (from_user <> to_user)
);
create index on payments (list_id);
-- gruppi con peso (v2.1): chi è in un gruppo conta con il peso del gruppo
create table list_groups (
  id uuid primary key default gen_random_uuid(),
  list_id uuid not null references lists(id) on delete cascade,
  name text not null check (length(name) between 1 and 40),
  weight numeric(6,2) not null default 1 check (weight > 0),
  created_at timestamptz not null default now(),
  unique (list_id, name)
);
create index on list_groups (list_id);
alter table list_members add column group_id uuid references list_groups(id) on delete set null;
-- nei rimborsi from_user/to_user è un nome utente oppure '@' + id del gruppo
-- ruoli (v2.2)
alter table users add column is_admin boolean not null default false;
alter table users add column disabled boolean not null default false;
-- "per chi" (v2.3): nomi utente che usufruiscono della spesa; null = tutti
alter table expenses add column shared_with text[];

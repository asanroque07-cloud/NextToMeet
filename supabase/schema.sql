-- Next To Meet — accounts schema.
-- Paste this whole file into the Supabase SQL editor once, then run it.

create table if not exists public.ntm_users (
  id text primary key,
  name text not null,
  email text not null unique,
  age integer not null,
  about text not null default '',
  hue integer not null default 260,
  password_hash text not null,
  birthdate text,
  created_at timestamptz not null default now()
);

create table if not exists public.ntm_sessions (
  token text primary key,
  user_id text not null references public.ntm_users(id) on delete cascade,
  created_at timestamptz not null default now()
);

-- One row per pending sign-up, keyed by the Gmail being confirmed.
create table if not exists public.ntm_codes (
  email text primary key,
  code_hash text not null,
  name text not null,
  birthdate text,
  age integer,
  password_hash text not null,
  attempts integer not null default 0,
  expires_at timestamptz not null
);

-- The whole app store (chats, messages, posts, friends, groups) lives in one
-- jsonb row. Render wipes the local disk on every deploy, so this row is what
-- keeps conversations alive when the code changes.
create table if not exists public.ntm_state (
  id text primary key,
  data jsonb not null,
  updated_at timestamptz not null default now()
);

grant select, insert, update, delete on public.ntm_state to service_role;
alter table public.ntm_state enable row level security;

create index if not exists ntm_sessions_user_idx on public.ntm_sessions(user_id);
create index if not exists ntm_codes_expires_idx on public.ntm_codes(expires_at);

-- No public access: the app talks to these tables with the service role key,
-- which bypasses row level security.
-- The app talks to these tables as service_role, which bypasses RLS but still
-- needs privileges on the tables. Without the grants below, every request fails
-- with 42501 "permission denied for table".
grant usage on schema public to service_role;
grant select, insert, update, delete on public.ntm_users to service_role;
grant select, insert, update, delete on public.ntm_sessions to service_role;
grant select, insert, update, delete on public.ntm_codes to service_role;

alter table public.ntm_users enable row level security;
alter table public.ntm_sessions enable row level security;
alter table public.ntm_codes enable row level security;

-- Guild membership of each signed-in user, as confirmed on the guild Discord server.
-- Only the check-membership Edge Function writes here (with the service role); users can read
-- their own row. `checked_at` is when Discord last confirmed the roles: later phases only trust
-- rows checked in the last 24 hours.

create type public.member_role as enum ('leader', 'officer', 'member');

create table public.memberships (
  user_id    uuid primary key references auth.users (id) on delete cascade,
  discord_id text not null unique,
  name       text not null,
  role       public.member_role not null,
  checked_at timestamptz not null default now()
);

alter table public.memberships enable row level security;

create policy "Users can read their own membership"
  on public.memberships for select
  to authenticated
  using (user_id = (select auth.uid()));

-- No insert/update/delete policies: clients can never change memberships themselves.
revoke insert, update, delete on public.memberships from anon, authenticated;

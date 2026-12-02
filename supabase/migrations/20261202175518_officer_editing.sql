-- Officers (Discord roles Lider / Officer) edit counters from the site.
-- Every change keeps the previous version in counters_history, and the database — not the
-- browser — records who changed what and when.

-- ───────────── Who may write ─────────────

-- A leader or officer whose roles Discord confirmed in the last 24 hours.
create function public.is_officer() returns boolean
language sql stable
set search_path = ''
as $$
  select exists (
    select 1 from public.memberships
    where user_id = (select auth.uid())
      and role in ('leader', 'officer')
      and checked_at > now() - interval '24 hours'
  );
$$;
grant execute on function public.is_officer() to authenticated;

create policy "Officers can add counters"
  on public.counters for insert
  to authenticated
  with check ((select public.is_officer()));

create policy "Officers can edit counters"
  on public.counters for update
  to authenticated
  using ((select public.is_officer()))
  with check ((select public.is_officer()));

create policy "Officers can delete counters"
  on public.counters for delete
  to authenticated
  using ((select public.is_officer()));

grant insert, update, delete on public.counters to authenticated;

-- ───────────── Who changed it, and when ─────────────

-- Set on the server so a client can't forge them. updated_at doubles as the version the site
-- sends back on save, so two officers editing the same team can't silently overwrite each other.
create function public.stamp_counter() returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  new.updated_by := auth.uid();
  return new;
end;
$$;

create trigger counters_stamp
  before insert or update on public.counters
  for each row execute function public.stamp_counter();

-- ───────────── History ─────────────

-- The version of a counter as it was before each update or delete. Restore a row by copying
-- `data` back into public.counters (Supabase dashboard → SQL editor).
create table public.counters_history (
  history_id bigint generated always as identity primary key,
  counter_id text not null,
  operation  text not null check (operation in ('update', 'delete')),
  data       jsonb not null,
  updated_at timestamptz not null,
  updated_by uuid,
  changed_at timestamptz not null default now(),
  changed_by uuid
);

create index counters_history_counter_idx on public.counters_history (counter_id, changed_at desc);

-- security definer: officers write history only through this trigger, never directly.
create function public.record_counter_history() returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.counters_history (counter_id, operation, data, updated_at, updated_by, changed_by)
  values (old.id, lower(tg_op), old.data, old.updated_at, old.updated_by, auth.uid());
  return null;
end;
$$;

create trigger counters_record_history
  after update or delete on public.counters
  for each row execute function public.record_counter_history();

alter table public.counters_history enable row level security;

create policy "Officers can read counter history"
  on public.counters_history for select
  to authenticated
  using ((select public.is_officer()));

grant select on public.counters_history to authenticated;
grant select, insert, update, delete on public.counters_history to service_role;

-- ───────────── Units (official names and portraits) ─────────────

-- Characters and ships from swgoh.gg, refreshed with `npm run units`. The editor offers these
-- names and fills portraits from them.
create table public.units (
  base_id text primary key,
  name    text not null unique,
  kind    text not null check (kind in ('character', 'ship')),
  image   text not null check (image like 'https://%')
);

alter table public.units enable row level security;

create policy "Members can read units"
  on public.units for select
  to authenticated
  using ((select public.is_member()));

grant select on public.units to authenticated;
grant select, insert, update, delete on public.units to service_role;

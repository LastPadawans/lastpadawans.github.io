-- Record the editor's display name with each change, so officers can see who edited a team last.
-- Members can only read their own `memberships` row, so the name is copied at write time (the
-- editor always can read their own row) instead of being looked up by readers.

alter table public.counters add column updated_by_name text;
alter table public.counters_history add column updated_by_name text;

create or replace function public.stamp_counter() returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  new.updated_by := auth.uid();
  new.updated_by_name := (select m.name from public.memberships m where m.user_id = auth.uid());
  return new;
end;
$$;

create or replace function public.record_counter_history() returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.counters_history
    (counter_id, operation, data, updated_at, updated_by, updated_by_name, changed_by)
  values
    (old.id, lower(tg_op), old.data, old.updated_at, old.updated_by, old.updated_by_name, auth.uid());
  return null;
end;
$$;

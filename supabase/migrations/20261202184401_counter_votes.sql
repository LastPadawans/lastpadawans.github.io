-- Members vote whether a counter (one offense team) worked: "Funcionou" (+1) or "Não funcionou" (-1),
-- at most one vote per member per offense team.

-- ───────────── Stable ids for offense teams ─────────────

-- Votes attach to an offense team's id, so they survive edits and reordering.
create function public.new_offense_id() returns text
language sql volatile
set search_path = ''
as $$ select left(replace(gen_random_uuid()::text, '-', ''), 10) $$;

-- Same schema as before, plus a required offense `id`. Mirrors `Counter` in src/api/types.ts.
-- Replaced before the ids are added: rows are checked against it as they are updated.
create or replace function public.counter_schema() returns json
language sql immutable
set search_path = ''
as $$
select $schema$
{
  "$schema": "http://json-schema.org/draft-07/schema#",
  "type": "object",
  "required": ["id", "type", "defense", "offense"],
  "additionalProperties": false,
  "properties": {
    "id": { "type": "string", "pattern": "^[a-z0-9]+(-[a-z0-9]+)*$" },
    "type": { "enum": ["squad", "fleet"] },
    "defense": { "$ref": "#/definitions/defense" },
    "notes": { "type": "string", "minLength": 1 },
    "offense": { "type": "array", "minItems": 1, "items": { "$ref": "#/definitions/offense" } },
    "avoid": { "type": "array", "items": { "type": "string", "minLength": 1 } }
  },
  "definitions": {
    "tags": {
      "type": "array",
      "uniqueItems": true,
      "items": { "type": "string", "pattern": "^[a-z0-9]+(-[a-z0-9]+)*$" }
    },
    "defense": {
      "type": "object",
      "required": ["leader"],
      "additionalProperties": false,
      "properties": {
        "leader": { "type": "string", "minLength": 1 },
        "faction": { "type": "string", "minLength": 1 },
        "members": { "type": "array", "items": { "type": "string", "minLength": 1 } },
        "tags": { "$ref": "#/definitions/tags" }
      }
    },
    "offense": {
      "type": "object",
      "required": ["id", "leader"],
      "additionalProperties": false,
      "properties": {
        "id": { "type": "string", "pattern": "^[a-z0-9]{6,32}$" },
        "leader": { "type": "string", "minLength": 1 },
        "faction": { "type": "string", "minLength": 1 },
        "members": { "type": "array", "items": { "type": "string", "minLength": 1 } },
        "tags": { "$ref": "#/definitions/tags" },
        "difficulty": { "enum": ["easy", "medium", "hard"] },
        "condition": { "type": "string", "minLength": 1 },
        "untested": { "type": "boolean" },
        "minGear": { "type": "string" },
        "notes": { "type": "string" }
      }
    }
  }
}
$schema$::json
$$;

-- Give existing offense teams an id. A format change, not an officer's edit: no stamp, no history.
alter table public.counters disable trigger counters_stamp;
alter table public.counters disable trigger counters_record_history;

update public.counters
set data = jsonb_set(
  data,
  '{offense}',
  (
    select jsonb_agg(team || jsonb_build_object('id', public.new_offense_id()) order by position)
    from jsonb_array_elements(data -> 'offense') with ordinality as teams(team, position)
  )
);

alter table public.counters enable trigger counters_stamp;
alter table public.counters enable trigger counters_record_history;

-- JSON Schema can't require unique ids inside an array of objects; this can.
create function public.offense_ids_unique(data jsonb) returns boolean
language sql immutable
set search_path = ''
as $$
  select count(*) = count(distinct team ->> 'id') from jsonb_array_elements(data -> 'offense') team
$$;

alter table public.counters add constraint counters_offense_ids_unique check (public.offense_ids_unique(data));

-- ───────────── Votes ─────────────

create table public.counter_votes (
  counter_id text not null references public.counters (id) on delete cascade on update cascade,
  offense_id text not null,
  user_id    uuid not null default auth.uid() references auth.users (id) on delete cascade,
  vote       smallint not null check (vote in (-1, 1)),
  voted_at   timestamptz not null default now(),
  primary key (counter_id, offense_id, user_id)
);

-- A vote must point at an offense team that exists.
create function public.check_vote_target() returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if not exists (
    select 1
    from public.counters c, jsonb_array_elements(c.data -> 'offense') team
    where c.id = new.counter_id and team ->> 'id' = new.offense_id
  ) then
    raise exception 'No offense team % in counter %', new.offense_id, new.counter_id
      using errcode = 'foreign_key_violation';
  end if;
  new.voted_at := now();
  return new;
end;
$$;

create trigger counter_votes_check_target
  before insert or update on public.counter_votes
  for each row execute function public.check_vote_target();

-- When an officer removes an offense team, its votes go too. security definer: the officer may
-- not otherwise delete other members' votes.
create function public.drop_orphan_votes() returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from public.counter_votes v
  where v.counter_id = new.id
    and v.offense_id not in (select team ->> 'id' from jsonb_array_elements(new.data -> 'offense') team);
  return null;
end;
$$;

create trigger counters_drop_orphan_votes
  after update on public.counters
  for each row execute function public.drop_orphan_votes();

alter table public.counter_votes enable row level security;

create policy "Members can read votes"
  on public.counter_votes for select
  to authenticated
  using ((select public.is_member()));

create policy "Members can add their own vote"
  on public.counter_votes for insert
  to authenticated
  with check (user_id = (select auth.uid()) and (select public.is_member()));

create policy "Members can change their own vote"
  on public.counter_votes for update
  to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()) and (select public.is_member()));

create policy "Members can remove their own vote"
  on public.counter_votes for delete
  to authenticated
  using (user_id = (select auth.uid()));

grant select, insert, update, delete on public.counter_votes to authenticated;
grant select, insert, update, delete on public.counter_votes to service_role;

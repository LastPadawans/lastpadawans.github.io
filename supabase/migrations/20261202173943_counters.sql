-- Counters move from the public counters.json into the database, readable only by guild members.
-- Each row stores one counter exactly as the site uses it (see src/api/types.ts) in `data`,
-- validated against a JSON Schema so a malformed edit is rejected by the database itself.

create extension if not exists pg_jsonschema with schema extensions;

-- JSON Schema for one counter. Mirrors the `Counter` type in src/api/types.ts — keep both in sync.
create function public.counter_schema() returns json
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
        "image": { "type": "string", "pattern": "^(https://|images/)" },
        "members": { "type": "array", "items": { "type": "string", "minLength": 1 } },
        "tags": { "$ref": "#/definitions/tags" }
      }
    },
    "offense": {
      "type": "object",
      "required": ["leader"],
      "additionalProperties": false,
      "properties": {
        "leader": { "type": "string", "minLength": 1 },
        "faction": { "type": "string", "minLength": 1 },
        "image": { "type": "string", "pattern": "^(https://|images/)" },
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

create table public.counters (
  id         text primary key,
  data       jsonb not null,
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users (id) on delete set null,
  constraint counters_data_valid check (extensions.jsonb_matches_schema(public.counter_schema(), data)),
  constraint counters_id_matches check (data ->> 'id' = id)
);

-- A member whose roles Discord confirmed in the last 24 hours (check-membership refreshes this on
-- every visit). Runs as the caller, so it only ever sees the caller's own membership row.
create function public.is_member() returns boolean
language sql stable
set search_path = ''
as $$
  select exists (
    select 1 from public.memberships
    where user_id = (select auth.uid())
      and checked_at > now() - interval '24 hours'
  );
$$;

alter table public.counters enable row level security;

create policy "Members can read counters"
  on public.counters for select
  to authenticated
  using ((select public.is_member()));

-- Explicit grants (the hosted project doesn't auto-grant). Writes come in a later phase.
grant select on public.counters to authenticated;
grant select, insert, update, delete on public.counters to service_role;
grant execute on function public.is_member() to authenticated;

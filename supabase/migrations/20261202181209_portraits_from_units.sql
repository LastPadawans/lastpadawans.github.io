-- Portraits now come from public.units when a card is shown, matched by leader name, so
-- `npm run units` updates every counter at once. Counters no longer store an `image`.

-- Strip stored images without stamping an edit or writing history: this is a format change,
-- not an officer's edit. Every stored image matched its unit's URL when this was written.
alter table public.counters disable trigger counters_stamp;
alter table public.counters disable trigger counters_record_history;

update public.counters
set data = jsonb_set(
  data #- '{defense,image}',
  '{offense}',
  (
    select jsonb_agg(team - 'image' order by position)
    from jsonb_array_elements(data -> 'offense') with ordinality as teams(team, position)
  )
);

alter table public.counters enable trigger counters_stamp;
alter table public.counters enable trigger counters_record_history;

-- Same schema as before, without `image`. Mirrors `Counter` in src/api/types.ts.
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
      "required": ["leader"],
      "additionalProperties": false,
      "properties": {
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

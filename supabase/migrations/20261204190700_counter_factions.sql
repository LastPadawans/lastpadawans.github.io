-- The enemy team's free-text `faction` becomes `factions`: a list picked from the units' factions
-- (swgoh.gg categories). Offense teams never used `faction`, so it goes from their schema too.

-- Schema first: rows are checked against it as the backfill below updates them.
-- Same as before except defense.faction → defense.factions and no offense.faction.
-- Mirrors `Counter` in src/api/types.ts.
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
        "factions": {
          "type": "array",
          "minItems": 1,
          "uniqueItems": true,
          "items": { "type": "string", "minLength": 1 }
        },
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

-- Backfill. A format change, not an officer's edit: no stamp, no history.
-- factions = the leader unit's factions + the old text when it names a faction ("Nightsisters"
-- counts as "Nightsister"). Old text that isn't a faction ("Admiral Piett", "Dark Side") becomes a
-- search tag, so searching for it still finds the team.
alter table public.counters disable trigger counters_stamp;
alter table public.counters disable trigger counters_record_history;

do $$
declare
  c record;
  old_text text;
  matched text;
  chosen text[];
  tag text;
  defense jsonb;
begin
  for c in select id, data from public.counters loop
    defense := c.data -> 'defense';
    old_text := nullif(trim(defense ->> 'faction'), '');

    select array_agg(distinct f order by f) into chosen
    from public.units u, unnest(u.factions) f
    where lower(u.name) = lower(defense ->> 'leader');

    matched := null;
    if old_text is not null then
      select f into matched
      from (select distinct unnest(u.factions) f from public.units u) all_factions
      where lower(f) = lower(old_text) or lower(f) || 's' = lower(old_text)
      limit 1;
    end if;

    if matched is not null and not (matched = any (coalesce(chosen, '{}'))) then
      chosen := array(select unnest(coalesce(chosen, '{}') || matched) order by 1);
    end if;

    defense := defense - 'faction';
    if cardinality(chosen) > 0 then
      defense := defense || jsonb_build_object('factions', to_jsonb(chosen));
    end if;

    if old_text is not null and matched is null then
      tag := trim(both '-' from lower(regexp_replace(old_text, '[^a-zA-Z0-9]+', '-', 'g')));
      if tag <> '' and not coalesce(defense -> 'tags', '[]') ? tag then
        defense := jsonb_set(defense, '{tags}', coalesce(defense -> 'tags', '[]') || to_jsonb(tag));
      end if;
    end if;

    update public.counters set data = jsonb_set(data, '{defense}', defense) where id = c.id;
  end loop;
end;
$$;

alter table public.counters enable trigger counters_stamp;
alter table public.counters enable trigger counters_record_history;

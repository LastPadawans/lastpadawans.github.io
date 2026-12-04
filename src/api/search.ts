// Counter search (pure, unit-tested). Text only looks at the enemy team itself — its leader's name,
// its members, its tags (acronyms like "slkr") and its factions — so "SLKR", "supreme" and "hux"
// find the SLKR card, while a unit mentioned only as a counter doesn't pull in unrelated cards.
import { normalize } from './text.ts';
import type { Counter, CounterQuery } from './types.ts';

export function matches(counter: Counter, query: CounterQuery): boolean {
  const { defense } = counter;
  const defenseTags = defense.tags ?? [];
  const factions = defense.factions ?? [];
  if (query.type && counter.type !== query.type) return false;
  if (query.faction && !factions.includes(query.faction)) return false;
  if (query.excludeFaction && factions.includes(query.excludeFaction)) return false;

  const words = normalize(query.text ?? '').split(/\s+/).filter(Boolean);
  if (!words.length) return true;
  const haystack = normalize(
    [defense.leader, ...(defense.members ?? []), ...defenseTags, ...factions].join(' '),
  );
  return words.every((word) => haystack.includes(word));
}

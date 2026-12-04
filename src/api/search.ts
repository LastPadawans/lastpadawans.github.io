// Counter search (pure, unit-tested). Text only looks at the enemy team itself — its leader's name,
// its members, its tags (acronyms like "slkr") and its factions — so "SLKR", "supreme" and "hux"
// find the SLKR card, while a unit mentioned only as a counter doesn't pull in unrelated cards.
import { normalize } from './text.ts';
import type { Counter, CounterQuery, Difficulty, OffenseTeam, StoredCounter } from './types.ts';

export function matches(counter: Counter, query: CounterQuery): boolean {
  const { defense } = counter;
  const defenseTags = defense.tags ?? [];
  const factions = defense.factions ?? [];
  if (query.type && counter.type !== query.type) return false;
  if (query.faction && !factions.includes(query.faction)) return false;
  if (query.excludeFaction && factions.includes(query.excludeFaction)) return false;

  const words = searchWords(query.text ?? '');
  if (!words.length) return true;
  const haystack = normalize(
    [defense.leader, ...(defense.members ?? []), ...defenseTags, ...factions].join(' '),
  );
  return words.every((word) => haystack.includes(word));
}

// ───────────── "Melhor uso de equipa": where can my team be used? ─────────────

/** One place a team can be used: an enemy team (entry) and the matching counter in it. */
export interface CounterUse {
  entry: StoredCounter;
  team: OffenseTeam;
}

/** An enemy team whose "Não usar" list mentions the searched team. */
export interface AvoidHit {
  entry: StoredCounter;
  text: string;
}

/**
 * Counters whose leader or members match every word of `text`, best first. Acronyms work through
 * the enemy teams' tags: "jmk" also matches counters led by Jedi Master Kenobi, because the JMK
 * enemy team is tagged "jmk".
 */
export function findUses(entries: StoredCounter[], text: string): CounterUse[] {
  const words = searchWords(text);
  if (!words.length) return [];
  const query = words.join(' ');
  const aliases = aliasesByLeader(entries.map((e) => e.counter));
  const uses = entries.flatMap((entry) =>
    entry.counter.offense
      .filter((team) => {
        // Partial words while typing ("kylo"), or the exact acronym of the leader ("jmk").
        const haystack = normalize([team.leader, ...(team.members ?? [])].join(' '));
        return (
          words.every((word) => haystack.includes(word)) ||
          (aliases.get(normalize(team.leader)) ?? []).some((alias) => normalize(alias) === query)
        );
      })
      .map((team) => ({ entry, team })),
  );
  return uses.sort(compareUses);
}

/**
 * Enemy teams whose "Não usar" entries mention the searched team, as whole words: the words of
 * `text`, or the full name or an acronym of a leader that `text` names ("kenobi" also finds
 * "JMK sem CAT"). The searched team's own enemy card is skipped: its "Não usar" list is about
 * attacking it, not about using it.
 */
export function findAvoids(entries: StoredCounter[], text: string): AvoidHit[] {
  const words = searchWords(text);
  if (!words.length) return [];
  const query = words.join(' ');
  const named = [...aliasesByLeader(entries.map((e) => e.counter))].filter(
    ([name, tags]) =>
      words.every((word) => wordsOf(name).includes(` ${word} `)) || tags.some((tag) => normalize(tag) === query),
  );
  const namedLeaders = new Set(named.map(([name]) => name));
  const terms = named.flatMap(([name, tags]) => [name, ...tags.map(normalize)]);
  const mentions = (item: string) => {
    const padded = wordsOf(item);
    return words.every((word) => padded.includes(` ${word} `)) || terms.some((term) => padded.includes(` ${term} `));
  };
  return entries
    .filter((entry) => !namedLeaders.has(normalize(entry.counter.defense.leader)))
    .flatMap((entry) => (entry.counter.avoid ?? []).filter(mentions).map((item) => ({ entry, text: item })));
}

/** " word word " — normalized, punctuation as spaces, padded so whole words can be matched. */
function wordsOf(text: string): string {
  return ` ${normalize(text).replace(/[^a-z0-9]+/g, ' ').trim()} `;
}

const DIFFICULTY_RANK: Record<Difficulty | 'none', number> = { easy: 0, medium: 1, none: 2, hard: 3 };

/** Best first: vote balance (🏆 minus 🪦), then easier, then tested, then enemy name. */
export function compareUses(a: CounterUse, b: CounterUse): number {
  const score = (u: CounterUse) => {
    const tally = u.entry.votes[u.team.id];
    return tally ? tally.up - tally.down : 0;
  };
  const difficulty = (u: CounterUse) => DIFFICULTY_RANK[u.team.difficulty ?? 'none'];
  return (
    score(b) - score(a) ||
    difficulty(a) - difficulty(b) ||
    Number(a.team.untested ?? false) - Number(b.team.untested ?? false) ||
    a.entry.counter.defense.leader.localeCompare(b.entry.counter.defense.leader)
  );
}

/**
 * Normalized leader name → the acronyms of enemy teams with that leader (e.g. JMK → ["jmk"]). Only
 * tags that belong to a single leader count: generic tags shared by several teams ("sith",
 * "fleet") would otherwise make every Sith or ship look like the searched team.
 */
function aliasesByLeader(counters: Counter[]): Map<string, string[]> {
  const leadersByTag = new Map<string, Set<string>>();
  for (const { defense } of counters) {
    for (const tag of defense.tags ?? []) {
      leadersByTag.set(tag, (leadersByTag.get(tag) ?? new Set()).add(normalize(defense.leader)));
    }
  }
  const map = new Map<string, string[]>();
  for (const { defense } of counters) {
    const key = normalize(defense.leader);
    const own = (defense.tags ?? []).filter((tag) => leadersByTag.get(tag)!.size === 1);
    map.set(key, [...new Set([...(map.get(key) ?? []), ...own])]);
  }
  return map;
}

function searchWords(text: string): string[] {
  return normalize(text).split(/\s+/).filter(Boolean);
}

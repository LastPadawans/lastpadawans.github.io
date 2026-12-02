import { supabase } from './supabase';
import { normalize } from './text';
import type { Counter, CounterQuery } from './types';

/**
 * Facade over the counters data source. The UI only talks to this interface, so the data source
 * can change (e.g. filtering moving server-side) without touching the UI.
 */
export interface CountersApi {
  searchCounters(query: CounterQuery): Promise<Counter[]>;
  /** ISO date (YYYY-MM-DD) the data was last updated. */
  getLastUpdated(): Promise<string>;
}

interface Snapshot {
  counters: Counter[];
  updated: string;
}

/**
 * Reads every counter from the `counters` table once and filters in memory (~60 rows). Row Level
 * Security only returns rows to confirmed guild members, so call this after sign-in.
 */
class SupabaseCountersApi implements CountersApi {
  private snapshot?: Promise<Snapshot>;

  async searchCounters(query: CounterQuery): Promise<Counter[]> {
    const { counters } = await this.load();
    return counters.filter((counter) => matches(counter, query));
  }

  async getLastUpdated(): Promise<string> {
    return (await this.load()).updated;
  }

  private load(): Promise<Snapshot> {
    this.snapshot ??= fetchSnapshot();
    // Allow a retry after a failed load (e.g. flaky mobile connection).
    this.snapshot.catch(() => (this.snapshot = undefined));
    return this.snapshot;
  }
}

async function fetchSnapshot(): Promise<Snapshot> {
  const { data, error } = await supabase.from('counters').select('data, updated_at');
  if (error) throw error;
  const rows = data as { data: Counter; updated_at: string }[];
  return {
    counters: rows
      .map((row) => row.data)
      .sort((a, b) => a.defense.leader.localeCompare(b.defense.leader)),
    updated: rows.reduce((latest, row) => (row.updated_at > latest ? row.updated_at : latest), '').slice(0, 10),
  };
}

function matches(counter: Counter, query: CounterQuery): boolean {
  const defenseTags = counter.defense.tags ?? [];
  if (query.type && counter.type !== query.type) return false;
  if (query.tags?.some((tag) => !defenseTags.includes(tag))) return false;
  if (query.excludeTags?.some((tag) => defenseTags.includes(tag))) return false;

  const words = normalize(query.text ?? '').split(/\s+/).filter(Boolean);
  if (!words.length) return true;
  const haystack = normalize(
    [counter.defense, ...counter.offense]
      .flatMap((team) => [team.leader, team.faction ?? '', ...(team.members ?? []), ...(team.tags ?? [])])
      .join(' '),
  );
  return words.every((word) => haystack.includes(word));
}

export const countersApi: CountersApi = new SupabaseCountersApi();

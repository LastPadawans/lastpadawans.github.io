import type { Counter, CounterQuery } from './types';

/**
 * Facade over the counters data source. The UI only talks to this interface,
 * so the static JSON can later be swapped for a real backend (where filtering
 * would move server-side) without touching the UI.
 */
export interface CountersApi {
  searchCounters(query: CounterQuery): Promise<Counter[]>;
  /** ISO date (YYYY-MM-DD) the data was last updated. */
  getLastUpdated(): Promise<string>;
}

interface CountersFile {
  updated: string;
  counters: Counter[];
}

/** Reads the static JSON once and filters in memory. */
class JsonCountersApi implements CountersApi {
  private file?: Promise<CountersFile>;

  constructor(private readonly url: string) {}

  async searchCounters(query: CounterQuery): Promise<Counter[]> {
    const { counters } = await this.load();
    return counters.filter((counter) => matches(counter, query));
  }

  async getLastUpdated(): Promise<string> {
    return (await this.load()).updated;
  }

  private load(): Promise<CountersFile> {
    this.file ??= fetch(this.url).then((res) => {
      if (!res.ok) throw new Error(`Failed to load counters (${res.status})`);
      return res.json() as Promise<CountersFile>;
    });
    // Allow a retry after a failed load (e.g. flaky mobile connection).
    this.file.catch(() => (this.file = undefined));
    return this.file;
  }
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

/** Lowercase, strip accents, treat "-" as a space so "galactic legend" finds "galactic-legend". */
function normalize(text: string): string {
  return text.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/-/g, ' ').toLowerCase();
}

export const countersApi: CountersApi = new JsonCountersApi(`${import.meta.env.BASE_URL}data/counters.json`);

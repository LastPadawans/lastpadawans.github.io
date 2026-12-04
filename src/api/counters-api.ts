import type { PostgrestError } from '@supabase/supabase-js';
import { supabase } from './supabase';
import { normalize } from './text';
import { addVote, applyVote, NO_VOTES } from './votes';
import type { Counter, CounterQuery, StoredCounter, Unit, Vote, VoteTally } from './types';

/** Why a save or delete was refused. */
export type CounterWriteFailure = 'conflict' | 'exists' | 'invalid' | 'forbidden';

export class CounterWriteError extends Error {
  constructor(readonly reason: CounterWriteFailure, cause?: unknown) {
    super(`Counter write refused: ${reason}`, { cause });
  }
}

/**
 * Facade over the counters data source. The UI only talks to this interface, so the data source
 * can change (e.g. filtering moving server-side) without touching the UI.
 */
export interface CountersApi {
  searchCounters(query: CounterQuery): Promise<StoredCounter[]>;
  /** ISO date (YYYY-MM-DD) the data was last updated. */
  getLastUpdated(): Promise<string>;
  /** Official character and ship names with portraits, sorted by name. */
  getUnits(): Promise<Unit[]>;
  /**
   * Creates (`version` null) or updates a counter. `version` is the `updatedAt` the editor started
   * from: if someone saved in between, this throws CounterWriteError('conflict') instead of
   * overwriting their change. Officers only.
   */
  saveCounter(counter: Counter, version: string | null): Promise<void>;
  deleteCounter(id: string, version: string): Promise<void>;
  /**
   * Records the viewer's feedback on one offense team (1 "Funcionou", 0 "Talvez funcione",
   * -1 "Não funcionou"), or
   * removes it (null). One vote per member per team. Returns the updated tally.
   */
  vote(counterId: string, offenseId: string, vote: Vote | null): Promise<VoteTally>;
}

interface Snapshot {
  counters: StoredCounter[];
  updated: string;
}

/**
 * Reads every counter from the `counters` table once and filters in memory (~60 rows). Row Level
 * Security only returns rows to confirmed guild members and only lets officers write, so call this
 * after sign-in.
 */
class SupabaseCountersApi implements CountersApi {
  private snapshot?: Promise<Snapshot>;
  private units?: Promise<Unit[]>;

  async searchCounters(query: CounterQuery): Promise<StoredCounter[]> {
    const { counters } = await this.load();
    return counters.filter((entry) => matches(entry.counter, query));
  }

  async getLastUpdated(): Promise<string> {
    return (await this.load()).updated;
  }

  getUnits(): Promise<Unit[]> {
    this.units ??= (async () => {
      const { data, error } = await supabase.from('units').select('name, kind, image, factions').order('name');
      if (error) throw error;
      return data as Unit[];
    })();
    this.units.catch(() => (this.units = undefined));
    return this.units;
  }

  async saveCounter(counter: Counter, version: string | null): Promise<void> {
    const { data, error } =
      version === null
        ? await supabase.from('counters').insert({ id: counter.id, data: counter }).select('id')
        : await supabase
            .from('counters')
            .update({ data: counter })
            .eq('id', counter.id)
            .eq('updated_at', version)
            .select('id');
    this.written(data, error);
  }

  async deleteCounter(id: string, version: string): Promise<void> {
    const { data, error } = await supabase
      .from('counters')
      .delete()
      .eq('id', id)
      .eq('updated_at', version)
      .select('id');
    this.written(data, error);
  }

  async vote(counterId: string, offenseId: string, vote: Vote | null): Promise<VoteTally> {
    const userId = await currentUserId();
    const key = { counter_id: counterId, offense_id: offenseId, user_id: userId };
    const { error } =
      vote === null
        ? await supabase.from('counter_votes').delete().match(key)
        : await supabase.from('counter_votes').upsert({ ...key, vote }, { onConflict: 'counter_id,offense_id,user_id' });
    if (error) throw error;

    // Keep the cached snapshot in step instead of reloading everything.
    const entry = (await this.load()).counters.find((e) => e.counter.id === counterId);
    const after = applyVote(entry?.votes[offenseId] ?? NO_VOTES, vote);
    if (entry) entry.votes[offenseId] = after;
    return after;
  }

  /** Maps a write result to success or a CounterWriteError, and drops the cached snapshot. */
  private written(rows: unknown[] | null, error: PostgrestError | null): void {
    if (error) throw writeError(error);
    // No row matched: someone else saved or deleted it first (or access was lost meanwhile).
    if (!rows?.length) throw new CounterWriteError('conflict');
    this.snapshot = undefined;
  }

  private load(): Promise<Snapshot> {
    this.snapshot ??= fetchSnapshot();
    // Allow a retry after a failed load (e.g. flaky mobile connection).
    this.snapshot.catch(() => (this.snapshot = undefined));
    return this.snapshot;
  }
}

function writeError(error: PostgrestError): Error {
  switch (error.code) {
    case '23505': // unique_violation
      return new CounterWriteError('exists', error);
    case '23514': // check_violation: JSON Schema or id mismatch
      return new CounterWriteError('invalid', error);
    case '42501': // insufficient_privilege / RLS
      return new CounterWriteError('forbidden', error);
    default:
      return error;
  }
}

async function currentUserId(): Promise<string> {
  const { data } = await supabase.auth.getSession();
  if (!data.session) throw new Error('Not signed in');
  return data.session.user.id;
}

async function fetchSnapshot(): Promise<Snapshot> {
  const [counters, votes, userId] = await Promise.all([
    supabase.from('counters').select('data, updated_at, updated_by_name'),
    supabase.from('counter_votes').select('counter_id, offense_id, user_id, vote'),
    currentUserId(),
  ]);
  if (counters.error) throw counters.error;
  if (votes.error) throw votes.error;
  const rows = counters.data as { data: Counter; updated_at: string; updated_by_name: string | null }[];

  const tallies = new Map<string, Record<string, VoteTally>>();
  for (const v of votes.data as { counter_id: string; offense_id: string; user_id: string; vote: Vote }[]) {
    const byOffense = tallies.get(v.counter_id) ?? tallies.set(v.counter_id, {}).get(v.counter_id)!;
    byOffense[v.offense_id] = addVote(byOffense[v.offense_id] ?? NO_VOTES, v.vote, v.user_id === userId);
  }

  return {
    counters: rows
      .map((row) => ({
        counter: row.data,
        updatedAt: row.updated_at,
        updatedBy: row.updated_by_name,
        votes: tallies.get(row.data.id) ?? {},
      }))
      .sort((a, b) => a.counter.defense.leader.localeCompare(b.counter.defense.leader)),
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
    [
      ...(counter.defense.factions ?? []),
      ...[counter.defense, ...counter.offense].flatMap((team) => [
        team.leader,
        ...(team.members ?? []),
        ...(team.tags ?? []),
      ]),
    ].join(' '),
  );
  return words.every((word) => haystack.includes(word));
}

export const countersApi: CountersApi = new SupabaseCountersApi();

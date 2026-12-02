// Pure vote-tally arithmetic shared by the API and the UI (no I/O), so it can be unit-tested.
import type { Vote, VoteTally } from './types.ts';

export const NO_VOTES: VoteTally = { up: 0, maybe: 0, down: 0, mine: null };

const FIELD: Record<string, 'up' | 'maybe' | 'down'> = { '1': 'up', '0': 'maybe', '-1': 'down' };

/** Adds one stored vote to a tally (`mine`: it is the viewer's own). */
export function addVote(tally: VoteTally, vote: Vote, mine: boolean): VoteTally {
  return { ...tally, [FIELD[vote]]: tally[FIELD[vote]] + 1, mine: mine ? vote : tally.mine };
}

/** The tally after the viewer changes their vote to `vote` (null = removed). */
export function applyVote(before: VoteTally, vote: Vote | null): VoteTally {
  const after = { ...before, mine: vote };
  if (before.mine !== null) after[FIELD[before.mine]]--;
  if (vote !== null) after[FIELD[vote]]++;
  return after;
}

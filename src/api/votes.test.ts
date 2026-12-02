// Run with `npm test`.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { addVote, applyVote, NO_VOTES } from './votes.ts';

test('adds stored votes, remembering the viewer’s own', () => {
  let tally = addVote(NO_VOTES, 1, false);
  tally = addVote(tally, 0, true);
  tally = addVote(tally, -1, false);
  tally = addVote(tally, 1, false);
  assert.deepEqual(tally, { up: 2, maybe: 1, down: 1, mine: 0 });
});

test('casting, switching and removing the viewer’s vote', () => {
  const cast = applyVote(NO_VOTES, 0);
  assert.deepEqual(cast, { up: 0, maybe: 1, down: 0, mine: 0 });
  const switched = applyVote({ ...cast, up: 3 }, 1);
  assert.deepEqual(switched, { up: 4, maybe: 0, down: 0, mine: 1 });
  assert.deepEqual(applyVote(switched, null), { up: 3, maybe: 0, down: 0, mine: null });
});

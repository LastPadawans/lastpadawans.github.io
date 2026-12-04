// Run with `npm test`.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { matches } from './search.ts';
import type { Counter } from './types.ts';

const SLKR: Counter = {
  id: 'slkr',
  type: 'squad',
  defense: {
    leader: 'Supreme Leader Kylo Ren',
    factions: ['First Order', 'Galactic Legend'],
    members: ['General Hux', 'Kylo Ren (Unmasked)'],
    tags: ['slkr', 'kylo'],
  },
  offense: [{ id: 'a1b2c3d4e5', leader: 'Jedi Master Luke Skywalker', members: ['Hermit Yoda'] }],
};

const SEE: Counter = {
  id: 'see',
  type: 'squad',
  defense: { leader: 'Sith Eternal Emperor', factions: ['Sith'], tags: ['see'] },
  offense: [{ id: 'f6e5d4c3b2', leader: 'Supreme Leader Kylo Ren', notes: 'SLKR funciona.' }],
};

const find = (text: string) => [SLKR, SEE].filter((c) => matches(c, { text })).map((c) => c.id);

test('acronym and full name find the same enemy team only', () => {
  assert.deepEqual(find('SLKR'), ['slkr']);
  assert.deepEqual(find('supreme'), ['slkr']);
  assert.deepEqual(find('kylo ren'), ['slkr']);
});

test('finds teams by faction and by tag words', () => {
  assert.deepEqual(find('first order'), ['slkr']);
  assert.deepEqual(find('galactic legend'), ['slkr']);
  assert.deepEqual(find('sith'), ['see']);
});

test('finds the enemy team by its members', () => {
  assert.deepEqual(find('hux'), ['slkr']);
  assert.deepEqual(find('unmasked'), ['slkr']);
});

test('ignores counters (and their members and notes)', () => {
  assert.deepEqual(find('luke'), []);
  assert.deepEqual(find('hermit yoda'), []);
  assert.deepEqual(find('funciona'), []);
});

test('faction filters drive the Galactic Legends / Outras tabs', () => {
  const ids = (q: Parameters<typeof matches>[1]) => [SLKR, SEE].filter((c) => matches(c, q)).map((c) => c.id);
  assert.deepEqual(ids({ faction: 'Galactic Legend' }), ['slkr']);
  assert.deepEqual(ids({ excludeFaction: 'Galactic Legend' }), ['see']);
  assert.deepEqual(ids({ faction: 'Galactic Legend', text: 'sith' }), []);
});

test('accents and case are ignored; empty text matches everything', () => {
  assert.deepEqual(find('SUPRÉME'), ['slkr']);
  assert.deepEqual(find(''), ['slkr', 'see']);
});

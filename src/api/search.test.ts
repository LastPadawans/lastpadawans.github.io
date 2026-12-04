// Run with `npm test`.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { compareUses, findAvoids, findUses, matches } from './search.ts';
import type { Counter, StoredCounter } from './types.ts';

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

// ───────────── Melhor uso de equipa ─────────────

const stored = (counter: Counter, votes: StoredCounter['votes'] = {}): StoredCounter => ({
  counter,
  updatedAt: '2026-12-04T00:00:00Z',
  updatedBy: null,
  votes,
});

const JMK_ENEMY: Counter = {
  id: 'jmk',
  type: 'squad',
  defense: { leader: 'Jedi Master Kenobi', tags: ['jmk'] },
  offense: [{ id: 'jmkvs00001', leader: 'Supreme Leader Kylo Ren', difficulty: 'hard' }],
};

const REVA_ENEMY: Counter = {
  id: 'reva',
  type: 'squad',
  defense: { leader: 'Third Sister', tags: ['reva'] },
  offense: [
    { id: 'reva000001', leader: 'Jedi Master Kenobi', members: ['Commander Ahsoka Tano'], difficulty: 'easy' },
    { id: 'reva000002', leader: 'Hera Syndulla', members: ['Captain Rex'], untested: true },
  ],
  avoid: ['JMK sem CAT (testado, falhou)', 'Sith Trio'],
};

const GLAT_ENEMY: Counter = {
  id: 'glat',
  type: 'squad',
  defense: { leader: 'Ahsoka Tano', tags: ['glat'] },
  offense: [
    { id: 'glat000001', leader: 'Jedi Master Kenobi' },
    { id: 'glat000002', leader: 'Supreme Leader Kylo Ren', difficulty: 'easy' },
  ],
};

const ALL = [
  stored(JMK_ENEMY),
  stored(REVA_ENEMY),
  stored(GLAT_ENEMY, { glat000001: { up: 3, maybe: 0, down: 0, mine: null } }),
  stored(SLKR),
];
const uses = (text: string) => findUses(ALL, text).map((u) => `${u.entry.counter.id}:${u.team.id}`);

test('finds where a team is a counter, by leader or member', () => {
  assert.deepEqual(uses('supreme leader'), ['glat:glat000002', 'jmk:jmkvs00001']);
  assert.deepEqual(uses('captain rex'), ['reva:reva000002']);
});

test('acronyms come from the enemy teams’ tags', () => {
  assert.deepEqual(uses('JMK'), ['glat:glat000001', 'reva:reva000001']);
  assert.deepEqual(uses('slkr'), uses('supreme leader'));
});

test('best first: votes, then difficulty, then tested', () => {
  // GLAT: 3 🏆 votes beats REVA's "easy"; with no votes, easy beats hard.
  assert.deepEqual(uses('kenobi'), ['glat:glat000001', 'reva:reva000001']);
  assert.deepEqual(uses('kylo'), ['glat:glat000002', 'jmk:jmkvs00001']);
  const [tested, untested] = [
    { entry: stored(REVA_ENEMY), team: { id: 'a00000', leader: 'X' } },
    { entry: stored(REVA_ENEMY), team: { id: 'b00000', leader: 'X', untested: true } },
  ];
  assert.ok(compareUses(tested, untested) < 0);
});

test('an empty search lists nothing', () => {
  assert.deepEqual(findUses(ALL, '  '), []);
});

test('"Não usar" entries that mention the team', () => {
  assert.deepEqual(
    findAvoids(ALL, 'jmk').map((a) => `${a.entry.counter.id}: ${a.text}`),
    ['reva: JMK sem CAT (testado, falhou)'],
  );
  assert.deepEqual(findAvoids(ALL, 'hera'), []);
  // "kenobi" identifies Jedi Master Kenobi, whose enemy-team acronym is "jmk".
  assert.deepEqual(findAvoids(ALL, 'kenobi').map((a) => a.text), ['JMK sem CAT (testado, falhou)']);
  assert.deepEqual(findAvoids(ALL, 'sith trio').map((a) => a.text), ['Sith Trio']);
});

test('acronyms need a tag owned by one leader; own card skipped', () => {
  const sithA: Counter = { id: 'a', type: 'squad', defense: { leader: 'Darth Traya', tags: ['traya', 'sith'] }, offense: [{ id: 'x00001', leader: 'X' }] };
  const sithB: Counter = {
    id: 'b',
    type: 'fleet',
    defense: { leader: 'Leviathan', tags: ['leviathan', 'sith'] },
    offense: [{ id: 'y00001', leader: 'Y' }],
    avoid: ['Sith Trio (falhou)'],
  };
  const entries = [stored(sithA), stored(sithB)];
  // "leviathan" must not match "Sith Trio" through the shared "sith" tag…
  assert.deepEqual(findAvoids(entries, 'leviathan'), []);
  // …but a tag owned by one leader still works as an acronym, on other teams' cards.
  const other: Counter = { id: 'c', type: 'squad', defense: { leader: 'Padmé Amidala' }, offense: [{ id: 'z00001', leader: 'Z' }], avoid: ['Traya com DC'] };
  assert.deepEqual(findAvoids([...entries, stored(other)], 'darth traya').map((a) => a.entry.counter.id), ['c']);
  // The searched team's own card is skipped: its "Não usar" list is about attacking it.
  assert.deepEqual(findAvoids([stored({ ...sithA, avoid: ['Traya mirror'] })], 'darth traya'), []);
});

test('"Não usar" matches whole words only', () => {
  const baylan: Counter = { id: 'baylan', type: 'squad', defense: { leader: 'Baylan Skoll' }, offense: [{ id: 'q00001', leader: 'Q' }], avoid: ['Revan (o medo mata-o)'] };
  assert.deepEqual(findAvoids([stored(REVA_ENEMY), stored(baylan)], 'reva'), []);
});

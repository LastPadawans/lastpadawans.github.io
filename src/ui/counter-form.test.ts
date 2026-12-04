// Run with `npm test`.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Counter, Unit } from '../api/types.ts';
import { buildCounter, emptyInput, emptyOffense, slug, toInput, unitFactions } from './counter-form.ts';

const UNITS: Unit[] = [
  { name: 'Supreme Leader Kylo Ren', kind: 'character', image: 'https://img/slkr.png', factions: ['First Order', 'Galactic Legend'] },
  { name: 'Jedi Master Kenobi', kind: 'character', image: 'https://img/jmk.png', factions: ['Galactic Legend', 'Jedi'] },
  { name: 'Padmé Amidala', kind: 'character', image: 'https://img/padme.png', factions: ['Galactic Republic'] },
  { name: 'Executor', kind: 'ship', image: 'https://img/executor.png', factions: ['Empire'] },
];

const SLKR: Counter = {
  id: 'slkr',
  type: 'squad',
  defense: {
    leader: 'Supreme Leader Kylo Ren',
    factions: ['First Order', 'Galactic Legend'],
    members: ['General Hux', 'Kylo Ren (Unmasked)'],
    tags: ['slkr', 'kylo'],
  },
  notes: 'Matar o Hux primeiro.',
  offense: [
    { id: 'aaaaaa0001', leader: 'Jedi Master Kenobi', difficulty: 'hard', condition: 'sem Dark Rey', notes: 'Arriscado.' },
    { id: 'aaaaaa0002', leader: 'Some Homebrew Team', untested: true, minGear: 'R7' },
  ],
  avoid: ['Sith Trio (testado, falhou)'],
};

test('an unchanged counter survives the form round trip', () => {
  const result = buildCounter(toInput(SLKR), { original: SLKR, units: UNITS, existingIds: ['slkr'] });
  assert.deepEqual(result, { counter: SLKR });
});

test('a new team gets a slug id and the official names', () => {
  const input = { ...emptyInput(), leader: 'padme amidala', tags: 'Galactic Republic, padme' };
  input.offense[0].leader = 'jedi master kenobi';
  const result = buildCounter(input, { units: UNITS, existingIds: ['slkr'] });
  assert.ok('counter' in result);
  const { id: offenseId, ...offense } = result.counter.offense[0];
  assert.match(offenseId, /^[a-z0-9]{10}$/);
  assert.deepEqual({ ...result.counter, offense: [offense] }, {
    id: 'padme-amidala',
    type: 'squad',
    defense: { leader: 'Padmé Amidala', factions: ['Galactic Republic'], tags: ['galactic-republic', 'padme'] },
    offense: [{ leader: 'Jedi Master Kenobi' }],
  });
});

test('refuses a new team whose id already exists', () => {
  const input = { ...emptyInput(), leader: 'SLKR' };
  input.offense[0].leader = 'Jedi Master Kenobi';
  const result = buildCounter({ ...input, leader: 'Supreme Leader Kylo Ren' }, { units: UNITS, existingIds: ['supreme-leader-kylo-ren'] });
  assert.ok('error' in result && result.error.includes('supreme-leader-kylo-ren'));
});

test('tags are slugged and de-duplicated', () => {
  const input = { ...toInput(SLKR), tags: 'SLKR, Kylo,  kylo , First Order' };
  const result = buildCounter(input, { original: SLKR, units: UNITS, existingIds: [] });
  assert.ok('counter' in result);
  assert.deepEqual(result.counter.defense.tags, ['slkr', 'kylo', 'first-order']);
});

test('ignores blank counter rows but requires a leader on filled ones', () => {
  const input = toInput(SLKR);
  input.offense.push({ ...input.offense[1], leader: '', minGear: '', untested: false, notes: '' });
  assert.ok('counter' in buildCounter(input, { original: SLKR, units: UNITS, existingIds: [] }));

  input.offense.push({ ...input.offense[1], leader: '  ', notes: 'sem líder' });
  assert.deepEqual(buildCounter(input, { original: SLKR, units: UNITS, existingIds: [] }), {
    error: 'Cada counter precisa de um líder.',
  });
});

test('requires a defense leader and at least one counter', () => {
  assert.deepEqual(buildCounter(emptyInput(), { units: UNITS, existingIds: [] }), {
    error: 'Indica o líder da equipa inimiga.',
  });
  assert.deepEqual(buildCounter({ ...emptyInput(), leader: 'X' }, { units: UNITS, existingIds: [] }), {
    error: 'Adiciona pelo menos um counter.',
  });
});

test('keeps names that are not known units as typed', () => {
  const input = toInput(SLKR);
  input.offense[1].leader = '  Another Homebrew Team ';
  const result = buildCounter(input, { original: SLKR, units: UNITS, existingIds: [] });
  assert.ok('counter' in result);
  assert.equal(result.counter.offense[1].leader, 'Another Homebrew Team');
});

test('offense ids survive reordering, and new teams get a fresh unique id', () => {
  const input = toInput(SLKR);
  input.offense.reverse();
  input.offense.push({ ...emptyOffense(), leader: 'Padmé Amidala' });
  const result = buildCounter(input, { original: SLKR, units: UNITS, existingIds: [] });
  assert.ok('counter' in result);
  const ids = result.counter.offense.map((team) => team.id);
  assert.deepEqual(ids.slice(0, 2), ['aaaaaa0002', 'aaaaaa0001']);
  assert.match(ids[2], /^[a-z0-9]{10}$/);
  assert.equal(new Set(ids).size, 3);
});

test('factions come from the enemy leader automatically', () => {
  const input = { ...emptyInput(), leader: 'Jedi Master Kenobi' };
  input.offense[0].leader = 'Padmé Amidala';
  const result = buildCounter(input, { units: UNITS, existingIds: [] });
  assert.ok('counter' in result);
  assert.deepEqual(result.counter.defense.factions, ['Galactic Legend', 'Jedi']);
});

test('changing the leader replaces the factions; unknown leaders keep them only if unchanged', () => {
  const changed = buildCounter({ ...toInput(SLKR), leader: 'Padmé Amidala' }, { original: SLKR, units: UNITS, existingIds: [] });
  assert.ok('counter' in changed);
  assert.deepEqual(changed.counter.defense.factions, ['Galactic Republic']);

  const homebrew = { ...SLKR, defense: { ...SLKR.defense, leader: 'Homebrew Boss', factions: ['Custom'] } };
  const kept = buildCounter(toInput(homebrew), { original: homebrew, units: UNITS, existingIds: [] });
  assert.ok('counter' in kept);
  assert.deepEqual(kept.counter.defense.factions, ['Custom']);

  const renamed = buildCounter({ ...toInput(homebrew), leader: 'Other Boss' }, { original: homebrew, units: UNITS, existingIds: [] });
  assert.ok('counter' in renamed && !('factions' in renamed.counter.defense));
});

test('unitFactions looks the leader up by name', () => {
  assert.deepEqual(unitFactions(UNITS, 'supreme leader kylo ren'), ['First Order', 'Galactic Legend']);
  assert.deepEqual(unitFactions(UNITS, 'Unknown'), []);
});

test('members: official names for units, free text kept, blanks and duplicates dropped', () => {
  const input = toInput(SLKR);
  input.members = ['padme amidala', 'Padmé Amidala', 'Mara Jade (omicron)', '  '];
  input.offense[0].members = ['REFORÇO 1: Rogue One'];
  const result = buildCounter(input, { original: SLKR, units: UNITS, existingIds: [] });
  assert.ok('counter' in result);
  assert.deepEqual(result.counter.defense.members, ['Padmé Amidala', 'Mara Jade (omicron)']);
  assert.deepEqual(result.counter.offense[0].members, ['REFORÇO 1: Rogue One']);
});

test('a counter row with only an empty member list counts as blank', () => {
  const input = toInput(SLKR);
  input.offense.push(emptyOffense());
  const result = buildCounter(input, { original: SLKR, units: UNITS, existingIds: [] });
  assert.ok('counter' in result);
  assert.equal(result.counter.offense.length, 2);
});

test('slug', () => {
  assert.equal(slug("Bo-Katan (Mand'alor)"), 'bo-katan-mand-alor');
  assert.equal(slug('  Padmé Amidala '), 'padme-amidala');
});

// Run with `npm test`.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Unit } from '../api/types.ts';
import { filter } from './combobox.ts';

const unit = (name: string, kind: Unit['kind'] = 'character'): Unit => ({ name, kind, image: `https://img/${name}` });
const UNITS = [
  unit('Ahsoka Tano'),
  unit('Ahsoka Tano (Fulcrum)'),
  unit('Commander Ahsoka Tano'),
  unit('Padmé Amidala'),
  unit('Executor', 'ship'),
];
const names = (units: Unit[]) => units.map((u) => u.name);

test('an empty query lists every unit of that kind, alphabetically', () => {
  assert.deepEqual(names(filter(UNITS, 'character', '')), [
    'Ahsoka Tano',
    'Ahsoka Tano (Fulcrum)',
    'Commander Ahsoka Tano',
    'Padmé Amidala',
  ]);
  assert.deepEqual(names(filter(UNITS, 'ship', '')), ['Executor']);
});

test('matches every word, ignoring case and accents, prefix matches first', () => {
  assert.deepEqual(names(filter(UNITS, 'character', 'tano ahsoka')), [
    'Ahsoka Tano',
    'Ahsoka Tano (Fulcrum)',
    'Commander Ahsoka Tano',
  ]);
  assert.deepEqual(names(filter(UNITS, 'character', 'PADME')), ['Padmé Amidala']);
  assert.deepEqual(names(filter(UNITS, 'character', 'ahsoka')).at(-1), 'Commander Ahsoka Tano');
});

// Run with `npm test` (Node's built-in test runner; no Deno needed).
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { roleFor } from './roles.ts';

const LIDER = '1511469459087429732';
const OFFICER = '1423237058763423754';
const PADAWANS = '1423330924011061419';

test('maps each guild role', () => {
  assert.equal(roleFor([LIDER]), 'leader');
  assert.equal(roleFor([OFFICER]), 'officer');
  assert.equal(roleFor([PADAWANS]), 'member');
});

test('picks the highest role when a member has several', () => {
  assert.equal(roleFor([PADAWANS, OFFICER]), 'officer');
  assert.equal(roleFor([PADAWANS, LIDER, OFFICER]), 'leader');
});

test('denies members without any guild role', () => {
  assert.equal(roleFor([]), null);
  assert.equal(roleFor(['999']), null);
});

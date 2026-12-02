// Run with `npm test`.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { QUOTES, randomQuote, renderLoading } from './loading.ts';

test('never shows the same quote twice in a row', () => {
  const fixed = () => 0.5; // always the same random number
  let previous = randomQuote(fixed);
  for (let i = 0; i < 20; i++) {
    const next = randomQuote(fixed);
    assert.notEqual(next, previous);
    previous = next;
  }
});

test('every quote has text and an attribution', () => {
  for (const quote of QUOTES) {
    assert.ok(quote.text.trim() && quote.by.trim(), JSON.stringify(quote));
  }
});

test('escapes the quote in the markup', () => {
  const html = renderLoading({ text: '<b>"hi"</b>', by: 'R2 & D2' });
  assert.ok(!html.includes('<b>'));
  assert.ok(html.includes('R2 &#38; D2'));
});

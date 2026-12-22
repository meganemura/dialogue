import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

const asset = (name: string) => readFileSync(new URL(`../src/assets/${name}`, import.meta.url), 'utf8');

// Two files hold the query. If they drift apart, a phone shows a button for a mode the script refuses.
test('the style hides the button to present on the same screens where the script refuses to present', () => {
  const style = /@media ([^{]+) \{ \.bar \.mode \{ display: none; \} \}/.exec(asset('deck.css'))?.[1];
  const script = /const phone = matchMedia\('([^']+)'\)/.exec(asset('deck.js'))?.[1];
  assert.equal(style, '(hover: none) and (max-width: 600px), (hover: none) and (max-height: 500px)');
  assert.equal(script, style);
});

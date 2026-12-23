import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { build } from '../src/build.ts';

// The reader is not one of the speakers, so the page must say who the right side is as well.
test('each turn opens with its speaker\'s name, on both sides', () => {
  const dir = mkdtempSync(join(tmpdir(), 'dialogue-'));
  writeFileSync(join(dir, '01.md'), '**Mio**: hi\n\nmore\n\n**Ren**: hello\n\n**Mio**: bye');
  const site = build(dir);
  const names = [...String(site.get('01.html')).matchAll(/class="[^"]*\bline (left|right)[^>]*>.*?<span class="name">([^<]*)</g)].map((m) => [m[1], m[2]]);
  assert.deepEqual(names, [['right', 'Mio'], ['left', 'Ren'], ['right', 'Mio']]);
  assert.doesNotMatch(String(site.get('assets/deck.css')), /\.name \{ display: none/);
});

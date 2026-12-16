import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { build } from '../src/build.ts';

test('the folder chooses a theme, and an article can choose its own', () => {
  const dir = mkdtempSync(join(tmpdir(), 'dialogue-'));
  writeFileSync(join(dir, 'dialogue.json'), '{"theme": "green"}');
  writeFileSync(join(dir, '01.md'), '**A**: hi');
  writeFileSync(join(dir, '02.md'), '---\ntheme: blue\n---\n**A**: hi');
  const site = build(dir);
  assert.match(String(site.get('01.html')), /<body class="deck theme-green">/);
  assert.match(String(site.get('02.html')), /<body class="deck">/);
  assert.match(String(site.get('index.html')), /<body class="series theme-green">/);
});

test('a theme name that is not a plain word is ignored', () => {
  const dir = mkdtempSync(join(tmpdir(), 'dialogue-'));
  writeFileSync(join(dir, '01.md'), '---\ntheme: "x\\" onload=\\"y"\n---\n**A**: hi');
  assert.match(String(build(dir).get('01.html')), /<body class="deck">/);
});

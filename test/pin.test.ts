import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { build } from '../src/build.ts';

test('a pinned step carries its group, and an unpinned step says so', () => {
  const dir = mkdtempSync(join(tmpdir(), 'dialogue-'));
  writeFileSync(join(dir, '01.md'), '**A**: hi\n\n::: pin\n**B**: look\n:::\n\n::: unpin\n:::\n\n**A**: ok');
  const html = String(build(dir).get('01.html'));
  assert.match(html, /<div class="step line left first last" data-step="1" data-pin="1" data-actor="[^"]+">/);
  assert.match(html, /<div class="step line right first last" data-step="2" data-unpin data-actor="[^"]+">/);
  assert.match(html, /<body class="deck">/);
});

test('the folder or an article can turn the automatic pin of code off', () => {
  const dir = mkdtempSync(join(tmpdir(), 'dialogue-'));
  writeFileSync(join(dir, 'dialogue.json'), '{"pin": "manual"}');
  writeFileSync(join(dir, '01.md'), '**A**: hi');
  writeFileSync(join(dir, '02.md'), '---\npin: auto\n---\n**A**: hi');
  const site = build(dir);
  assert.match(String(site.get('01.html')), /<body class="deck" data-pin="manual">/);
  assert.match(String(site.get('02.html')), /<body class="deck">/);
});

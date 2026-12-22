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

// The thread's outline: which steps share an element, and which of them are kept in view.
function outline(markdown: string): string {
  const dir = mkdtempSync(join(tmpdir(), 'dialogue-'));
  writeFileSync(join(dir, '01.md'), markdown);
  const html = String(build(dir).get('01.html'));
  const thread = html.slice(html.indexOf('<main'), html.indexOf('</main>'));
  return [...thread.matchAll(/^<div class="(held|kept)">$|^<\/div>$|data-step="(\d+)"/gm)]
    .map((m) => m[1] ? `${m[1]}(` : m[2] ?? ')').join(' ');
}

const CODE = '```ruby\n1\n```';

test('a group shares an element with the talk about it, up to the next group or scene', () => {
  assert.equal(
    outline(`**A**: hi\n\n${CODE}\n\n${CODE}\n\n**B**: one\n\n**A**: two\n\n${CODE}\n\n**B**: three\n\n## Next\n\n**A**: four`),
    '0 held( kept( 1 2 ) 3 4 ) held( kept( 5 ) 6 ) 7 8',
  );
});

test('an unpin, a big slide, and a summary end the talk about a group', () => {
  for (const end of ['::: unpin\n:::\n\n**A**: on', '::: big\nWow\n:::', '::: summary\n- so\n:::']) {
    assert.equal(outline(`**A**: hi\n\n${CODE}\n\n**B**: one\n\n${end}`), '0 held( kept( 1 ) 2 ) 3');
  }
});

test('a group with no talk after it, and code under a manual pin, stay plain steps', () => {
  assert.equal(outline(`**A**: hi\n\n${CODE}\n\n## Next`), '0 1 2');
  assert.equal(outline(`---\npin: manual\n---\n**A**: hi\n\n${CODE}\n\n**B**: one`), '0 1 2');
});

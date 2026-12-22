import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { build } from '../src/build.ts';

function series(files: Record<string, string>): string {
  const dir = mkdtempSync(join(tmpdir(), 'dialogue-'));
  for (const [name, text] of Object.entries(files)) writeFileSync(join(dir, name), text);
  return dir;
}

test('a folder builds one page per article with dialogue, and a list of threads', () => {
  const dir = series({
    'README.md': '# Series\n\nAbout it.\n\n| table |\n| --- |\n| x |',
    '01-a.md': '---\ntitle: "Series 1: First"\n---\n**A**: hi, see [two](02-b.md#s-x)',
    '02-b.md': '# Series 2: Second\n\n**B**: yo',
    'notes.md': '# Notes without dialogue',
  });
  const site = build(dir);
  assert.ok(site.has('01-a.html') && site.has('02-b.html') && site.has('index.html'));
  assert.ok(!site.has('notes.html'));
  const first = String(site.get('01-a.html'));
  assert.match(first, /href="02-b.html#s-x"/);
  assert.match(first, /class="nav next" href="02-b.html"><small>Next<\/small>Second<\/a>/);
  const index = String(site.get('index.html'));
  assert.match(index, /<p>About it.<\/p>/);
  assert.match(index, /<small>Series 1<\/small><strong>First<\/strong><span class="preview">A: hi, see two<\/span>/);
  assert.ok(site.has('assets/stickers/ok.svg') && site.has('assets/deck.js'));
});

test('a sticker of the series folder wins its name and is copied', () => {
  const dir = series({ '01.md': '**A**: :ok:' });
  const site = build(join(dir, '01.md'));
  assert.match(String(site.get('01.html')), /<img src="assets\/stickers\/ok.svg" alt=":ok:">/);
});

// A browser draws a shape whose fill it cannot read in black, with no error, so a broken value is caught here.
test('every fill and stroke of the built-in stickers is a color', () => {
  const dir = series({ '01.md': '**A**: hi' });
  for (const [name, content] of build(join(dir, '01.md'))) {
    if (!name.startsWith('assets/stickers/')) continue;
    for (const [, value] of String(content).matchAll(/ (?:fill|stroke)="([^"]*)"/g)) {
      assert.match(value, /^(none|#[0-9a-f]{3}|#[0-9a-f]{6})$/i, `${name}: ${value}`);
    }
  }
});

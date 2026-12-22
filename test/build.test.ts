import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { test } from 'node:test';
import { build } from '../src/build.ts';

function series(files: Record<string, string>): string {
  const dir = mkdtempSync(join(tmpdir(), 'dialogue-'));
  for (const [name, text] of Object.entries(files)) {
    mkdirSync(dirname(join(dir, name)), { recursive: true });
    writeFileSync(join(dir, name), text);
  }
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

test('an actor with a sticker set sends its stickers, and the shared ones it has not', () => {
  const dir = series({
    'dialogue.json': JSON.stringify({ cast: { B: { stickers: 'foreman' } } }),
    'stickers/foreman/ok.svg': '<svg/>',
    'stickers/hi.svg': '<svg/>',
    '01.md': '**A**: :ok:\n\n**B**: :ok:\n\n**B**: :wow:\n\n**B**: :hi:',
  });
  const site = build(dir);
  const sent = [...String(site.get('01.html')).matchAll(/<img src="([^"]*)" alt=":/g)].map((m) => m[1]);
  assert.deepEqual(sent, ['assets/stickers/ok.svg', 'stickers/foreman/ok.svg', 'assets/stickers/foreman/wow.svg', 'stickers/hi.svg']);
  assert.deepEqual(sent.filter((path) => !site.has(path)), []);
});

test('a sticker only one actor has stays text for the others', () => {
  const dir = series({
    'dialogue.json': JSON.stringify({ cast: { B: { stickers: 'cat' } } }),
    'stickers/cat/purr.svg': '<svg/>',
    '01.md': '**A**: :purr:\n\n**B**: :purr:',
  });
  const page = String(build(dir).get('01.html'));
  assert.match(page, /<p>:purr:<\/p>/);
  assert.equal(page.match(/<img src="stickers\/cat\/purr.svg"/g)?.length, 1);
});

test('a set nobody uses stays out of the site, and a set that does not exist is refused', () => {
  const plain = build(series({ '01.md': '**A**: hi' }));
  assert.deepEqual([...plain.keys()].filter((path) => path.includes('foreman')), []);
  const dir = series({ 'dialogue.json': JSON.stringify({ cast: { A: { stickers: 'forman' } } }), '01.md': '**A**: hi' });
  assert.throws(() => build(dir), { message: 'dialogue.json: A uses the sticker set "forman", but there is no stickers/forman/' });
});

// A browser draws a shape whose fill it cannot read in black, with no error, so a broken value is caught here.
test('every fill and stroke of the built-in stickers is a color', () => {
  const dir = series({ 'dialogue.json': JSON.stringify({ cast: { A: { stickers: 'foreman' } } }), '01.md': '**A**: hi' });
  const site = build(dir);
  assert.equal([...site.keys()].filter((path) => path.startsWith('assets/stickers/')).length, 12);
  for (const [name, content] of site) {
    if (!name.startsWith('assets/stickers/')) continue;
    for (const [, value] of String(content).matchAll(/ (?:fill|stroke)="([^"]*)"/g)) {
      assert.match(value, /^(none|#[0-9a-f]{3}|#[0-9a-f]{6})$/i, `${name}: ${value}`);
    }
  }
});

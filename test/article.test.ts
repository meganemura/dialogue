import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { parseArticle, renderArticleBody } from '../src/article.ts';
import { build } from '../src/build.ts';

const html = (md: string) => renderArticleBody(parseArticle(md));

test('the lines of a paragraph flow, with no space beside a Japanese character', () => {
  assert.equal(html('one\ntwo'), '<p>one two</p>');
  assert.equal(html('一つ。\nRBS も。\n二つ。'), '<p>一つ。RBS も。二つ。</p>');
  assert.equal(html('- a\n  b\n\n> c\n> d'), '<ul><li>a b</li></ul>\n<blockquote><p>c d</p></blockquote>');
  assert.equal(html('```\na\nb\n```'), '<pre class="code"><code><span class="ln">a</span><span class="ln">b</span></code></pre>');
});

test('the title comes from the front matter or the first heading, and is not drawn twice', () => {
  assert.equal(parseArticle('---\ntitle: T\n---\nx').title, 'T');
  const article = parseArticle('# The `T`\n\nx');
  assert.equal(article.title, 'The T');
  assert.equal(renderArticleBody(article), '<p>x</p>');
});

test('a heading can be linked to, and a cell of a wide table knows its column', () => {
  assert.equal(html('## まだ できない'), '<h2 id="s-まだ-できない">まだ できない</h2>');
  assert.match(html('| `a` | b | c |\n| --- | --- | --- |\n| 1 | 2 | 3 |'), /<tr><td data-head="a">1<\/td><td data-head="b">2<\/td><td data-head="c">3<\/td><\/tr>/);
  assert.match(html('| a | b |\n| --- | --- |\n| 1 | 2 |'), /<div class="table"><table>.*<tr><td>1<\/td><td>2<\/td><\/tr>/);
});

test('an article of the folder has its page, and stands below the threads', () => {
  const dir = mkdtempSync(join(tmpdir(), 'dialogue-'));
  writeFileSync(join(dir, 'dialogue.json'), '{"title": "S", "theme": "green", "articles": ["notes.md"]}');
  writeFileSync(join(dir, '01.md'), '# One\n\n**A**: see [notes](notes.md#s-x)');
  writeFileSync(join(dir, 'notes.md'), '---\ntitle: Notes\ndescription: "What it is"\n---\n**A**: [one](01.md)');
  const site = build(dir);
  const page = String(site.get('notes.html'));
  assert.match(page, /<body class="article theme-green">/);
  assert.match(page, /<h1>Notes<\/h1>\n<p><strong>A<\/strong>: <a href="01.html">one<\/a><\/p>/);
  assert.doesNotMatch(page, /<script/);
  assert.match(String(site.get('01.html')), /href="notes.html#s-x"/);
  assert.doesNotMatch(String(site.get('01.html')), /class="nav next"/);
  const index = String(site.get('index.html'));
  assert.match(index, /<h3 class="series-articles">Articles<\/h3>\n<ul class="threads articles">\n<li><a href="notes.html">[\s\S]*<strong>Notes<\/strong><span class="preview">What it is<\/span>/);
  assert.equal(index.match(/class="count"/g)?.length, 1);
});

test('a folder with no article has no list of them', () => {
  const dir = mkdtempSync(join(tmpdir(), 'dialogue-'));
  writeFileSync(join(dir, '01.md'), '**A**: hi');
  assert.doesNotMatch(String(build(dir).get('index.html')), /series-articles/);
});

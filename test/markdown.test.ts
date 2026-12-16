import assert from 'node:assert/strict';
import { test } from 'node:test';
import { parseBlocks, renderBlocks, renderInline } from '../src/markdown.ts';

const html = (md: string) => renderBlocks(parseBlocks(md));

test('raw HTML is escaped, never passed through', () => {
  assert.equal(renderInline('<script>x</script> & "q"'), '&lt;script&gt;x&lt;/script&gt; &amp; &quot;q&quot;');
});

test('a link may not run script', () => {
  assert.equal(renderInline('[x](javascript:alert(1))'), '<a href="#">x</a>)');
  assert.equal(renderInline('[x](https://a.example/b)'), '<a href="https://a.example/b">x</a>');
});

test('a line break inside a paragraph stays a break', () => {
  assert.equal(html('one\ntwo'), '<p>one<br>two</p>');
});

test('inline marks: code, strong, emphasis', () => {
  assert.equal(renderInline('`a*b` **c** *d*'), '<code>a*b</code> <strong>c</strong> <em>d</em>');
});

test('a table keeps a pipe inside code and its alignment', () => {
  assert.equal(html('| a | b |\n| :-- | --: |\n| `x|y` | 2 |'),
    '<div class="table"><table><thead><tr><th style="text-align:left">a</th><th style="text-align:right">b</th></tr></thead><tbody><tr><td style="text-align:left"><code>x|y</code></td><td style="text-align:right">2</td></tr></tbody></table></div>');
});

test('a list item continues on lazy lines and nests under its indent', () => {
  assert.equal(html('- a\n  b\n- c\n  - d'), '<ul><li>a<br>b</li><li><p>c</p>\n<ul><li>d</li></ul></li></ul>');
});

test('a mermaid fence becomes a diagram source', () => {
  assert.equal(html('```mermaid\nA-->B\n```'), '<pre class="mermaid">A--&gt;B</pre>');
});

test('code keeps each line in its own span, so a long line can wrap under itself', () => {
  assert.equal(html('```ruby\na < b\n\nc\n```'), '<pre class="code" data-lang="ruby"><code><span class="ln">a &lt; b</span><span class="ln"> </span><span class="ln">c</span></code></pre>');
});

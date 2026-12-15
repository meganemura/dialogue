import assert from 'node:assert/strict';
import { test } from 'node:test';
import { castOf, parseDeck } from '../src/deck.ts';

const kinds = (source: string, stamps: string[] = []) =>
  parseDeck(source, (s) => stamps.includes(s)).steps.map((s) => s.kind === 'bubble' ? `${s.speaker}:${s.block.kind}${s.first ? '' : '+'}` : 'speaker' in s ? `${s.speaker}:${s.kind}` : s.kind);

test('a bold name and a colon open a line of dialogue, in ASCII or full-width', () => {
  assert.deepEqual(kinds('**Mio**: hi\n\n**Ren**：hello'), ['Mio:paragraph', 'Ren:paragraph']);
});

test('blocks after a line belong to the same turn, as more bubbles', () => {
  assert.deepEqual(kinds('**Ren**: look\n\n```ruby\nx\n```\n\n- a\n- b\n\nso.'), ['Ren:paragraph', 'Ren:code+', 'Ren:list+', 'Ren:paragraph+']);
});

test('text before any line, after a heading, is narration; the heading is a scene', () => {
  assert.deepEqual(kinds('Intro.\n\n## One\n\nStill narration.\n\n**Mio**: now'), ['narration', 'scene', 'narration', 'Mio:paragraph']);
});

test('a scene ends the turn, so text after it is narration again', () => {
  assert.deepEqual(kinds('**Mio**: a\n\n## Two\n\nquiet'), ['Mio:paragraph', 'scene', 'narration']);
});

test('a known stamp alone on a line is a stamp; an unknown one stays text', () => {
  assert.deepEqual(kinds('**Mio**: :ok:\n\n**Ren**: :nope:', ['ok']), ['Mio:stamp', 'Ren:paragraph']);
});

test('one to three emoji alone are a big emoji', () => {
  assert.deepEqual(kinds('**Mio**: 😮\n\n**Mio**: 😮 hi'), ['Mio:emoji', 'Mio:paragraph+']);
});

test('big and note containers are steps; narration after a note joins it', () => {
  assert.deepEqual(kinds('::: big accent\nWow\n:::\n\n**Mio**: a\n\n::: note\nn\n:::\n\nafter'), ['big', 'Mio:paragraph', 'narration']);
  const big = parseDeck('::: big accent\nWow\n:::').steps[0];
  assert.equal(big.kind === 'big' && big.tone, 'accent');
});

test('the title comes from front matter, else the first level-one heading', () => {
  assert.equal(parseDeck('---\ntitle: "A: b"\n---\n# C').title, 'A: b');
  assert.equal(parseDeck('# C\n\n**x**: y').title, 'C');
});

test('the first speaker without a side sits on the right, the rest on the left', () => {
  const cast = castOf(['A', 'B', 'C']);
  assert.deepEqual([...cast.values()].map((a) => a.side), ['right', 'left', 'left']);
  const configured = castOf(['A', 'B'], { B: { side: 'right' } });
  assert.deepEqual([...configured.values()].map((a) => a.side), ['left', 'right']);
});

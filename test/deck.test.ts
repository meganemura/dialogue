import assert from 'node:assert/strict';
import { test } from 'node:test';
import { castOf, parseDeck } from '../src/deck.ts';

const kinds = (source: string, stickers: string[] = []) =>
  parseDeck(source, (s) => stickers.includes(s)).steps.map((s) => s.kind === 'bubble' ? `${s.speaker}:${s.block.kind}${s.first ? '' : '+'}` : 'speaker' in s ? `${s.speaker}:${s.kind}` : s.kind);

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

test('a known sticker alone on a line is a sticker; an unknown one stays text', () => {
  assert.deepEqual(kinds('**Mio**: :ok:\n\n**Ren**: :nope:', ['ok']), ['Mio:sticker', 'Ren:paragraph']);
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

test('a plus and emoji is a reaction on the last line, and does not split the turn around it', () => {
  const deck = parseDeck('**Ren**: one\n\n**Mio**: +👍\n\n**Ren**: two');
  assert.deepEqual(deck.steps.map((s) => s.kind), ['bubble', 'reaction', 'bubble']);
  const [, reaction, two] = deck.steps;
  assert.ok(reaction.kind === 'reaction' && reaction.target === 0 && reaction.text === '👍');
  assert.ok(two.kind === 'bubble' && !two.first);
});

test('a plus with text, or with nothing to react to, stays a line', () => {
  assert.deepEqual(kinds('**Mio**: +1 agreed'), ['Mio:paragraph']);
  assert.deepEqual(kinds('**Mio**: +👍'), ['Mio:paragraph']);
});

test('a summary container is its own step, with an optional title', () => {
  const step = parseDeck('::: summary In short\n- a\n:::').steps[0];
  assert.ok(step.kind === 'summary' && step.title === 'In short' && step.blocks[0].kind === 'list');
});

test('a pin marks everything it wraps as one group, and an unpin marks the next step', () => {
  const deck = parseDeck('**Ren**: a\n\n::: pin\n```ts\nx\n```\n\n**Mio**: b\n:::\n\n**Mio**: c\n\n::: pin\n::: summary S\n- d\n:::\n:::\n\n::: unpin\n:::\n\n**Ren**: e');
  assert.deepEqual(deck.steps.map((s) => [s.kind, s.pin ?? 0, s.unpin ?? false]), [
    ['bubble', 0, false], ['bubble', 1, false], ['bubble', 1, false], ['bubble', 0, false], ['summary', 2, false], ['bubble', 0, true],
  ]);
});

test('narration does not join narration across a pin', () => {
  const deck = parseDeck('a\n\n::: pin\nb\n:::\n\nc');
  assert.deepEqual(deck.steps.map((s) => [s.kind, s.pin ?? 0]), [['narration', 0], ['narration', 1], ['narration', 0]]);
});

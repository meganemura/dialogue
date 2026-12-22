import assert from 'node:assert/strict';
import { test } from 'node:test';
import { highlight } from '../src/highlight.ts';

// "[kind text]" for each colored part, so a line reads as it is written.
const marks = (line: string, lang: string) =>
  highlight(line, lang).replace(/<span class="hl-(\w+)">(.*?)<\/span>/g, '[$1 $2]').replaceAll('&quot;', '"').replaceAll('&gt;', '>');

test('Ruby: keywords, constants, symbols, and labels', () => {
  assert.equal(marks('orders = Order.where(status: "paid", kind: :gift)', 'ruby'),
    'orders = [type Order].where([key status:] [string "paid"], [key kind:] [key :gift])');
  assert.equal(marks('gem "sigfactory", require: false # dev', 'ruby'),
    'gem [string "sigfactory"], [key require:] [keyword false] [comment # dev]');
  assert.equal(marks('  def self.wide? = @width > 20', 'ruby'),
    '  [keyword def] [keyword self].[name wide?] = [key @width] > [number 20]');
});

test('Ruby: a word that only looks like a keyword stays plain', () => {
  assert.equal(marks('x.end; ending; nil?; A::B', 'ruby'), 'x.end; ending; nil?; [type A]::[type B]');
});

test('Ruby: the code inside a string is colored as code, and a # in a string is no comment', () => {
  assert.equal(marks('"For #{@order.name}!"', 'ruby'), '[string "For ]#{[key @order].name}[string !"]');
});

test('RBS, shell, JSON, TypeScript, and Lean', () => {
  assert.equal(marks('def note: (Order order) -> String?', 'rbs'), '[keyword def] [name note]: ([type Order] order) -> [type String]?');
  assert.equal(marks('bundle exec rake --trace "a b"', 'sh'), '[name bundle] exec rake [key --trace] [string "a b"]');
  assert.equal(marks('"a": ["b", true, -1.5]', 'json'), '[key "a"]: [[string "b"], [keyword true], [number -1.5]]');
  assert.equal(marks('const x: Map = new Map(); // y', 'ts'), '[keyword const] x: [type Map] = [keyword new] [type Map](); [comment // y]');
  assert.equal(marks('theorem zero_plus (n : Nat) : 0 + n = n := by', 'lean'), '[keyword theorem] [name zero_plus] (n : [type Nat]) : [number 0] + n = n := [keyword by]');
});

test('a language with no list, and one named like a property of every object, stay plain and escaped', () => {
  assert.equal(highlight('a < "b"', 'cobol'), 'a &lt; &quot;b&quot;');
  assert.equal(highlight('a < b', 'constructor'), 'a &lt; b');
});

test('taking the spans away gives back the escaped line', () => {
  const lines = ['def x(a:, b: 1) = "#{a["k"]} <b>" # é 🎉', "'open", '"open #{x', '@', '::', '🎉x', '-- <', '{"a": 1}'];
  for (const lang of ['ruby', 'rbs', 'sh', 'json', 'ts', 'lean']) {
    for (const line of lines) assert.equal(highlight(line, lang).replace(/<\/?span[^>]*>/g, ''), highlight(line, ''), `${lang}: ${line}`);
  }
});

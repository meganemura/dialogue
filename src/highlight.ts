// Colors one line of code: a line in, HTML with a span around each part that has a color out.
// It is a short list of patterns per language and not a parser, since a chat shows a few lines at a
// time and a library would be the project's first dependency. What no pattern knows keeps the plain
// color, and so does a language with no list. It escapes every character, and it reads each line
// alone, so a string or a comment that runs over several lines has its color on its first line only.

import { escapeHtml } from './escape.ts';

type Rule = [kind: Kind | null, pattern: RegExp];
type Kind = 'comment' | 'string' | 'keyword' | 'type' | 'name' | 'key' | 'number';

const DOUBLE = /"(?:\\.|[^"\\])*"/y;
const SINGLE = /'(?:\\.|[^'\\])*'/y;
const NUMBER = /\d[\d_]*(?:\.\d+)?/y;
const HASH_COMMENT = /#.*/y;

const words = (list: string) => new RegExp(`(?<![.\\w])(?:${list.split(' ').join('|')})(?![\\w?!:])`, 'y');

// The first pattern that matches where the reader stands wins, so a list goes from narrow to wide.
// The last pattern of most lists takes a whole word, or a keyword could match inside one.
const ruby: Rule[] = [
  ['string', DOUBLE],
  ['string', SINGLE],
  ['comment', HASH_COMMENT],
  [null, /::/y],
  ['key', /:[A-Za-z_]\w*[?!]?/y],
  ['name', /(?<=\bdef +(?:self\.)?)(?!self\.)[A-Za-z_]\w*[?!]?/y],
  ['key', /[A-Za-z_]\w*:(?!:)/y],
  ['key', /@{1,2}\w+|\$\w+/y],
  ['keyword', words('alias and begin break case class def do else elsif end ensure false for if in module next nil not or raise redo require require_relative rescue retry return self super then true undef unless until when while yield attr_accessor attr_reader attr_writer extend include prepend private protected')],
  ['type', /[A-Z]\w*/y],
  ['number', NUMBER],
  [null, /\w+[?!]?/y],
];

const rbs: Rule[] = [
  ['string', DOUBLE],
  ['comment', HASH_COMMENT],
  ['name', /(?<=\bdef +(?:self\.)?)(?!self\.)[A-Za-z_]\w*[?!]?/y],
  ['key', /@{1,2}\w+/y],
  ['keyword', words('alias attr_accessor attr_reader attr_writer bool bot class def end extend false in include instance interface module nil out private public self singleton top true type untyped void')],
  ['type', /[A-Z]\w*/y],
  ['number', NUMBER],
  [null, /\w+[?!]?/y],
];

const sh: Rule[] = [
  ['string', DOUBLE],
  ['string', SINGLE],
  ['comment', /(?<=^|\s)#.*/y],
  ['name', /(?<=^\s*(?:\$ )?)[\w./-]+/y],
  ['key', /(?<=\s)--?[\w-]+|\$\{?\w+\}?/y],
  [null, /[\w./-]+/y],
];

const json: Rule[] = [
  ['key', /"(?:\\.|[^"\\])*"(?=\s*:)/y],
  ['string', DOUBLE],
  ['keyword', words('true false null')],
  ['number', /-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?/y],
];

const script: Rule[] = [
  ['comment', /\/\/.*|\/\*.*?\*\//y],
  ['string', DOUBLE],
  ['string', SINGLE],
  ['string', /`(?:\\.|[^`\\])*`/y],
  ['name', /(?<=\bfunction +)[\w$]+/y],
  ['keyword', words('as async await break case catch class const continue default delete do else export extends false finally for from function if import in instanceof interface let new null of return static super switch this throw true try type typeof undefined var void while yield')],
  ['type', /[A-Z][\w$]*/y],
  ['number', NUMBER],
  [null, /[\w$]+/y],
];

const lean: Rule[] = [
  ['comment', /--.*/y],
  ['string', DOUBLE],
  ['name', /(?<=\b(?:theorem|lemma|def) +)[\w.']+/y],
  ['keyword', words('by def else end example fun have if import in inductive lemma let match namespace open show structure then theorem where with')],
  ['type', /[A-Z][\w.]*/y],
  ['number', NUMBER],
  [null, /[\w']+/y],
];

const LANGUAGES: Record<string, Rule[]> = {
  ruby, rb: ruby, rbs, sh, bash: sh, shell: sh, json, lean,
  js: script, javascript: script, ts: script, typescript: script,
};

export function highlight(line: string, lang: string): string {
  const rules = Object.hasOwn(LANGUAGES, lang) ? LANGUAGES[lang] : null;
  if (!rules) return escapeHtml(line);
  let out = '';
  let at = 0;
  while (at < line.length) {
    const [kind, text] = next(rules, line, at);
    at += text.length;
    // Ruby runs the code inside "#{...}", so that part is colored as code.
    if (kind === 'string' && rules === ruby && text.startsWith('"')) {
      out += text.split(/(#\{[^}]*\})/).map((part, k) => k % 2
        ? `#{${highlight(part.slice(2, -1), lang)}}`
        : paint('string', part)).join('');
    } else out += paint(kind, text);
  }
  return out;
}

function next(rules: Rule[], line: string, at: number): [Kind | null, string] {
  for (const [kind, pattern] of rules) {
    pattern.lastIndex = at;
    const text = pattern.exec(line)?.[0];
    if (text) return [kind, text];
  }
  // A whole character, since half of an emoji is not one.
  return [null, String.fromCodePoint(line.codePointAt(at)!)];
}

function paint(kind: Kind | null, text: string): string {
  return kind && text ? `<span class="hl-${kind}">${escapeHtml(text)}</span>` : escapeHtml(text);
}

// The Markdown subset that dialogue articles use, parsed into blocks and rendered to HTML.
// It keeps each paragraph's source text, because the deck reads "**Name**:" from it before rendering.
// No raw HTML passes through: every character of the source is escaped.

import { escapeHtml } from './escape.ts';
import { highlight } from './highlight.ts';

export type Block =
  | { kind: 'paragraph'; text: string }
  | { kind: 'heading'; level: number; text: string }
  | { kind: 'code'; lang: string; text: string }
  | { kind: 'quote'; blocks: Block[] }
  | { kind: 'list'; ordered: boolean; items: Block[][] }
  | { kind: 'table'; head: string[]; align: Align[]; rows: string[][] }
  | { kind: 'rule' }
  | { kind: 'container'; name: string; args: string; blocks: Block[] };

export type Align = 'left' | 'center' | 'right' | '';

const FENCE = /^ {0,3}(`{3,}|~{3,})\s*([^`\s]*)?.*$/;
const HEADING = /^ {0,3}(#{1,6})\s+(.*?)\s*#*\s*$/;
const RULE = /^ {0,3}([-*_])(\s*\1){2,}\s*$/;
const LIST_ITEM = /^( {0,3})([-*+]|\d{1,9}[.)])\s+(.*)$/;
const CONTAINER = /^:::\s*([\w-]+)\s*(.*)$/;
const CONTAINER_END = /^:::\s*$/;

export function parseBlocks(source: string): Block[] {
  return parseLines(source.replace(/\r\n?/g, '\n').split('\n'));
}

function parseLines(lines: string[]): Block[] {
  const blocks: Block[] = [];
  let i = 0;
  while (i < lines.length) {
    const line = lines[i];
    if (line.trim() === '') { i++; continue; }

    const fence = FENCE.exec(line);
    if (fence) {
      const marker = fence[1];
      const body: string[] = [];
      i++;
      while (i < lines.length && !lines[i].trimStart().startsWith(marker)) body.push(lines[i++]);
      i++;
      blocks.push({ kind: 'code', lang: fence[2] ?? '', text: body.join('\n') });
      continue;
    }

    const container = CONTAINER.exec(line);
    if (container) {
      const body: string[] = [];
      let depth = 1;
      i++;
      while (i < lines.length) {
        if (CONTAINER_END.test(lines[i])) { depth--; if (depth === 0) break; }
        else if (CONTAINER.test(lines[i])) depth++;
        body.push(lines[i++]);
      }
      i++;
      blocks.push({ kind: 'container', name: container[1], args: container[2].trim(), blocks: parseLines(body) });
      continue;
    }

    const heading = HEADING.exec(line);
    if (heading) {
      blocks.push({ kind: 'heading', level: heading[1].length, text: heading[2] });
      i++;
      continue;
    }

    if (RULE.test(line)) { blocks.push({ kind: 'rule' }); i++; continue; }

    if (/^ {0,3}>/.test(line)) {
      const body: string[] = [];
      while (i < lines.length && /^ {0,3}>/.test(lines[i])) body.push(lines[i++].replace(/^ {0,3}> ?/, ''));
      blocks.push({ kind: 'quote', blocks: parseLines(body) });
      continue;
    }

    if (isTableStart(lines, i)) {
      const head = splitRow(lines[i]);
      const align = splitRow(lines[i + 1]).map(alignOf);
      const rows: string[][] = [];
      i += 2;
      while (i < lines.length && lines[i].includes('|') && lines[i].trim() !== '') rows.push(splitRow(lines[i++]));
      blocks.push({ kind: 'table', head, align, rows });
      continue;
    }

    const item = LIST_ITEM.exec(line);
    if (item) {
      const ordered = /\d/.test(item[2]);
      const items: Block[][] = [];
      while (i < lines.length) {
        const m = LIST_ITEM.exec(lines[i]);
        if (!m || /\d/.test(m[2]) !== ordered) break;
        const indent = m[1].length + m[2].length + 1;
        const body = [m[3]];
        i++;
        // An item goes on while lines are indented under it, or are lazy continuations of its text.
        while (i < lines.length) {
          const next = lines[i];
          if (next.trim() === '') {
            if (i + 1 < lines.length && leadingSpaces(lines[i + 1]) >= indent) { body.push(''); i++; continue; }
            break;
          }
          if (leadingSpaces(next) >= indent) { body.push(next.slice(indent)); i++; continue; }
          if (LIST_ITEM.test(next) || startsBlock(next)) break;
          body.push(next.trim());
          i++;
        }
        items.push(parseLines(body));
        if (i < lines.length && lines[i].trim() === '' && i + 1 < lines.length && LIST_ITEM.test(lines[i + 1])) i++;
      }
      blocks.push({ kind: 'list', ordered, items });
      continue;
    }

    const body: string[] = [];
    while (i < lines.length && lines[i].trim() !== '' && (body.length === 0 || !startsBlock(lines[i]))) body.push(lines[i++].trim());
    blocks.push({ kind: 'paragraph', text: body.join('\n') });
  }
  return blocks;
}

function startsBlock(line: string): boolean {
  return FENCE.test(line) || HEADING.test(line) || RULE.test(line) || /^ {0,3}>/.test(line)
    || LIST_ITEM.test(line) || CONTAINER.test(line);
}

function leadingSpaces(line: string): number {
  return line.length - line.trimStart().length;
}

function isTableStart(lines: string[], i: number): boolean {
  return i + 1 < lines.length && lines[i].includes('|') && /^\s*\|?\s*:?-+:?\s*(\|\s*:?-+:?\s*)*\|?\s*$/.test(lines[i + 1]);
}

function splitRow(line: string): string[] {
  let row = line.trim();
  if (row.startsWith('|')) row = row.slice(1);
  if (row.endsWith('|') && !row.endsWith('\\|')) row = row.slice(0, -1);
  const cells: string[] = [];
  let cell = '';
  let inCode = false;
  for (let k = 0; k < row.length; k++) {
    const ch = row[k];
    if (ch === '\\' && row[k + 1] === '|') { cell += '|'; k++; continue; }
    if (ch === '`') inCode = !inCode;
    if (ch === '|' && !inCode) { cells.push(cell.trim()); cell = ''; continue; }
    cell += ch;
  }
  cells.push(cell.trim());
  return cells;
}

function alignOf(cell: string): Align {
  const left = cell.startsWith(':');
  const right = cell.endsWith(':');
  return left && right ? 'center' : right ? 'right' : left ? 'left' : '';
}

export type LinkRewrite = (href: string) => string;

// Inline Markdown: code spans, emphasis, links, images. A line break inside a paragraph stays a
// break, because dialogue articles write one sentence per line and a chat bubble reads best that way.
export function renderInline(text: string, rewrite: LinkRewrite = (h) => h): string {
  let out = '';
  let i = 0;
  while (i < text.length) {
    const rest = text.slice(i);
    const code = /^(`+)([\s\S]*?[^`])\1(?!`)/.exec(rest);
    if (code) {
      out += `<code>${escapeHtml(code[2].trim())}</code>`;
      i += code[0].length;
      continue;
    }
    const image = /^!\[([^\]]*)\]\(([^)\s]+)(?:\s+"([^"]*)")?\)/.exec(rest);
    if (image) {
      out += `<img src="${escapeHtml(safeUrl(rewrite(image[2])))}" alt="${escapeHtml(image[1])}"${image[3] ? ` title="${escapeHtml(image[3])}"` : ''}>`;
      i += image[0].length;
      continue;
    }
    const link = /^\[((?:[^\]\\]|\\.)*)\]\(([^)\s]+)(?:\s+"([^"]*)")?\)/.exec(rest);
    if (link) {
      out += `<a href="${escapeHtml(safeUrl(rewrite(link[2])))}">${renderInline(link[1], rewrite)}</a>`;
      i += link[0].length;
      continue;
    }
    const strong = /^(\*\*|__)(?=\S)([\s\S]*?\S)\1/.exec(rest);
    if (strong) {
      out += `<strong>${renderInline(strong[2], rewrite)}</strong>`;
      i += strong[0].length;
      continue;
    }
    const em = /^(\*|_)(?=\S)([\s\S]*?\S)\1(?!\1)/.exec(rest);
    if (em && !(em[1] === '_' && /\w/.test(text[i - 1] ?? ''))) {
      out += `<em>${renderInline(em[2], rewrite)}</em>`;
      i += em[0].length;
      continue;
    }
    const strike = /^~~(?=\S)([\s\S]*?\S)~~/.exec(rest);
    if (strike) {
      out += `<del>${renderInline(strike[1], rewrite)}</del>`;
      i += strike[0].length;
      continue;
    }
    const auto = /^https?:\/\/[^\s<>()]+[^\s<>().,;:!?、。]/.exec(rest);
    if (auto && !/[\w/]/.test(text[i - 1] ?? '')) {
      out += `<a href="${escapeHtml(auto[0])}">${escapeHtml(auto[0])}</a>`;
      i += auto[0].length;
      continue;
    }
    if (text[i] === '\\' && i + 1 < text.length && /[\\`*_{}\[\]()#+\-.!|~:]/.test(text[i + 1])) {
      out += escapeHtml(text[i + 1]);
      i += 2;
      continue;
    }
    if (text[i] === '\n') { out += '<br>'; i++; continue; }
    out += escapeHtml(text[i]);
    i++;
  }
  return out;
}

// A link may not run script: javascript:, vbscript: and data: URLs other than images are dropped.
function safeUrl(url: string): string {
  const scheme = /^\s*([a-z][a-z0-9+.-]*):/i.exec(url)?.[1]?.toLowerCase();
  if (!scheme || ['http', 'https', 'mailto'].includes(scheme)) return url;
  if (scheme === 'data' && /^data:image\/(png|gif|jpeg|webp);/i.test(url)) return url;
  return '#';
}

export function renderBlocks(blocks: Block[], rewrite?: LinkRewrite): string {
  return blocks.map((b) => renderBlock(b, rewrite)).join('\n');
}

export function renderBlock(block: Block, rewrite?: LinkRewrite): string {
  switch (block.kind) {
    case 'paragraph':
      return `<p>${renderInline(block.text, rewrite)}</p>`;
    case 'heading':
      return `<h${block.level}>${renderInline(block.text, rewrite)}</h${block.level}>`;
    case 'code':
      if (block.lang === 'mermaid') return `<pre class="mermaid">${escapeHtml(block.text)}</pre>`;
      // One span per line, so a wrapped line can hang under its own start.
      return `<pre class="code"${block.lang ? ` data-lang="${escapeHtml(block.lang)}"` : ''}><code>${block.text.split('\n').map((line) => `<span class="ln">${highlight(line, block.lang) || ' '}</span>`).join('')}</code></pre>`;
    case 'quote':
      return `<blockquote>${renderBlocks(block.blocks, rewrite)}</blockquote>`;
    case 'list': {
      const tag = block.ordered ? 'ol' : 'ul';
      const items = block.items.map((item) => {
        // A one-paragraph item renders without <p>, so tight lists stay tight.
        const inner = item.length === 1 && item[0].kind === 'paragraph'
          ? renderInline(item[0].text, rewrite)
          : renderBlocks(item, rewrite);
        return `<li>${inner}</li>`;
      });
      return `<${tag}>${items.join('')}</${tag}>`;
    }
    case 'table':
      return renderTable(block, rewrite);
    case 'rule':
      return '<hr>';
    case 'container':
      return `<div class="box box-${escapeHtml(block.name)}">${renderBlocks(block.blocks, rewrite)}</div>`;
  }
}

// With `stacks`, each cell also carries the name of its column, for a page that stacks the cells on a phone.
export function renderTable(table: Extract<Block, { kind: 'table' }>, rewrite?: LinkRewrite, stacks = false): string {
  const cell = (tag: string, text: string, k: number) => {
    const name = stacks && tag === 'td' ? ` data-head="${escapeHtml(plainText(table.head[k] ?? ''))}"` : '';
    return `<${tag}${name}${table.align[k] ? ` style="text-align:${table.align[k]}"` : ''}>${renderInline(text, rewrite)}</${tag}>`;
  };
  const head = `<tr>${table.head.map((t, k) => cell('th', t, k)).join('')}</tr>`;
  const rows = table.rows.map((r) => `<tr>${r.map((t, k) => cell('td', t, k)).join('')}</tr>`).join('');
  return `<div class="table${stacks ? ' stacks' : ''}"><table><thead>${head}</thead><tbody>${rows}</tbody></table></div>`;
}

// The text of inline Markdown without its marks, for previews and titles.
export function plainText(text: string): string {
  return text
    .replace(/!\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/(\*\*|__|`+|~~)/g, '')
    .replace(/\s*\n\s*/g, ' ')
    .trim();
}

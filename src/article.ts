// Reads one article of plain prose, for what a conversation does not suit: a comparison, a reference, a long table.
// It knows Markdown blocks and nothing of the page around them; render.ts draws that.

import { splitFrontMatter } from './deck.ts';
import { type Block, type LinkRewrite, parseBlocks, plainText, renderBlock, renderInline, renderTable } from './markdown.ts';

export type Article = { title: string; meta: Record<string, string>; blocks: Block[] };

export function parseArticle(source: string): Article {
  const { meta, body } = splitFrontMatter(source);
  const blocks = parseBlocks(body).map(flow);
  const at = blocks.findIndex((b) => b.kind === 'heading' && b.level === 1);
  const heading = blocks[at];
  // The page draws the title itself, so the heading that gives it is not drawn again.
  if (!meta.title && heading?.kind === 'heading') blocks.splice(at, 1);
  return { title: meta.title ?? (heading?.kind === 'heading' ? plainText(heading.text) : ''), meta, blocks };
}

export function renderArticleBody(article: Article, rewrite?: LinkRewrite): string {
  return article.blocks.map((block) => {
    if (block.kind === 'heading') return `<h${block.level} id="${headingId(block.text)}">${renderInline(block.text, rewrite)}</h${block.level}>`;
    // Two columns fit a phone as they are.
    if (block.kind === 'table') return renderTable(block, rewrite, block.head.length > 2);
    return renderBlock(block, rewrite);
  }).join('\n');
}

export function headingId(text: string): string {
  return `s-${plainText(text).toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '')}`;
}

// The source keeps one sentence per line, which a bubble shows as it is. In prose the lines flow into one
// paragraph: with a space between them, but with none beside a Japanese character, which takes no space.
const FULL_WIDTH = /[\u3000-\u30ff\u3400-\u9fff\uff00-\uffef]/;

function flow(block: Block): Block {
  switch (block.kind) {
    case 'paragraph': {
      const text = block.text.split('\n').reduce((line, next) =>
        `${line}${FULL_WIDTH.test(line.at(-1) ?? '') || FULL_WIDTH.test(next[0] ?? '') ? '' : ' '}${next}`);
      return { ...block, text };
    }
    case 'list':
      return { ...block, items: block.items.map((item) => item.map(flow)) };
    case 'quote':
    case 'container':
      return { ...block, blocks: block.blocks.map(flow) };
    default:
      return block;
  }
}

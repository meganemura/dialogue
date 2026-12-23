// Turns decks into static HTML pages: one chat thread per deck, and a list of threads for a series.
// It writes strings only; the files and the browser script are the CLI's and the assets' business.

import { type Article, renderArticleBody } from './article.ts';
import { type Actor, type Deck, type Step, castOf } from './deck.ts';
import { escapeHtml } from './escape.ts';
import { type LinkRewrite, plainText, renderBlock, renderBlocks, renderInline } from './markdown.ts';

export type Words = {
  present: string; read: string; summary: string; back: string; next: string; prev: string; threads: string; typing: string; articles: string;
};

const WORDS: Record<string, Words> = {
  en: { present: 'Present', read: 'Read', summary: 'Summary', back: 'Threads', next: 'Next', prev: 'Previous', threads: 'Threads', typing: 'typing', articles: 'Articles' },
  ja: { present: '発表する', read: '読む', summary: 'まとめ', back: 'スレッド', next: '次へ', prev: '前へ', threads: 'スレッド', typing: '入力中', articles: '記事' },
};

export function wordsFor(lang: string): Words {
  return WORDS[lang] ?? WORDS.en;
}

export type PageLink = { href: string; title: string };

export type DeckPage = {
  deck: Deck;
  cast: Map<string, Actor>;
  lang: string;
  theme: string;
  // "manual" keeps code, diagrams, and tables in the thread unless a `::: pin` wraps them.
  pin?: string;
  assets: string;
  // The path of a sticker, from the set of the actor who sends it.
  stickerOf: (name: string, speaker: string) => string | undefined;
  index?: PageLink;
  prev?: PageLink;
  next?: PageLink;
  rewrite?: LinkRewrite;
};

export function renderDeck(page: DeckPage): string {
  const { deck, cast, lang, assets } = page;
  const words = wordsFor(lang);
  const others = [...cast.values()].filter((a) => a.side === 'left');
  const header = others.length ? others : [...cast.values()];
  // Reactions render inside the line they react to; the browser orders steps by number, not by place.
  const reactions = new Map<number, string[]>();
  deck.steps.forEach((step, k) => {
    if (step.kind !== 'reaction') return;
    const actor = cast.get(step.speaker)!;
    const badge = `<span class="step reaction" data-step="${k}" title="${escapeHtml(actor.name)}">${escapeHtml(step.text)}</span>`;
    reactions.set(step.target, [...(reactions.get(step.target) ?? []), badge]);
  });
  const steps = deck.steps.filter((s) => s.kind !== 'reaction');
  const html = deck.steps.map((step, k) => step.kind === 'reaction' ? '' : renderStep(step, page, k, endsTurn(step, steps[steps.indexOf(step) + 1]), reactions.get(k) ?? []));
  const body = holdInView(deck.steps, html, (deck.meta.pin ?? page.pin) !== 'manual');
  const neighbours = [
    page.prev ? `<a class="nav prev" href="${escapeHtml(page.prev.href)}"><small>${escapeHtml(words.prev)}</small>${escapeHtml(page.prev.title)}</a>` : '',
    page.next ? `<a class="nav next" href="${escapeHtml(page.next.href)}"><small>${escapeHtml(words.next)}</small>${escapeHtml(page.next.title)}</a>` : '',
  ].join('');
  return `<!doctype html>
<html lang="${escapeHtml(lang)}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>${escapeHtml(deck.title)}</title>
${deck.meta.description ? `<meta name="description" content="${escapeHtml(deck.meta.description)}">` : ''}
<link rel="stylesheet" href="${assets}/deck.css">
<style>${castStyle(cast)}</style>
<script>document.documentElement.classList.add('js')</script>
<script type="module" src="${assets}/deck.js"></script>
</head>
<body class="deck${themeClass(page.deck.meta.theme ?? page.theme)}"${(page.deck.meta.pin ?? page.pin) === 'manual' ? ' data-pin="manual"' : ''}>
<header class="bar">
${page.index ? `<a class="back" href="${escapeHtml(page.index.href)}" aria-label="${escapeHtml(words.back)}">‹ <span>${escapeHtml(words.back)}</span></a>` : '<span class="back"></span>'}
<div class="who">${header.map((a) => avatar(a)).join('')}<h1>${escapeHtml(deck.title)}</h1></div>
<button class="mode" type="button" data-present="${escapeHtml(words.present)}" data-read="${escapeHtml(words.read)}">${escapeHtml(words.present)}</button>
</header>
<div class="progress"><span></span></div>
<main class="thread" data-typing="${escapeHtml(words.typing)}">
${body}
${neighbours ? `<nav class="neighbours">${neighbours}</nav>` : ''}
</main>
</body>
</html>
`;
}

// A pinned group and the talk about it share one element, so the style alone can keep the group in view
// exactly as long as that talk goes on: a sticky element never leaves its parent. The talk ends at the
// next group, a scene, a big slide, a summary, or a `::: unpin`.
function holdInView(steps: Step[], html: string[], auto: boolean): string {
  const out: string[] = [];
  let group: string[] = [];
  let talk: string[] = [];
  let key = 0;
  const close = () => {
    if (talk.length) out.push('<div class="held">', '<div class="kept">', ...group, '</div>', ...talk, '</div>');
    else out.push(...group);
    group = [];
    talk = [];
    key = 0;
  };
  // Wide lines in a row make one group, under a key that no `::: pin` has.
  const WIDE = -1;
  steps.forEach((step, k) => {
    if (step.kind === 'reaction') return;
    const own = step.pin ?? (auto && step.kind === 'bubble' && bubbleShape(step.block) ? WIDE : 0);
    const ends = step.unpin || step.kind === 'scene' || (!own && (step.kind === 'big' || step.kind === 'summary'));
    if (ends || (own && (own !== key || talk.length))) close();
    if (own) {
      group.push(html[k]);
      key = own;
    } else if (key) talk.push(html[k]);
    else out.push(html[k]);
  });
  close();
  return out.join('\n');
}

// The last line of a turn carries the bubble's tail.
function endsTurn(step: Step, next: Step | undefined): boolean {
  if (!('speaker' in step)) return false;
  return !(next && 'speaker' in next && next.speaker === step.speaker);
}

function renderStep(step: Step, page: DeckPage, n: number, last: boolean, reactions: string[]): string {
  const at = `class="step %" data-step="${n}"${step.pin ? ` data-pin="${step.pin}"` : ''}${step.unpin ? ' data-unpin' : ''}`;
  const rewrite = page.rewrite;
  switch (step.kind) {
    case 'reaction':
      return '';
    case 'scene':
      return `<h2 ${at.replace('%', 'scene')} id="${sceneId(step.title, n)}">${renderInline(step.title, rewrite)}</h2>`;
    case 'narration':
      return `<div ${at.replace('%', 'narration')}>${renderBlocks(step.blocks, rewrite)}</div>`;
    case 'summary': {
      const title = step.title ? renderInline(step.title, rewrite) : escapeHtml(wordsFor(page.lang).summary);
      return `<aside ${at.replace('%', 'summary')}><header><span class="spark" aria-hidden="true">✨</span><span class="label">${title}</span></header><div class="glow">${renderBlocks(step.blocks, rewrite)}</div></aside>`;
    }
    case 'big':
      return `<section ${at.replace('%', `big${step.tone ? ` tone-${escapeHtml(step.tone)}` : ''}`)}><div>${renderBlocks(step.blocks, rewrite)}</div></section>`;
    case 'bubble':
    case 'sticker':
    case 'emoji': {
      const actor = page.cast.get(step.speaker)!;
      const kind = step.kind === 'bubble' ? `bubble ${bubbleShape(step.block)}` : step.kind;
      const content = step.kind === 'bubble'
        ? renderBlock(step.block, rewrite)
        : step.kind === 'sticker'
          ? `<img src="${escapeHtml(page.stickerOf(step.sticker, step.speaker)!)}" alt=":${escapeHtml(step.sticker)}:">`
          : `<span>${escapeHtml(step.text)}</span>`;
      const name = step.first ? `<span class="name">${escapeHtml(actor.name)}</span>` : '';
      const face = step.first ? avatar(actor) : '<span class="avatar spacer"></span>';
      return `<div ${at.replace('%', `line ${actor.side}${step.first ? ' first' : ''}${last ? ' last' : ''}`)} data-actor="${actorKey(actor)}">${face}<div class="say">${name}<div class="${kind}">${content}${reactions.length ? `<span class="reactions">${reactions.join('')}</span>` : ''}</div></div></div>`;
    }
  }
}

// Code, diagrams and tables need the width of the thread, not the width of a sentence.
function bubbleShape(block: { kind: string; lang?: string }): string {
  if (block.kind === 'code') return block.lang === 'mermaid' ? 'wide diagram' : 'wide code';
  if (block.kind === 'table') return 'wide';
  return '';
}

// A theme is a class on the body; deck.css holds what each looks like. Unknown names fall back to the default.
function themeClass(theme: string | undefined): string {
  return theme && /^[a-z][a-z0-9-]*$/.test(theme) && theme !== 'blue' ? ` theme-${theme}` : '';
}

function sceneId(title: string, n: number): string {
  const slug = plainText(title).toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '');
  return slug ? `s-${slug}` : `s-${n}`;
}

function avatar(actor: Actor): string {
  const inner = actor.image ? `<img src="${escapeHtml(actor.image)}" alt="">` : escapeHtml(actor.avatar);
  return `<span class="avatar" data-actor="${actorKey(actor)}" title="${escapeHtml(actor.name)}">${inner}</span>`;
}

function actorKey(actor: Actor): string {
  return [...actor.name].map((c) => c.codePointAt(0)!.toString(36)).join('-');
}

// Each actor's colour reaches the page as CSS keyed by the actor, so the HTML needs no inline style.
function castStyle(cast: Map<string, Actor>): string {
  return [...cast.values()]
    .filter((a) => a.color && /^#[0-9a-f]{3,8}$|^[a-z]+$/i.test(a.color))
    .map((a) => `[data-actor="${actorKey(a)}"]{--actor:${a.color}}`)
    .join('');
}

export type ArticlePage = {
  article: Article;
  lang: string;
  theme: string;
  assets: string;
  index: PageLink;
  rewrite?: LinkRewrite;
};

// An article is one column of prose. It needs no script: nothing in it is revealed or presented.
export function renderArticle(page: ArticlePage): string {
  const { article, assets, index } = page;
  const words = wordsFor(page.lang);
  return `<!doctype html>
<html lang="${escapeHtml(page.lang)}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>${escapeHtml(article.title)}</title>
${article.meta.description ? `<meta name="description" content="${escapeHtml(article.meta.description)}">` : ''}
<link rel="stylesheet" href="${assets}/deck.css">
</head>
<body class="article${themeClass(article.meta.theme ?? page.theme)}">
<header class="bar"><a class="back" href="${escapeHtml(index.href)}" aria-label="${escapeHtml(words.back)}">‹ <span>${escapeHtml(words.back)}</span></a><div class="who"><p>${escapeHtml(index.title)}</p></div><span class="mode"></span></header>
<main>
<h1>${escapeHtml(article.title)}</h1>
${renderArticleBody(article, page.rewrite)}
</main>
</body>
</html>
`;
}

export type SeriesEntry = { href: string; deck: Deck; cast: Map<string, Actor> };

export type SeriesPage = {
  title: string;
  lang: string;
  theme: string;
  assets: string;
  intro: string;
  entries: SeriesEntry[];
  articles?: { href: string; article: Article }[];
};

// The list of threads, the way a messages app lists conversations: faces, a title, and the opening line.
export function renderSeries(page: SeriesPage): string {
  const words = wordsFor(page.lang);
  const rows = page.entries.map((entry, k) => {
    const [kicker, title] = splitTitle(entry.deck.title);
    const opener = entry.deck.steps.find((s) => s.kind === 'bubble' && s.block.kind === 'paragraph');
    const preview = opener && opener.kind === 'bubble' && opener.block.kind === 'paragraph'
      ? `${opener.speaker}: ${plainText(opener.block.text)}`
      : '';
    const faces = [...entry.cast.values()].slice(0, 2).map((a) => avatar(a)).join('');
    return `<li><a href="${escapeHtml(entry.href)}">
<span class="faces">${faces}</span>
<span class="text">${kicker ? `<small>${escapeHtml(kicker)}</small>` : ''}<strong>${escapeHtml(title)}</strong><span class="preview">${escapeHtml(preview)}</span></span>
<span class="count">${k + 1}</span>
</a></li>`;
  }).join('\n');
  // The articles stand below the threads under a name of their own: a row among the threads would look like a talk.
  const articles = (page.articles ?? []).map(({ href, article }) => `<li><a href="${escapeHtml(href)}">
<span class="faces"><span class="avatar" aria-hidden="true">📄</span></span>
<span class="text"><strong>${escapeHtml(article.title)}</strong><span class="preview">${escapeHtml(article.meta.description ?? '')}</span></span>
</a></li>`).join('\n');
  const cast = new Map<string, Actor>();
  for (const e of page.entries) for (const [k, v] of e.cast) cast.set(k, v);
  return `<!doctype html>
<html lang="${escapeHtml(page.lang)}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>${escapeHtml(page.title)}</title>
<link rel="stylesheet" href="${page.assets}/deck.css">
<style>${castStyle(cast)}</style>
</head>
<body class="series${themeClass(page.theme)}">
<header class="bar"><span class="back"></span><div class="who"><h1>${escapeHtml(words.threads)}</h1></div><span class="mode"></span></header>
<main>
<h2 class="series-title">${escapeHtml(page.title)}</h2>
${page.intro ? `<div class="series-intro">${page.intro}</div>` : ''}
<ul class="threads">
${rows}
</ul>
${articles ? `<h3 class="series-articles">${escapeHtml(words.articles)}</h3>\n<ul class="threads articles">\n${articles}\n</ul>` : ''}
</main>
</body>
</html>
`;
}

// "Series name, part 1: what it is about" shows the part after the colon as the title.
export function splitTitle(title: string): [string, string] {
  const m = /^(.+?)[:：]\s*(.+)$/.exec(title);
  return m ? [m[1].trim(), m[2].trim()] : ['', title];
}

export { castOf };

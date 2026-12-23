// Builds a folder of dialogue articles (or one article) into the files of a static site, in memory.
// The CLI writes them to disk or serves them; this module reads the source files and nothing else.

import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { basename, dirname, extname, join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArticle } from './article.ts';
import { type Actor, castOf, parseDeck } from './deck.ts';
import { parseBlocks, renderBlocks } from './markdown.ts';
import { renderArticle, renderDeck, renderSeries, type SeriesEntry, splitTitle } from './render.ts';

export type Config = {
  title?: string;
  lang?: string;
  theme?: string;
  pin?: string;
  cast?: Record<string, Partial<Actor>>;
  episodes?: string[];
  // Files of plain prose, listed below the threads.
  articles?: string[];
};

export type Site = Map<string, string | Buffer>;

const ASSETS = join(dirname(fileURLToPath(import.meta.url)), 'assets');
const IMAGE = /\.(png|jpe?g|gif|svg|webp|avif)$/i;
const CONFIG = 'dialogue.json';

export function readConfig(dir: string): Config {
  const file = join(dir, CONFIG);
  if (!existsSync(file)) return {};
  return JSON.parse(readFileSync(file, 'utf8')) as Config;
}

export function build(input: string, options: { exclude?: string } = {}): Site {
  const site: Site = new Map();
  const single = statSync(input).isFile();
  const dir = single ? dirname(input) : input;
  const config = readConfig(dir);

  for (const name of readdirSync(ASSETS)) {
    if (name === 'stickers') continue;
    site.set(`assets/${name}`, readFileSync(join(ASSETS, name)));
  }
  const shared = readStickers(site, dir, '');
  const own = new Map<string, Map<string, string>>();
  for (const [actor, { stickers: set }] of Object.entries(config.cast ?? {})) {
    if (!set) continue;
    const found = readStickers(site, dir, set);
    // Without this, a misspelled set would draw the shared stickers and nobody would notice.
    if (!found.size) throw new Error(`${CONFIG}: ${actor} uses the sticker set "${set}", but there is no stickers/${set}/`);
    own.set(actor, found);
  }
  const stickerOf = (name: string, speaker: string) => own.get(speaker)?.get(name) ?? shared.get(name);

  const files = single ? [basename(input)] : episodeFiles(dir, config);
  const decks = files.map((file) => {
    const deck = parseDeck(readFileSync(join(dir, file), 'utf8'), (name, speaker) => stickerOf(name, speaker) !== undefined);
    return { file, deck, cast: castOf(deck.speakers, config.cast) };
  }).filter((e) => single || e.deck.speakers.length > 0);

  const lang = config.lang ?? guessLang(decks.map((d) => d.deck.title).join(''));
  const hasIndex = !single;
  const readmePath = join(dir, 'README.md');
  const readme = hasIndex && existsSync(readmePath) ? parseDeck(readFileSync(readmePath, 'utf8')) : null;
  const seriesTitle = config.title ?? readme?.title ?? basename(dir);
  const articles = hasIndex ? (config.articles ?? []) : [];
  const pages = [...files, ...articles];

  decks.forEach((entry, k) => {
    const link = (e: typeof entry | undefined) => e && { href: htmlName(e.file), title: splitTitle(e.deck.title)[1] };
    site.set(htmlName(entry.file), renderDeck({
      deck: entry.deck,
      cast: entry.cast,
      lang,
      theme: config.theme ?? 'blue',
      pin: config.pin,
      assets: 'assets',
      stickerOf,
      index: hasIndex ? { href: 'index.html', title: seriesTitle } : undefined,
      prev: hasIndex ? link(decks[k - 1]) : undefined,
      next: hasIndex ? link(decks[k + 1]) : undefined,
      rewrite: (href) => rewriteLink(href, pages),
    }));
  });

  const prose = articles.map((file) => ({ href: htmlName(file), article: parseArticle(readFileSync(join(dir, file), 'utf8')) }));
  for (const { href, article } of prose) {
    site.set(href, renderArticle({
      article,
      lang,
      theme: config.theme ?? 'blue',
      assets: 'assets',
      index: { href: 'index.html', title: seriesTitle },
      rewrite: (link) => rewriteLink(link, pages),
    }));
  }

  if (hasIndex) {
    // The README's opening narration introduces the series; its table of contents is the list itself.
    const intro = readme ? introOf(readmePath, pages) : '';
    const entries: SeriesEntry[] = decks.map((d) => ({ href: htmlName(d.file), deck: d.deck, cast: d.cast }));
    site.set('index.html', renderSeries({ title: seriesTitle, lang, theme: config.theme ?? 'blue', assets: 'assets', intro, entries, articles: prose }));
    for (const file of imageFiles(dir, options.exclude)) site.set(file.split(sep).join('/'), readFileSync(join(dir, file)));
  }
  return site;
}

// The stickers of one set ('' is the set everyone shares) by name, copied into the site.
// The series folder is read last, so its image wins over a built-in one of the same name.
function readStickers(site: Site, dir: string, set: string): Map<string, string> {
  const stickers = new Map<string, string>();
  const sub = set ? `stickers/${set}` : 'stickers';
  for (const [folder, prefix] of [[join(ASSETS, sub), `assets/${sub}`], [join(dir, sub), sub]] as const) {
    if (!existsSync(folder)) continue;
    for (const name of readdirSync(folder).sort()) {
      if (!IMAGE.test(name)) continue;
      site.set(`${prefix}/${name}`, readFileSync(join(folder, name)));
      stickers.set(basename(name, extname(name)), `${prefix}/${name}`);
    }
  }
  return stickers;
}

function episodeFiles(dir: string, config: Config): string[] {
  if (config.episodes) return config.episodes;
  return readdirSync(dir).filter((f) => f.endsWith('.md') && f !== 'README.md' && !config.articles?.includes(f)).sort();
}

function introOf(readmePath: string, files: string[]): string {
  const blocks = parseBlocks(readFileSync(readmePath, 'utf8').replace(/^---[\s\S]*?\n---\n/, ''));
  const intro = [];
  for (const block of blocks) {
    if (block.kind === 'heading' && block.level === 1) continue;
    if (block.kind !== 'paragraph') break;
    intro.push(block);
  }
  return renderBlocks(intro, (href) => rewriteLink(href, files));
}

function imageFiles(dir: string, exclude?: string): string[] {
  const out: string[] = [];
  const walk = (sub: string) => {
    for (const name of readdirSync(join(dir, sub))) {
      if (name.startsWith('.') || name === 'node_modules' || name === 'stickers') continue;
      const rel = join(sub, name);
      const full = join(dir, rel);
      if (exclude && relative(exclude, full) === '') continue;
      if (statSync(full).isDirectory()) walk(rel);
      else if (IMAGE.test(name)) out.push(rel);
    }
  };
  walk('');
  return out;
}

export function htmlName(file: string): string {
  return file === 'README.md' ? 'index.html' : file.replace(/\.md$/, '.html');
}

// A link to another article of the series goes to its page; a link to anything else stays as written.
function rewriteLink(href: string, files: string[]): string {
  const m = /^([^#?:]+\.md)(#.*)?$/.exec(href);
  if (!m) return href;
  if (m[1] === 'README.md' || files.includes(m[1])) return htmlName(m[1]) + (m[2] ?? '');
  return href;
}

function guessLang(text: string): string {
  return /[぀-ヿ一-鿿]/.test(text) ? 'ja' : 'en';
}

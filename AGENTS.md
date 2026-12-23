# AGENTS.md

Context for agents that work in this repository.

## What this is

dialogue turns a conversation written in Markdown into chat-style pages: a thread of bubbles to read on the web, and the same page as a vertical slide deck to present on stage.
A folder of articles is a series: each article is one thread, and the folder's index lists the threads the way a messages app lists conversations.
The input is the Markdown people already write for dialogue articles (`**Name**: words`), so an article needs no change to become a deck.

## Layout

- `src/markdown.ts` parses the Markdown subset into blocks and renders them. It escapes every character of the source: no raw HTML passes through.
- `src/highlight.ts` colors a line of code by a short list of patterns per language. `src/escape.ts` escapes text for HTML.
- `src/deck.ts` reads one article into steps: scenes, narration, bubbles, stickers, reactions, summaries, big emoji, and big slides. It knows blocks, not HTML or files.
- `src/article.ts` reads and renders an article of plain prose, the page for what a conversation does not suit.
- `src/render.ts` writes the HTML of a thread, of an article's page, and of the list of both.
- `src/build.ts` reads a folder (or one file) and returns the site's files in memory. `src/cli.ts` writes them or serves them.
- `src/assets/` is copied into every site: `deck.css`, `deck.js` (the browser script: reveal while reading, step by step while presenting, and the pinned panel on a wide screen), and the built-in stickers. `stickers/<set>/` is one actor's own set (`foreman`), copied only when the cast names it.
- `examples/demo/` is an invented two-part series that shows every kind of step.

## Visibility

This repository is public.
Write all committed text in English: code, comments, docs, commit messages.
`README.ja.md` is the one Japanese file. It follows `README.md` in the same commit, in natural Japanese, one sentence per line, with no em dash.
Do not reference private tools, private repositories, or internal working documents in committed content. Examples use invented people and talks.

## Rules

- No runtime or development dependency. Node 22.18 or later runs the sources by type stripping; use erasable TypeScript only, and import relative files with their `.ts` extension.
- The one thing a page loads from outside is Mermaid, from a pinned jsDelivr URL, and only when the page has a diagram. A page must read fully without it.
- A page must read fully without its script. The script only hides, shows, and scrolls what the HTML already holds.
- The built-in stickers are original drawings. Never add a sticker copied from another app or character.
- Tests use `node:test` and check exact output. Comments say why: the constraint, or the alternative that was refused. Each module starts with its responsibility and its boundary.
- A release, a publish, a license choice, or a change of the repository's visibility is the owner's to run.

## Commands

- `npm test` runs the tests.
- `node bin/dialogue.js build <folder|file.md> --out <folder>` writes a site.
- `node bin/dialogue.js serve <folder|file.md> --port 4321` serves it, rebuilt on every request.
- `npm run demo` serves the example series.

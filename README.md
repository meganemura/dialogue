# dialogue

dialogue turns a conversation written in Markdown into chat-style pages.
Read a page on the web as a thread of bubbles, or present the same page on stage as a vertical slide deck.

- One article is one thread. A folder of articles is a series, listed like the conversations of a messages app.
- The input is the Markdown that dialogue articles already use: `**Name**: words`.
- Stickers, reactions, an ✨ summary card, big emoji, and a big slide that puts one line in the middle of the screen.
- Presenting reveals one step per key press. A new speaker types first, as in a chat.
- Static HTML. A page reads in full without its script.

## Write

```markdown
---
title: "My series, part 1: what it is"
---

Narration before the first line sits in the middle, small.

## 1. A scene

**Mio**: What does a line look like?

**Ren**: A bold name, a colon, then the words.
One sentence per line reads well in a bubble.

The next paragraph is still my turn, so it is my next bubble.

**Mio**: :question:

**Mio**: 😮

::: big
One idea,
in the middle of the screen.
:::
```

| You write | You get |
| --- | --- |
| `**Name**: text` | A line of dialogue. Blocks after it (paragraphs, lists, code, tables, quotes) are more bubbles of the same turn. |
| Text before any line, or after a scene | Narration, centered and small. |
| `## Heading` | A scene break. It ends the turn. |
| `::: note` ... `:::` | Narration between turns. |
| `::: summary` ... `:::` | A summary card in the look of a generated one, with a sparkle and a gradient frame. `::: summary Key points` sets its title. While presenting, its lines stream in. |
| `::: big` ... `:::` | A big slide, one screen tall. `::: big accent`, `::: big quiet`, and `::: big dark` change its tone. |
| `**Name**: :ok:` | A sticker, when `ok` is a built-in sticker or an image in the folder's `stickers/`. |
| `**Name**: +👍` | A reaction pinned to the corner of the bubble before it, as a tapback. While presenting it pops in as its own step. |
| `**Name**: 😮` | One to three emoji alone are drawn big, with no bubble. |
| ```` ```ruby ```` | A code block. Ruby, RBS, shell (`sh`), JSON, JavaScript, TypeScript, and Lean are colored when the page is built. |
| ```` ```mermaid ```` | A diagram, drawn by Mermaid in the browser. |
| `::: pin` ... `:::` | Keeps what it wraps in view while the talk about it goes on: code, a table, a summary, an image, lines of dialogue, anything. |
| `::: unpin` `:::` | Clears what is pinned. |

Built-in stickers: `ok`, `nod`, `question`, `wow`, `thanks`, `think`.
They are six poses of one character, a ruby with arms and legs in the style of old American cartoons, drawn for dialogue.
Put `stickers/<name>.png` (or `.svg`, `.gif`, `.webp`) in the folder to add your own, or to replace a built-in one.

Two people with the same stickers read as one person, so an actor can have a set of their own: a folder `stickers/<set>/`, named by `stickers` in the [cast](#cast).
A set called `foreman` is built in: the same six poses of a hand-drawn foreman with a moustache and a ruby on the helmet.
A sticker the set does not have comes from the shared ones.

## Pin

A pinned group stays in view while the talk about it goes on, so nobody scrolls back to read it.
For a reader, it stops at the top of the thread and the lines pass below it, on a screen 700 px wide or wider. A group taller than 45% of the screen scrolls away as usual.
For a presenter, on a screen 1000 px wide or wider, it moves to the left while the talk goes on at the right, and the original in the thread shrinks to a glimpse.
Code, diagrams, and tables pin by themselves: lines of them in a row make one group.
Wrap anything else in `::: pin` to pin it, or wrap several blocks to pin them together.
The next group replaces it, and a scene or `::: unpin` lets it go. For a reader, a big slide or a summary does too.
On a narrow screen, and without the script, everything stays in the thread.
`"pin": "manual"` in `dialogue.json`, or `pin: manual` in an article's front matter, keeps code, diagrams, and tables from pinning by themselves.

## Cast

The first speaker sits on the right, as "me" does in a chat app; everyone else sits on the left.
Each turn opens with its speaker's name, on the right too: the reader is not one of the speakers.
To choose, put `dialogue.json` in the folder:

```json
{
  "title": "My series",
  "lang": "en",
  "cast": {
    "Mio": { "side": "right" },
    "Ren": { "side": "left", "color": "#5856d6", "avatar": "R", "stickers": "foreman" }
  }
}
```

`"theme": "green"` draws the green theme: a soft blue room, white bubbles for others and green bubbles for the right side, and faces at the top of each turn. The default is `"blue"`. An article can choose its own with `theme:` in its front matter, and `?theme=green` on a page tries a theme without a rebuild.

`avatar` is a letter or an emoji, and `image` is a path to a picture.
`stickers` is the name of the actor's own sticker set.
`episodes` lists the articles in order; without it, every `.md` file but `README.md` is an episode, in name order, and a file with no dialogue is left out.
The opening paragraphs of `README.md` introduce the series on its list of threads.

## Articles

A comparison or a reference reads better as prose than as a talk.
Name such a file under `articles` in `dialogue.json`, and it becomes one column of prose with the same Markdown:

```json
{ "articles": ["when-prose-is-better.md"] }
```

It is listed below the threads, with the `description` of its front matter, and threads and articles can link to each other by file name.
The lines of a paragraph flow together, so the source can keep one sentence per line.
On a phone, each row of a table with three columns or more becomes a card.
An article has no Present button and no script, so a `mermaid` block in it stays text.

## Build and present

dialogue needs Node 22.18 or later.

```sh
node bin/dialogue.js serve examples/demo         # http://localhost:4321/, rebuilt on every request
node bin/dialogue.js build examples/demo --out _site
```

On a page, press `p` (or open it with `?present`) to present.

| Key | While presenting |
| --- | --- |
| → ↓ Space PageDown Enter, or a click | Next step |
| ← ↑ PageUp Backspace | Previous step |
| Home, End | First, last step |
| f | Full screen |
| p, Esc | Back to reading |

The step number is kept in the URL, so a reload opens on the same step.
A presentation clicker that sends PageDown and PageUp works.
A phone only reads: it shows no button to present, and `?present` opens the page for reading.

## License

[MIT](LICENSE)

[日本語の README](README.ja.md)

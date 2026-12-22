// Reads one dialogue article into a deck: who speaks, what each says, and where the scenes break.
// It knows Markdown blocks and nothing of HTML or files.

import { type Block, parseBlocks, plainText } from './markdown.ts';

export type Side = 'left' | 'right';

// `stickers` names the actor's own sticker set, a folder of that name under a `stickers/` folder.
export type Actor = { name: string; side: Side; avatar: string; color?: string; image?: string; stickers?: string };

// One step of the deck: a presenter reveals the steps one at a time.
// Every step may sit in a pin group (`pin`, one number per `::: pin`): on a wide screen the group stays
// beside the talk until the next group or scene. `unpin` marks the step a `::: unpin` came before.
export type Step = StepBody & { pin?: number; unpin?: true };

type StepBody =
  | { kind: 'scene'; title: string }
  | { kind: 'narration'; blocks: Block[] }
  | { kind: 'bubble'; speaker: string; block: Block; first: boolean }
  | { kind: 'sticker'; speaker: string; sticker: string; first: boolean }
  | { kind: 'emoji'; speaker: string; text: string; first: boolean }
  // A reaction is drawn on an earlier line (its target, an index into steps), as a chat app pins it to a bubble.
  | { kind: 'reaction'; speaker: string; text: string; target: number }
  | { kind: 'big'; blocks: Block[]; tone: string }
  | { kind: 'summary'; blocks: Block[]; title: string };

export type Deck = {
  title: string;
  meta: Record<string, string>;
  speakers: string[];
  steps: Step[];
};

// "**Name**:" or "**Name**:" opens a line of dialogue. Zenn-style articles write it this way.
const SPEAKER = /^\*\*([^*\n]{1,40})\*\*\s*[:：]\s*/;
const STICKER = /^:([a-z0-9][a-z0-9_-]*):$/;
const REACTION = /^\+\s*(\S.*)$/;
const EMOJI_ONLY = /^(?:\p{Extended_Pictographic}(?:️|‍\p{Extended_Pictographic}|\p{Emoji_Modifier})*\s*){1,3}$/u;

export function parseDeck(source: string, isSticker: (name: string, speaker: string) => boolean = () => false): Deck {
  const { meta, body } = splitFrontMatter(source);
  const blocks = parseBlocks(body);
  const steps: Step[] = [];
  const speakers: string[] = [];
  let title = meta.title ?? '';
  let speaker: string | null = null;
  let pins = 0;
  let pinNow = 0;
  let unpin = false;

  const push = (step: Step) => {
    if (pinNow && step.kind !== 'reaction') step.pin = pinNow;
    if (unpin) { step.unpin = true; unpin = false; }
    steps.push(step);
  };

  const say = (who: string, block: Block) => {
    const previous = steps.findLast((s) => s.kind !== 'reaction');
    const first = !(previous && 'speaker' in previous && previous.speaker === who);
    if (!speakers.includes(who)) speakers.push(who);
    const text = block.kind === 'paragraph' ? block.text.trim() : null;
    const reaction = text ? REACTION.exec(text)?.[1] : undefined;
    const target = steps.findLastIndex((s) => s.kind === 'bubble' || s.kind === 'sticker' || s.kind === 'emoji');
    if (reaction && EMOJI_ONLY.test(reaction) && target >= 0) {
      push({ kind: 'reaction', speaker: who, text: reaction.trim(), target });
      return;
    }
    const sticker = text ? STICKER.exec(text)?.[1] : undefined;
    if (sticker && isSticker(sticker, who)) push({ kind: 'sticker', speaker: who, sticker, first });
    else if (text && EMOJI_ONLY.test(text)) push({ kind: 'emoji', speaker: who, text, first });
    else push({ kind: 'bubble', speaker: who, block, first });
  };

  const narrate = (block: Block) => {
    const last = steps.at(-1);
    // Narration joins the narration before it only inside the same pin group.
    if (last?.kind === 'narration' && (last.pin ?? 0) === pinNow && !unpin) last.blocks.push(block);
    else push({ kind: 'narration', blocks: [block] });
  };

  const read = (blocks: Block[]) => { for (const block of blocks) readBlock(block); };

  const readBlock = (block: Block) => {
    if (block.kind === 'heading' && block.level === 1 && !title) {
      title = plainText(block.text);
      speaker = null;
      return;
    }
    // Whatever a pin wraps is read as if it stood there alone, and marked as one group.
    if (block.kind === 'container' && block.name === 'pin') {
      const outer = pinNow;
      pinNow = ++pins;
      read(block.blocks);
      pinNow = outer;
      return;
    }
    if (block.kind === 'container' && block.name === 'unpin') {
      unpin = true;
      return;
    }
    if (block.kind === 'heading' && block.level <= 2) {
      push({ kind: 'scene', title: block.text });
      speaker = null;
      return;
    }
    if (block.kind === 'container' && block.name === 'big') {
      push({ kind: 'big', blocks: block.blocks, tone: block.args });
      speaker = null;
      return;
    }
    if (block.kind === 'container' && block.name === 'summary') {
      push({ kind: 'summary', blocks: block.blocks, title: block.args });
      speaker = null;
      return;
    }
    if (block.kind === 'container' && block.name === 'note') {
      push({ kind: 'narration', blocks: block.blocks });
      speaker = null;
      return;
    }
    if (block.kind === 'rule' || block.kind === 'heading') {
      speaker = null;
      if (block.kind === 'heading') narrate(block);
      return;
    }
    if (block.kind === 'paragraph') {
      const m = SPEAKER.exec(block.text);
      if (m) {
        speaker = m[1].trim();
        const rest = block.text.slice(m[0].length);
        if (rest.trim()) say(speaker, { kind: 'paragraph', text: rest });
        return;
      }
    }
    // A block after a line of dialogue is more of the same speaker's turn; before any, it is narration.
    if (speaker) say(speaker, block);
    else narrate(block);
  };

  read(blocks);

  return { title, meta, speakers, steps };
}

// Front matter as flat "key: value" lines. Lists and nesting are not read: a deck needs only strings.
export function splitFrontMatter(source: string): { meta: Record<string, string>; body: string } {
  const text = source.replace(/^﻿/, '');
  const m = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?/.exec(text);
  if (!m) return { meta: {}, body: text };
  const meta: Record<string, string> = {};
  for (const line of m[1].split(/\r?\n/)) {
    const kv = /^([A-Za-z_][\w-]*):\s*(.*)$/.exec(line);
    if (!kv) continue;
    let value = kv[2].trim();
    if (/^".*"$/.test(value)) {
      try { value = JSON.parse(value); } catch { value = value.slice(1, -1); }
    } else if (/^'.*'$/.test(value)) value = value.slice(1, -1).replace(/''/g, "'");
    meta[kv[1]] = value;
  }
  return { meta, body: text.slice(m[0].length) };
}

// The cast of a deck: the configured actors first, then each other speaker in order of appearance.
// The first speaker without a configured side sits on the right, as "me" does in a chat app;
// the rest sit on the left.
export function castOf(speakers: string[], configured: Record<string, Partial<Actor>> = {}): Map<string, Actor> {
  const cast = new Map<string, Actor>();
  let rightTaken = Object.values(configured).some((a) => a.side === 'right');
  for (const name of speakers) {
    const c = configured[name] ?? {};
    let side = c.side;
    if (!side) {
      side = rightTaken ? 'left' : 'right';
      rightTaken = true;
    }
    cast.set(name, { name, side, avatar: c.avatar ?? [...name][0], color: c.color, image: c.image, stickers: c.stickers });
  }
  return cast;
}

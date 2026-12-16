---
title: "dialogue demo, part 2: on stage"
---

## Presenting

**Mio**: How do I present it?

**Ren**: Press `p`, or open the page with `?present`.
Each key press shows one more bubble.
A new speaker types first, like in a chat.

**Mio**: :wow:

**Ren**: :thanks:

## Keeping something in view

**Ren**: On a wide screen, code stays on the left while we talk.

```ts
export function greet(name: string): string {
  return `Hello, ${name}!`;
}
```

**Mio**: So I can read it while you explain?

**Ren**: Yes. The next code replaces it, and a new scene clears it.

**Mio**: Can I keep other things there too?

**Ren**: Wrap anything in `::: pin`: a table, a summary, even a line of the talk.

::: pin
::: summary The plan
- Read the code on the left.
- Talk on the right.
- `::: unpin` clears the panel.
:::
:::

**Mio**: :ok:

**Ren**: It stays until the next pin.

::: unpin
:::

**Mio**: And now the panel is gone.

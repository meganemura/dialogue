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

**Ren**: Code stays in view while we talk about it.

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
- Readers see it at the top of the talk.
- An audience sees it on the left.
- `::: unpin` lets it go.
:::
:::

**Mio**: :ok:

**Ren**: It stays until the next pin.

::: unpin
:::

**Mio**: And now it is gone.

// The thread in the browser: steps ease in while reading, and a presenter reveals them one at a time.
// The page is complete without this script; it only hides, shows, and scrolls what is already there.

const body = document.body;
const thread = document.querySelector('.thread');
const steps = [...document.querySelectorAll('.step')].sort((a, b) => a.dataset.step - b.dataset.step);
const button = document.querySelector('.bar .mode');
const bar = document.querySelector('.progress span');
// ?theme=green tries another theme without a rebuild.
const asked = new URLSearchParams(location.search).get('theme');
if (asked && /^[a-z][a-z0-9-]*$/.test(asked)) {
  body.className = body.className.replace(/\s*theme-[\w-]+/g, '');
  if (asked !== 'blue') body.classList.add(`theme-${asked}`);
}
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;

// A group stays in view for a reader only when it leaves most of the screen to the talk below it.
// This comes before Mermaid loads, which can take long; the observer measures a diagram again once drawn.
const sizes = 'ResizeObserver' in window ? new ResizeObserver(fitKept) : null;
const kept = document.querySelectorAll('.kept');

function fitKept() {
  body.style.setProperty('--bar-height', `${document.querySelector('.bar').offsetHeight}px`);
  for (const group of kept) group.classList.toggle('stays', group.offsetHeight < innerHeight * 0.45);
}

if (sizes) {
  kept.forEach((group) => sizes.observe(group));
  addEventListener('resize', fitKept);
}

// Diagrams are drawn before anything is hidden, because Mermaid cannot measure a hidden element.
const diagrams = document.querySelectorAll('pre.mermaid');
if (diagrams.length) {
  try {
    const { default: mermaid } = await import('https://cdn.jsdelivr.net/npm/mermaid@12.4.1/dist/mermaid.esm.min.mjs');
    mermaid.initialize({ startOnLoad: false, theme: 'neutral', securityLevel: 'strict', flowchart: { useMaxWidth: true, wrappingWidth: 420 } });
    await mermaid.run({ nodes: diagrams });
  } catch {
    // Offline or blocked: the diagram's source stays readable as text.
  }
}

// Reading: a step waits below the fold and eases in once it is seen.
const watcher = 'IntersectionObserver' in window && !reduced
  ? new IntersectionObserver((entries) => {
    for (const entry of entries) {
      if (!entry.isIntersecting) continue;
      entry.target.classList.remove('waiting');
      watcher.unobserve(entry.target);
    }
  }, { rootMargin: '0px 0px -8% 0px' })
  : null;

function startReading() {
  if (!watcher) return;
  const fold = innerHeight;
  for (const step of steps) {
    if (step.getBoundingClientRect().top > fold) {
      step.classList.add('waiting');
      watcher.observe(step);
    }
  }
}

// Presenting: steps up to the cursor are shown, the rest hidden. The cursor lives in the URL,
// so a reload or a second window opens on the same step.
let cursor = -1;
let pending = null;

function setCursor(next, animate) {
  next = Math.max(-1, Math.min(steps.length - 1, next));
  if (pending) finishPending();
  const forward = next === cursor + 1;
  steps.forEach((step, k) => {
    step.classList.toggle('hidden', k > next);
    step.classList.remove('shown', 'waiting');
  });
  cursor = next;
  history.replaceState(null, '', `#${cursor + 1}`);
  bar.style.width = `${((cursor + 1) / steps.length) * 100}%`;
  const step = steps[cursor];
  if (!step) { scrollTo({ top: 0 }); pinFor(-1); return; }
  if (animate && forward && !reduced && step.classList.contains('line') && !step.classList.contains('first')) {
    step.classList.add('shown');
  } else if (animate && forward && !reduced && step.classList.contains('line')) {
    showTyping(step);
    return;
  } else if (animate && !reduced) {
    step.classList.add('shown');
  }
  // The layout settles first, so the scroll aims at where the step ends up.
  pinFor(cursor);
  follow(step);
}

// A new speaker's turn starts with the typing dots, as in a chat; a held key skips them.
function showTyping(step) {
  step.classList.add('hidden');
  const dots = document.createElement('div');
  dots.className = `line ${step.classList.contains('right') ? 'right' : 'left'} first typing-line`;
  dots.innerHTML = '<span class="avatar spacer"></span><div class="say"><div class="bubble typing" aria-label=""><i></i><i></i><i></i></div></div>';
  dots.querySelector('.typing').setAttribute('aria-label', thread.dataset.typing ?? '');
  const face = step.querySelector('.avatar');
  if (face) dots.firstElementChild.replaceWith(face.cloneNode(true));
  step.after(dots);
  follow(dots);
  pending = { step, dots, timer: setTimeout(finishPending, 420) };
}

function finishPending() {
  if (!pending) return;
  const { step, dots, timer } = pending;
  pending = null;
  clearTimeout(timer);
  dots.remove();
  step.classList.remove('hidden');
  step.classList.add('shown');
  // The layout settles first, so the scroll aims at where the step ends up.
  pinFor(cursor);
  follow(step);
}

// The newest line ends a third of the way up the screen, where the eye rests while presenting.
// One scroll, aimed from the layout alone. A box's screen rect includes a running animation's
// transform, and a block gliding to its new place would send the scroll to its old one; two smooth
// scrolls in a row would also cut the first one short.
function follow(step) {
  let top = 0;
  for (let node = step; node; node = node.offsetParent) top += node.offsetTop;
  const height = step.offsetHeight;
  // A step too tall for that keeps its top in view, just below the bar (72 px), and runs on below.
  const target = step.classList.contains('big')
    ? top + height / 2 - innerHeight / 2
    : Math.min(top + height - innerHeight * 0.65, top - 88);
  scrollTo({ top: Math.max(0, target), behavior: reduced ? 'auto' : 'smooth' });
}

// A phone, held either way, only reads. The same query hides the button in deck.css.
const phone = matchMedia('(hover: none) and (max-width: 600px), (hover: none) and (max-height: 500px)');

function present(on) {
  body.classList.toggle('present', on);
  button.textContent = on ? button.dataset.read : button.dataset.present;
  const url = new URL(location.href);
  if (on) {
    url.searchParams.set('present', '');
    history.replaceState(null, '', url.toString().replace('present=', 'present'));
    const from = Number(location.hash.slice(1));
    setCursor(Number.isFinite(from) && from > 0 ? from - 1 : 0, false);
  } else {
    if (pending) finishPending();
    pinFor(-1);
    url.searchParams.delete('present');
    url.hash = '';
    history.replaceState(null, '', url);
    steps.forEach((step) => step.classList.remove('hidden', 'shown'));
    steps[cursor]?.scrollIntoView({ block: 'center' });
  }
}

const NEXT = new Set(['ArrowRight', 'ArrowDown', ' ', 'PageDown', 'Enter', 'j', 'l']);
const PREV = new Set(['ArrowLeft', 'ArrowUp', 'PageUp', 'Backspace', 'k', 'h']);

addEventListener('keydown', (event) => {
  if (event.metaKey || event.ctrlKey || event.altKey) return;
  if (event.target.closest?.('input, textarea, select, [contenteditable]')) return;
  const presenting = body.classList.contains('present');
  if (event.key === 'p' && (presenting || !phone.matches)) { present(!presenting); event.preventDefault(); return; }
  if (!presenting) return;
  if (event.key === 'Escape') { present(false); return; }
  if (event.key === 'f') { document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen?.(); return; }
  if (NEXT.has(event.key) && !(event.key === ' ' && event.shiftKey)) {
    event.preventDefault();
    if (pending) finishPending(); else setCursor(cursor + 1, true);
  } else if (PREV.has(event.key) || (event.key === ' ' && event.shiftKey)) {
    event.preventDefault();
    setCursor(cursor - 1, false);
  } else if (event.key === 'Home') {
    event.preventDefault();
    setCursor(0, false);
  } else if (event.key === 'End') {
    event.preventDefault();
    setCursor(steps.length - 1, false);
  }
});

thread.addEventListener('click', (event) => {
  if (!body.classList.contains('present') || event.target.closest('a, button, summary')) return;
  if (getSelection()?.toString()) return;
  if (pending) finishPending(); else setCursor(cursor + 1, true);
});

button?.addEventListener('click', () => present(!body.classList.contains('present')));

// While presenting on a wide screen, a pinned group stays on the left while the talk goes on at the right,
// so nobody scrolls back up to read it. A reader gets the same from deck.css, which keeps the group at the
// top of the talk: a reader's eye is on the lines, and a panel that comes and goes would move them sideways. `::: pin` makes a group of anything; code, diagrams, and tables in a row
// make one by themselves unless the page says data-pin="manual". The next group replaces it; a scene
// or a `::: unpin` clears it.
const pin = document.createElement('aside');
pin.className = 'pin';
pin.setAttribute('aria-hidden', 'true');
body.append(pin);
const auto = body.dataset.pin !== 'manual';
let pinned = [];

function isWide(step) {
  return auto && !step.dataset.pin && step.classList.contains('line') && step.querySelector('.bubble.wide');
}

function pinFor(last) {
  let group = [];
  let key = null;
  for (let k = 0; k <= last && k < steps.length; k++) {
    const step = steps[k];
    if (step.classList.contains('reaction')) continue;
    if (step.classList.contains('scene') || step.hasAttribute('data-unpin')) { group = []; key = null; }
    const own = step.dataset.pin ? `pin-${step.dataset.pin}` : isWide(step) ? `wide-${k}` : null;
    if (!own) { if (key?.startsWith('wide')) key = 'gap'; continue; }
    // Wide lines in a row share the key of the first, so they pin together.
    const next = own.startsWith('wide') && key?.startsWith('wide') ? key : own;
    if (next !== key) group = [];
    group.push(step);
    key = next;
  }
  if (group.length === pinned.length && group.every((s, k) => s === pinned[k])) return;
  const moving = !reduced && wideEnough.matches;
  const before = moving ? where() : null;
  const leaving = moving ? [...pin.children].map((copy, k) => [copy, copy.getBoundingClientRect(), pinned[k]]) : [];
  const sources = moving ? group.map((step) => step.getBoundingClientRect()) : [];
  // The talk changes width, and every line above rewraps: on a long page that moves the newest
  // step thousands of pixels. The page is scrolled at once by that much, so the step stays where
  // the eye is, and the glide below only draws the short way each line really moves.
  const anchor = steps[last];
  const anchorTop = anchor?.offsetHeight ? anchor.getBoundingClientRect().top : null;
  pinned.forEach((s) => s.classList.remove('is-pinned'));
  group.forEach((s) => s.classList.add('is-pinned'));
  pinned = group;
  pin.replaceChildren(...group.map(copyOf));
  body.classList.toggle('pinning', group.length > 0);
  if (anchorTop !== null) {
    const moved = anchor.getBoundingClientRect().top - anchorTop;
    if (moved) scrollTo({ top: scrollY + moved, behavior: 'instant' });
  }
  if (!moving) return;
  glide(before);
  // What leaves the panel flies back to its place in the talk; what arrives flies out of it.
  for (const [copy, from, home] of leaving) {
    const to = home.isConnected && !home.classList.contains('hidden') ? home.getBoundingClientRect() : null;
    // A home off the screen would pull the block across the talk on its way out; it fades where it is.
    if (!to || to.bottom < 0 || to.top > innerHeight) {
      fade(copy, from);
      continue;
    }
    home.animate([{ opacity: 0 }, { opacity: 0, offset: 0.7 }, { opacity: 1 }], MOVE);
    fly(copy, from, to, true);
  }
  [...pin.children].forEach((copy, k) => {
    if (!sources[k].width) return;
    copy.style.visibility = 'hidden';
    fly(copy, sources[k], copy.getBoundingClientRect(), false).finished.then(() => { copy.style.visibility = ''; }, () => { copy.style.visibility = ''; });
  });
}

// The move between the talk and the panel is drawn, not jumped: everything in the thread keeps
// its place on screen for a moment and glides to its new one (the FLIP technique), and a pinned
// block flies as a stand-in between the two places. A stand-in is used because the panel scrolls,
// and would clip its own child while that child is still outside it.
const wideEnough = matchMedia('(min-width: 1000px)');
const MOVE = { duration: 800, easing: 'cubic-bezier(0.4, 0, 0.2, 1)' };

function where() {
  const seen = new Map();
  for (const node of steps) {
    const rect = node.getBoundingClientRect();
    if (rect.height && rect.bottom > -innerHeight && rect.top < innerHeight * 2) seen.set(node, rect);
  }
  return seen;
}

function glide(before) {
  for (const [node, was] of before) {
    const now = node.getBoundingClientRect();
    const dx = was.left - now.left;
    const dy = was.top - now.top;
    if (Math.abs(dx) + Math.abs(dy) < 1 || !now.height) continue;
    node.animate([{ transform: `translate(${dx}px, ${dy}px)` }, { transform: 'none' }], MOVE);
  }
}

function fade(node, from) {
  const holder = flight(node, from);
  holder.animate([{ opacity: 1 }, { opacity: 0, transform: 'translateX(-24px)' }], { ...MOVE, duration: MOVE.duration / 2 })
    .finished.then(() => holder.remove(), () => holder.remove());
}

function flight(node, at) {
  const holder = document.createElement('div');
  holder.className = 'pin-flight';
  holder.setAttribute('aria-hidden', 'true');
  const stand = node.cloneNode(true);
  stand.style.visibility = '';
  holder.append(stand);
  Object.assign(holder.style, { left: `${at.left}px`, top: `${at.top}px`, width: `${at.width}px` });
  body.append(holder);
  return holder;
}

function fly(node, from, to, dim) {
  // Laid out at its final size, so the last frame matches what it stands in for.
  const holder = flight(node, to);
  const start = { transform: `translate(${from.left - to.left}px, ${from.top - to.top}px) scale(${from.width / to.width})`, opacity: 1 };
  const motion = holder.animate([start, { transform: 'none', opacity: dim ? 0.6 : 1 }], MOVE);
  motion.finished.then(() => holder.remove(), () => holder.remove());
  return motion;
}

// The panel holds a copy without the step's state, so it never hides, and without reaction badges,
// which are steps of their own.
function copyOf(step) {
  const copy = step.cloneNode(true);
  copy.classList.remove('step', 'hidden', 'shown', 'waiting', 'is-pinned');
  copy.removeAttribute('data-step');
  copy.removeAttribute('id');
  copy.querySelectorAll('.reactions').forEach((r) => r.remove());
  return copy;
}

// A link that a presenter shared opens on a phone as the page to read.
if (new URLSearchParams(location.search).has('present') && !phone.matches) present(true);
else startReading();

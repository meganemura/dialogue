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

// Diagrams are drawn before anything is hidden, because Mermaid cannot measure a hidden element.
const diagrams = document.querySelectorAll('pre.mermaid');
if (diagrams.length) {
  try {
    const { default: mermaid } = await import('https://cdn.jsdelivr.net/npm/mermaid@12.4.1/dist/mermaid.esm.min.mjs');
    mermaid.initialize({ startOnLoad: false, theme: 'neutral', securityLevel: 'strict', flowchart: { useMaxWidth: true } });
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
  follow(step);
  pinFor(cursor);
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
  follow(step);
  pinFor(cursor);
}

function follow(step) {
  const big = step.classList.contains('big');
  step.scrollIntoView({ block: big ? 'center' : 'end', behavior: reduced ? 'auto' : 'smooth' });
  if (!big) scrollBy({ top: innerHeight * 0.18, behavior: reduced ? 'auto' : 'smooth' });
}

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
    url.searchParams.delete('present');
    url.hash = '';
    history.replaceState(null, '', url);
    steps.forEach((step) => step.classList.remove('hidden', 'shown'));
    steps[cursor]?.scrollIntoView({ block: 'center' });
    dispatchEvent(new Event('scroll'));
  }
}

const NEXT = new Set(['ArrowRight', 'ArrowDown', ' ', 'PageDown', 'Enter', 'j', 'l']);
const PREV = new Set(['ArrowLeft', 'ArrowUp', 'PageUp', 'Backspace', 'k', 'h']);

addEventListener('keydown', (event) => {
  if (event.metaKey || event.ctrlKey || event.altKey) return;
  if (event.target.closest?.('input, textarea, select, [contenteditable]')) return;
  const presenting = body.classList.contains('present');
  if (event.key === 'p') { present(!presenting); event.preventDefault(); return; }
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

// On a wide screen, a pinned group stays on the left while the talk goes on at the right, so nobody
// scrolls back up to read it. `::: pin` makes a group of anything; code, diagrams, and tables in a row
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
  pinned.forEach((s) => s.classList.remove('is-pinned'));
  group.forEach((s) => s.classList.add('is-pinned'));
  pinned = group;
  pin.replaceChildren(...group.map(copyOf));
  body.classList.toggle('pinning', group.length > 0);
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

// While reading, what counts as passed is what has scrolled above the middle of the screen.
let reading = 0;
addEventListener('scroll', () => {
  if (body.classList.contains('present') || reading) return;
  reading = requestAnimationFrame(() => {
    reading = 0;
    const middle = innerHeight * 0.5;
    let last = -1;
    steps.forEach((step, k) => { if (step.getBoundingClientRect().top < middle) last = k; });
    pinFor(last);
  });
}, { passive: true });

if (new URLSearchParams(location.search).has('present')) present(true);
else startReading();

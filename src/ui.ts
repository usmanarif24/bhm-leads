/* Small helpers for building the page. Anything a visitor typed goes in with textContent, never as HTML. */

import { BRAND } from './brand-paths';

type Kid = Node | string | null | undefined | false;
type Attrs = Record<string, string | boolean | undefined>;

export function h<K extends keyof HTMLElementTagNameMap>(tag: K, attrs: Attrs = {}, ...kids: Kid[]): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v === undefined || v === false) continue;
    el.setAttribute(k, v === true ? '' : v);
  }
  for (const kid of kids) if (kid !== null && kid !== undefined && kid !== false) el.append(kid);
  return el;
}

/* The BHM Intelligence logo for a dark background: the first arrow and the words white, the second
   arrow green, as in the approved brand guidelines (shapes copied from the avatar app, not redrawn). */
export function logo(): SVGSVGElement {
  const box = document.createElement('div');
  box.innerHTML =
    `<svg class="logo" viewBox="210 452 905 135" role="img" aria-label="BHM Intelligence, a BHM Capital company">` +
    `<path class="l-1" d="${BRAND.arrow1}"/><path class="l-2" d="${BRAND.arrow2}"/>` +
    `<path class="l-w" d="${BRAND.word}"/><path class="l-l" d="${BRAND.line}"/></svg>`;
  return box.firstElementChild as SVGSVGElement;
}

export function tick(): HTMLElement {
  const box = h('div', { class: 'tick', 'aria-hidden': 'true' });
  box.innerHTML = '<svg viewBox="0 0 48 48"><circle cx="24" cy="24" r="22"/><path d="M14 25l7 7 13-15"/></svg>';
  return box;
}

/* Calls `open` after the element is held down for `ms` (the hidden way into the staff screen). */
export function onHold(el: HTMLElement, ms: number, open: () => void): void {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const cancel = () => { clearTimeout(timer); timer = undefined; el.classList.remove('holding'); };
  el.addEventListener('pointerdown', () => {
    cancel();
    el.classList.add('holding');
    timer = setTimeout(() => { cancel(); open(); }, ms);
  });
  for (const type of ['pointerup', 'pointerleave', 'pointercancel']) el.addEventListener(type, cancel);
  el.addEventListener('contextmenu', (e) => e.preventDefault());
}

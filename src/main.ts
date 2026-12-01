/* The reception tablet: a visitor leaves their details, may book a VIP meeting, and the page clears
   itself for the next visitor. Entries are kept only on this tablet (db.ts). */

import '@fontsource-variable/outfit';
import '@fontsource/ibm-plex-sans-arabic/400.css';
import '@fontsource/ibm-plex-sans-arabic/600.css';
import './style.css';

import { bookingUrl, readCalendlyMessage } from './calendly';
import { CONFIG, calendlyIsSet } from './config';
import { addLead, deviceId, updateLead, type Lead } from './db';
import { Idle } from './idle';
import { pinScreen, staffScreen } from './staff';
import { h, logo, onHold, tick } from './ui';
import { firstName, LIMITS, problems, tidy, type Typed } from './visit';
import { word, type Lang, type WordKey } from './words';

type Screen = 'form' | 'thanks' | 'booking' | 'offline' | 'booked' | 'pin' | 'set-pin' | 'staff';
const STAFF: Screen[] = ['pin', 'set-pin', 'staff'];

let screen: Screen = 'form';
let lang: Lang = 'en';
let current: Lead | null = null;
let calendlyAlive = false;
let bookingWatch: ReturnType<typeof setTimeout> | undefined;
let updateWaiting = false;

const app = document.getElementById('app')!;

/* ------------------------------------------------------------------ "Are you still there?" */

const still = h('div', { class: 'still', hidden: true, role: 'alertdialog', 'aria-live': 'assertive' },
  h('div', { class: 'still-card' },
    h('h2', { 'data-w': 'still' }),
    h('p', { class: 'still-n' }),
    h('button', { type: 'button', class: 'primary', 'data-w': 'stillYes' })));
document.body.append(still);

const idle = new Idle(document, {
  warn(n) {
    still.hidden = false;
    still.querySelector('.still-n')!.textContent = word(wordsLang(), 'clearing', { n });
    applyWords(still);
  },
  calm() { still.hidden = true; },
  clear() { still.hidden = true; void reset(); },
});

function armIdle(): void {
  const t = CONFIG.idle;
  const limit: Partial<Record<Screen, number>> = {
    thanks: t.thanks, booking: t.booking, offline: t.thanks, booked: t.booked, pin: t.staff, 'set-pin': t.staff, staff: t.staff,
  };
  const ms = limit[screen];
  if (ms) idle.arm(ms, t.warning);
  else idle.stop(); // the empty form waits for the next visitor; it arms once someone starts typing
}

/* ------------------------------------------------------------------ screens */

function show(next: Screen): void {
  screen = next;
  clearTimeout(bookingWatch);
  still.hidden = true;
  const body = build(next);
  app.replaceChildren(top(next === 'form' || next === 'thanks' || next === 'booked' || next === 'offline'), body);
  app.dataset.screen = next;
  applyWords();
  armIdle();
  const first = body.querySelector<HTMLElement>('[data-focus]');
  first?.focus({ preventScroll: true });
}

function build(s: Screen): HTMLElement {
  switch (s) {
    case 'form': return formScreen();
    case 'thanks': return card('thanks',
      tick(), h('h1', { 'data-w': 'thanks' }), h('p', { class: 'lede', 'data-w': 'vipAsk' }),
      h('div', { class: 'row' },
        h('button', { type: 'button', class: 'primary', 'data-act': 'vip-yes', 'data-w': 'vipYes' }),
        h('button', { type: 'button', class: 'ghost', 'data-act': 'vip-no', 'data-w': 'vipNo' })));
    case 'booking': return bookingScreen();
    case 'offline': return card('offline',
      tick(), h('h1', { 'data-w': 'thanks' }), h('p', { class: 'lede', 'data-w': 'offline' }),
      h('button', { type: 'button', class: 'primary', 'data-act': 'finish', 'data-w': 'finish' }));
    case 'booked': return card('booked',
      tick(), h('h1', { 'data-w': 'booked' }), h('p', { class: 'lede', 'data-w': 'bookedText' }),
      h('button', { type: 'button', class: 'primary', 'data-act': 'finish', 'data-w': 'finish' }));
    case 'pin': return pinScreen('enter', { done: () => show('staff'), cancel: () => void reset() });
    case 'set-pin': return pinScreen('set', { done: () => show('staff'), cancel: () => show('staff') });
    case 'staff': return staffScreen({ lock: () => void reset(), changePin: () => show('set-pin') });
  }
}

function top(withLang: boolean): HTMLElement {
  const mark = h('button', { type: 'button', class: 'logo-btn', 'aria-label': 'BHM Intelligence' }, logo());
  onHold(mark, 2500, () => { if (!STAFF.includes(screen)) show('pin'); });
  return h('header', { class: 'top' }, mark,
    withLang ? h('button', { type: 'button', class: 'lang', 'data-act': 'lang', 'data-w': 'other' }) : null);
}

function card(name: string, ...kids: Node[]): HTMLElement {
  return h('main', { class: `stage stage-${name}` }, h('section', { class: 'card center' }, ...kids));
}

function field(name: keyof typeof LIMITS, extra: Record<string, string>): HTMLElement {
  const id = `f-${name}`;
  return h('div', { class: 'field' },
    h('label', { for: id, 'data-w': name as WordKey }),
    h('input', {
      id, name: `v-${name}`, autocomplete: 'off', autocorrect: 'off', spellcheck: 'false', maxlength: String(LIMITS[name]),
      'aria-describedby': `e-${name}`, ...extra,
    }),
    h('p', { class: 'err', id: `e-${name}`, 'aria-live': 'polite' }));
}

function formScreen(): HTMLElement {
  const form = h('form', { class: 'card', novalidate: true, autocomplete: 'off' },
    h('h1', { 'data-w': 'welcome' }),
    h('p', { class: 'lede', 'data-w': 'lede' }),
    h('div', { class: 'grid' },
      field('name', { type: 'text', dir: 'auto', autocapitalize: 'words', enterkeyhint: 'next' }),
      field('email', { type: 'email', dir: 'ltr', inputmode: 'email', autocapitalize: 'off', enterkeyhint: 'next' }),
      field('organisation', { type: 'text', dir: 'auto', autocapitalize: 'words', enterkeyhint: 'next' }),
      field('role', { type: 'text', dir: 'auto', autocapitalize: 'words', enterkeyhint: 'done' })),
    h('label', { class: 'consent' },
      h('input', { type: 'checkbox', name: 'v-consent', id: 'f-consent', 'aria-describedby': 'e-consent' }),
      h('span', { 'data-w': 'consent' })),
    h('p', { class: 'err', id: 'e-consent', 'aria-live': 'polite' }),
    h('button', { type: 'submit', class: 'primary wide', 'data-w': 'submit' }),
    h('p', { class: 'err big', id: 'e-save', 'aria-live': 'assertive' }));

  form.addEventListener('input', (e) => {
    idle.arm(CONFIG.idle.form, CONFIG.idle.warning);
    const name = (e.target as HTMLInputElement).id.replace('f-', '');
    setProblem(form, name, undefined);
  });
  form.addEventListener('submit', (e) => { e.preventDefault(); void save(form); });
  return h('main', { class: 'stage stage-form' }, form);
}

function setProblem(form: HTMLElement, name: string, key: WordKey | undefined): void {
  const p = form.querySelector<HTMLElement>(`#e-${name}`);
  const input = form.querySelector<HTMLElement>(`#f-${name}`);
  if (!p) return;
  if (key) { p.dataset.w = key; p.textContent = word(lang, key); input?.setAttribute('aria-invalid', 'true'); }
  else { delete p.dataset.w; p.textContent = ''; input?.removeAttribute('aria-invalid'); }
}

let saving = false;

async function save(form: HTMLFormElement): Promise<void> {
  if (saving) return;
  const value = (n: string) => (form.querySelector<HTMLInputElement>(`#f-${n}`)?.value ?? '');
  const typed: Typed = tidy({
    name: value('name'), email: value('email'), organisation: value('organisation'), role: value('role'),
    consent: form.querySelector<HTMLInputElement>('#f-consent')!.checked,
  });
  const found = problems(typed);
  for (const n of ['name', 'email', 'organisation', 'role', 'consent']) setProblem(form, n, found[n as keyof Typed]);
  setProblem(form, 'save', undefined);
  const firstBad = Object.keys(found)[0];
  if (firstBad) { form.querySelector<HTMLElement>(`#f-${firstBad}`)?.focus(); return; }

  saving = true;
  const button = form.querySelector<HTMLButtonElement>('button[type=submit]')!;
  button.disabled = true;
  try {
    const now = new Date().toISOString();
    const lead: Lead = {
      id: crypto.randomUUID(), createdAt: now, updatedAt: now, lang,
      name: typed.name, email: typed.email, organisation: typed.organisation, role: typed.role,
      consent: true, consentVersion: CONFIG.consentVersion, consentText: word(lang, 'consent'),
      vip: 'none', device: await deviceId(),
    };
    await addLead(lead);
    current = lead;
    show('thanks');
  } catch (err) {
    console.error('The entry was not saved', err);
    setProblem(form, 'save', 'saveFailed');
    button.disabled = false;
  } finally {
    saving = false;
  }
}

function bookingScreen(): HTMLElement {
  calendlyAlive = false;
  const frame = h('iframe', {
    title: 'Calendly',
    src: bookingUrl(current!, location.host),
    // No pop-ups and no leaving the page: a visitor cannot wander off the kiosk through Calendly's links.
    sandbox: 'allow-scripts allow-same-origin allow-forms',
    referrerpolicy: 'strict-origin',
  });
  // Calendly writes to the page as soon as its calendar shows. Silence means it could not be reached.
  bookingWatch = setTimeout(() => { if (screen === 'booking' && !calendlyAlive) void bookingOffline(); }, 15_000);
  return h('main', { class: 'stage stage-booking' },
    h('div', { class: 'booking-bar' },
      h('h2', { 'data-w': 'pickTime' }),
      h('button', { type: 'button', class: 'ghost', 'data-act': 'finish', 'data-w': 'finish' })),
    h('div', { class: 'frame' }, h('div', { class: 'spinner', 'aria-hidden': 'true' }), frame));
}

/* ------------------------------------------------------------------ the VIP steps */

async function changeCurrent(change: Partial<Lead>): Promise<void> {
  const id = current?.id;
  if (!id) return;
  try {
    const saved = await updateLead(id, change);
    if (current?.id === id) current = saved;
  } catch (err) {
    console.error('The VIP answer was not saved', err); // the entry itself is already safe
  }
}

async function openBooking(): Promise<void> {
  if (!current) return reset();
  if (!calendlyIsSet() || !navigator.onLine) return bookingOffline();
  await changeCurrent({ vip: 'opened' });
  show('booking');
}

async function bookingOffline(): Promise<void> {
  if (current?.vip !== 'booked') await changeCurrent({ vip: 'requested' });
  show('offline');
}

window.addEventListener('message', (e) => {
  const news = readCalendlyMessage(e.origin, e.data);
  if (!news || screen !== 'booking' || !current) return;
  calendlyAlive = true;
  app.querySelector('.frame')?.classList.add('ready');
  idle.touched();
  if (news.kind === 'booked') {
    void changeCurrent({ vip: 'booked', bookedAt: new Date().toISOString(), calendlyEvent: news.event });
    show('booked');
  }
});

// A tap inside Calendly's frame takes the focus away from the page: count it as the visitor being there.
window.addEventListener('blur', () => { if (screen === 'booking') idle.touched(); });

/* ------------------------------------------------------------------ taps */

app.addEventListener('click', (e) => {
  const act = (e.target as Element).closest<HTMLElement>('[data-act]')?.dataset.act;
  switch (act) {
    case 'lang':
      lang = lang === 'en' ? 'ar' : 'en';
      applyWords();
      if (screen === 'form') idle.arm(CONFIG.idle.form, CONFIG.idle.warning);
      break;
    case 'vip-yes': void openBooking(); break;
    case 'vip-no': void changeCurrent({ vip: 'declined' }).then(reset); break;
    case 'finish': void reset(); break;
  }
});

/* ------------------------------------------------------------------ words */

function wordsLang(): Lang {
  return STAFF.includes(screen) ? 'en' : lang;
}

function applyWords(root: ParentNode = document): void {
  const l = wordsLang();
  document.documentElement.lang = l;
  document.documentElement.dir = l === 'ar' ? 'rtl' : 'ltr';
  const fill = { name: firstName(current?.name ?? '') };
  for (const el of root.querySelectorAll<HTMLElement>('[data-w]')) el.textContent = word(l, el.dataset.w as WordKey, fill);
  for (const el of root.querySelectorAll<HTMLElement>('[data-act=lang]')) el.lang = l === 'en' ? 'ar' : 'en';
}

/* ------------------------------------------------------------------ the next visitor */

async function reset(): Promise<void> {
  idle.stop();
  current = null;
  lang = 'en';
  if (updateWaiting) { location.reload(); return; } // a new version arrived: take it now, between visitors
  show('form');
}

/* ------------------------------------------------------------------ start */

async function start(): Promise<void> {
  // Ask the browser never to clear this page's storage to make room.
  try { await navigator.storage?.persist?.(); } catch { /* the staff screen shows whether it is kept */ }

  if (import.meta.env.PROD && 'serviceWorker' in navigator) {
    const hadWorker = !!navigator.serviceWorker.controller;
    navigator.serviceWorker.addEventListener('controllerchange', () => { if (hadWorker) updateWaiting = true; });
    try {
      const reg = await navigator.serviceWorker.register('./sw.js');
      setInterval(() => { if (navigator.onLine) void reg.update().catch(() => {}); }, 30 * 60_000);
    } catch (err) {
      console.error('The offline copy could not be set up', err);
    }
  }
  show('form');
}

void start();

/* The staff side: a PIN pad, then the list of entries, export, backup, restore and clearing the tablet.
   English only. Reached by holding the logo for 2.5 seconds. */

import { isEncrypted, makeBackup, readBackup } from './backup';
import { CONFIG } from './config';
import { dubaiTime, stampedName, toCsv, VIP_WORDS } from './csv';
import { allLeads, deleteAllLeads, deviceId, getSetting, restoreLeads, setSetting, type Lead } from './db';
import { readFileText, saveFile } from './files';
import { checkPin, hasPin, PIN_SHAPE, setPin } from './pin';
import { h } from './ui';

/* ------------------------------------------------------------------ PIN */

let wrong = 0;
let waitUntil = 0;

export function pinScreen(mode: 'enter' | 'set', go: { done(): void; cancel(): void }): HTMLElement {
  let typed = '';
  let first = '';
  let setting = mode === 'set';

  const title = h('h1', {}, setting ? 'Choose a staff PIN' : 'Staff PIN');
  const note = h('p', { class: 'lede', 'aria-live': 'polite' }, setting ? '4 to 8 digits. Staff need it to see and export the entries.' : '');
  const dots = h('div', { class: 'dots', 'aria-label': 'PIN' });
  const pad = h('div', { class: 'pad' });
  const root = h('main', { class: 'stage stage-pin' }, h('section', { class: 'card center pin' }, title, note, dots, pad,
    h('button', { type: 'button', class: 'ghost', 'data-pin': 'cancel' }, 'Cancel')));

  if (!setting) {
    void hasPin().then((exists) => {
      if (exists) return;
      setting = true;
      title.textContent = 'Choose a staff PIN';
      note.textContent = 'No PIN is set on this tablet yet. 4 to 8 digits.';
    });
  }

  const drawDots = () => dots.replaceChildren(...Array.from({ length: Math.max(4, typed.length) }, (_, i) => h('span', { class: i < typed.length ? 'on' : '' })));
  const shake = () => { dots.classList.remove('shake'); void dots.offsetWidth; dots.classList.add('shake'); };
  drawDots();

  for (const key of ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'back', '0', 'ok']) {
    pad.append(h('button', {
      type: 'button', class: `key key-${key}`, 'data-pin': key,
      'aria-label': key === 'back' ? 'Delete' : key === 'ok' ? 'OK' : key,
    }, key === 'back' ? '⌫' : key === 'ok' ? 'OK' : key));
  }

  async function submit(): Promise<void> {
    const pin = typed;
    typed = '';
    drawDots();
    if (setting) {
      if (!PIN_SHAPE.test(pin)) { note.textContent = 'A PIN is 4 to 8 digits.'; shake(); return; }
      if (!first) { first = pin; title.textContent = 'Enter the same PIN again'; note.textContent = ''; return; }
      if (pin !== first) { first = ''; title.textContent = 'Choose a staff PIN'; note.textContent = 'The two didn’t match. Start again.'; shake(); return; }
      await setPin(pin);
      go.done();
      return;
    }
    if (Date.now() < waitUntil) { note.textContent = waitWords(); shake(); return; }
    if (await checkPin(pin)) { wrong = 0; go.done(); return; }
    wrong++;
    shake();
    if (wrong >= CONFIG.pinTries) { wrong = 0; waitUntil = Date.now() + CONFIG.pinWaitMs; note.textContent = waitWords(); }
    else note.textContent = 'Wrong PIN.';
  }

  root.addEventListener('click', (e) => {
    const key = (e.target as Element).closest<HTMLElement>('[data-pin]')?.dataset.pin;
    if (!key) return;
    if (key === 'cancel') go.cancel();
    else if (key === 'back') { typed = typed.slice(0, -1); drawDots(); }
    else if (key === 'ok') void submit();
    else if (typed.length < 8) { typed += key; drawDots(); }
  });
  root.addEventListener('keydown', (e) => {
    if (/^\d$/.test(e.key) && typed.length < 8) { typed += e.key; drawDots(); }
    else if (e.key === 'Backspace') { typed = typed.slice(0, -1); drawDots(); }
    else if (e.key === 'Enter') void submit();
    else if (e.key === 'Escape') go.cancel();
  });
  root.tabIndex = -1;
  root.dataset.focus = '';
  return root;
}

function waitWords(): string {
  return `Too many tries. Wait ${Math.ceil((waitUntil - Date.now()) / 1000)} s.`;
}

/* ------------------------------------------------------------------ the list */

export function staffScreen(go: { lock(): void; changePin(): void }): HTMLElement {
  const root = h('main', { class: 'stage stage-staff' });
  const msg = h('p', { class: 'msg', 'aria-live': 'polite' });
  const say = (text: string, bad = false) => { msg.textContent = text; msg.classList.toggle('bad', bad); };

  async function draw(): Promise<void> {
    const [leads, lastSaved, kept, room] = await Promise.all([
      allLeads(),
      getSetting<string>('lastSaved'),
      navigator.storage?.persisted?.().catch(() => false) ?? Promise.resolve(false),
      navigator.storage?.estimate?.().catch(() => undefined) ?? Promise.resolve(undefined),
    ]);
    const lastChange = leads.reduce((m, l) => (l.updatedAt > m ? l.updatedAt : m), '');
    const unsaved = leads.length > 0 && (!lastSaved || lastSaved < lastChange);
    const stale = leads.length > 0 && (!lastSaved || Date.now() - Date.parse(lastSaved) > CONFIG.backupWarnHours * 3_600_000);
    const today = dubaiTime(new Date().toISOString()).slice(0, 10);
    const count = (f: (l: Lead) => boolean) => String(leads.filter(f).length);

    const passphrase = h('input', { type: 'password', id: 'passphrase', autocomplete: 'new-password', placeholder: 'Passphrase (recommended)' });

    root.replaceChildren(
      h('div', { class: 'staff-head' },
        h('h1', {}, 'Visitor entries'),
        h('div', { class: 'row' },
          h('button', { type: 'button', class: 'ghost small', 'data-staff': 'pin' }, 'Change PIN'),
          h('button', { type: 'button', class: 'primary small', 'data-staff': 'lock' }, 'Lock'))),
      h('div', { class: 'stats' },
        stat('Entries', String(leads.length)),
        stat('Today', count((l) => dubaiTime(l.createdAt).startsWith(today))),
        stat('VIP booked', count((l) => l.vip === 'booked')),
        stat('VIP to follow up', count((l) => l.vip === 'opened' || l.vip === 'requested'))),
      h('div', { class: `saved ${stale || unsaved ? 'warn' : ''}` },
        h('strong', {}, lastSaved ? `Last saved off the tablet: ${dubaiTime(lastSaved)}` : 'Never saved off the tablet'),
        unsaved ? h('span', {}, ' · there are entries since then') : null),
      h('p', { class: 'kept' },
        kept ? 'The browser keeps this data (persistent storage).' : 'Warning: the browser may clear this data when space runs low. Install the page as an app (see README).',
        room?.usage !== undefined ? ` Using ${(room.usage / 1024).toFixed(0)} KB.` : ''),
      h('div', { class: 'actions' },
        h('button', { type: 'button', class: 'primary', 'data-staff': 'csv', disabled: leads.length === 0 }, 'Export CSV'),
        h('div', { class: 'backup' }, passphrase,
          h('button', { type: 'button', class: 'primary', 'data-staff': 'backup', disabled: leads.length === 0 }, 'Save backup')),
        h('button', { type: 'button', class: 'ghost', 'data-staff': 'restore' }, 'Restore a backup'),
        h('button', { type: 'button', class: 'danger', 'data-staff': 'delete', disabled: leads.length === 0 }, 'Delete all…')),
      msg,
      h('div', { class: 'confirm', hidden: true }),
      leads.length ? table(leads) : h('p', { class: 'empty' }, 'No entries yet.'),
    );
    root.dataset.unsaved = unsaved ? 'yes' : 'no';
  }

  function stat(label: string, n: string): HTMLElement {
    return h('div', { class: 'stat' }, h('span', { class: 'n' }, n), h('span', {}, label));
  }

  function table(leads: Lead[]): HTMLElement {
    return h('div', { class: 'table-wrap' }, h('table', {},
      h('thead', {}, h('tr', {}, ...['Time', 'Name', 'Organisation', 'Role', 'Email', 'VIP meeting'].map((t) => h('th', {}, t)))),
      h('tbody', {}, ...leads.map((l) => h('tr', {},
        h('td', { class: 'nowrap' }, dubaiTime(l.createdAt)),
        h('td', { dir: 'auto' }, l.name),
        h('td', { dir: 'auto' }, l.organisation),
        h('td', { dir: 'auto' }, l.role),
        h('td', { dir: 'ltr' }, l.email),
        h('td', { class: `vip vip-${l.vip}` }, VIP_WORDS[l.vip]))))));
  }

  async function saved(): Promise<void> {
    await setSetting('lastSaved', new Date().toISOString());
  }

  async function exportCsv(): Promise<void> {
    const leads = await allLeads();
    const name = stampedName('bhm-leads', 'csv');
    const ok = await saveFile(name, new Blob([toCsv(leads)], { type: 'text/csv;charset=utf-8' }),
      { description: 'Spreadsheet (CSV)', accept: { 'text/csv': ['.csv'] } });
    if (!ok) return say('Export cancelled.');
    await saved();
    await draw();
    say(`Saved ${leads.length} entries to ${name}.`);
  }

  async function backup(): Promise<void> {
    const pass = root.querySelector<HTMLInputElement>('#passphrase')?.value ?? '';
    const leads = await allLeads();
    const name = stampedName('bhm-leads-backup', 'json');
    const text = await makeBackup(leads, await deviceId(), pass);
    const ok = await saveFile(name, new Blob([text], { type: 'application/json' }),
      { description: 'Backup', accept: { 'application/json': ['.json'] } });
    if (!ok) return say('Backup cancelled.');
    await saved();
    await draw();
    say(`Backed up ${leads.length} entries to ${name}${pass ? ', encrypted. Keep the passphrase somewhere safe: without it the file cannot be read.' : ' (not encrypted).'}`);
  }

  async function restore(): Promise<void> {
    const text = await readFileText('.json,application/json');
    if (text === null) return;
    if (isEncrypted(text)) {
      ask('This backup is encrypted. Its passphrase:', 'password', 'Restore', async (pass) => finishRestore(text, pass));
    } else {
      await finishRestore(text, '');
    }
  }

  async function finishRestore(text: string, pass: string): Promise<void> {
    try {
      const leads = await readBackup(text, pass);
      const { added, updated } = await restoreLeads(leads);
      await draw();
      say(`Restored: ${added} added, ${updated} updated, ${leads.length - added - updated} already here.`);
    } catch (err) {
      say((err as Error).message, true);
    }
  }

  function askDelete(): void {
    const unsaved = root.dataset.unsaved === 'yes';
    ask(
      `${unsaved ? 'Some entries have NOT been exported or backed up. ' : ''}This removes every entry from this tablet and cannot be undone. Type DELETE to confirm.`,
      'text', 'Delete all entries',
      async (typed) => {
        if (typed.trim() !== 'DELETE') return say('Nothing deleted: type DELETE to confirm.', true);
        await deleteAllLeads();
        await draw();
        say('All entries deleted from this tablet.');
      }, true);
  }

  function ask(question: string, type: 'text' | 'password', label: string, then: (value: string) => Promise<void>, danger = false): void {
    const box = root.querySelector<HTMLElement>('.confirm')!;
    const input = h('input', { type, autocomplete: 'off', 'aria-label': question });
    const yes = h('button', { type: 'button', class: danger ? 'danger' : 'primary' }, label);
    const no = h('button', { type: 'button', class: 'ghost' }, 'Cancel');
    box.replaceChildren(h('p', {}, question), h('div', { class: 'row' }, input, yes, no));
    box.hidden = false;
    input.focus();
    const close = () => { box.hidden = true; box.replaceChildren(); };
    no.addEventListener('click', close);
    yes.addEventListener('click', () => { const v = input.value; close(); void then(v); });
  }

  root.addEventListener('click', (e) => {
    const act = (e.target as Element).closest<HTMLElement>('[data-staff]')?.dataset.staff;
    const run = (work: () => Promise<void>) => void work().catch((err) => say(`That did not work: ${(err as Error).message}`, true));
    switch (act) {
      case 'lock': go.lock(); break;
      case 'pin': go.changePin(); break;
      case 'csv': run(exportCsv); break;
      case 'backup': run(backup); break;
      case 'restore': run(restore); break;
      case 'delete': askDelete(); break;
    }
  });

  root.append(h('p', { class: 'empty' }, 'Loading…'));
  void draw().catch((err) => say(`The entries could not be read: ${(err as Error).message}`, true));
  return root;
}

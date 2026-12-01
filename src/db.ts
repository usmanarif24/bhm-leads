/* The entries, kept in the tablet's own browser storage (IndexedDB). Nothing here talks to a network.
   Each write waits until the browser reports it stored on disk ("strict" durability where supported),
   so an entry the visitor saw accepted survives the page closing or the tablet restarting. */

import type { Lang } from './words';

export type Vip =
  | 'none' // did not answer the VIP question (walked away, or the page cleared)
  | 'declined' // tapped "No thanks"
  | 'opened' // opened the booking calendar but did not book
  | 'requested' // wanted a meeting but the calendar could not be reached: staff follow up
  | 'booked'; // Calendly reported a booking

export interface Lead {
  id: string;
  createdAt: string; // ISO time
  updatedAt: string;
  lang: Lang;
  name: string;
  email: string;
  organisation: string;
  role: string;
  consent: true;
  consentVersion: string;
  consentText: string;
  vip: Vip;
  bookedAt?: string;
  calendlyEvent?: string; // the booking's Calendly address, as Calendly reported it to the page
  device: string;
}

const NAME = 'bhm-leads';
const VERSION = 1;
const LEADS = 'leads';
const SETTINGS = 'settings';

let opening: Promise<IDBDatabase> | null = null;

/* The failed request's own error (e.g. "this entry is already there"); the transaction's is not set yet. */
function whyFailed(e: Event, tx: IDBTransaction): Error {
  return (e.target as IDBRequest | null)?.error ?? tx.error ?? new Error('The save failed');
}

export function openDb(): Promise<IDBDatabase> {
  opening ??= new Promise((resolve, reject) => {
    const req = indexedDB.open(NAME, VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(LEADS)) db.createObjectStore(LEADS, { keyPath: 'id' }).createIndex('createdAt', 'createdAt');
      if (!db.objectStoreNames.contains(SETTINGS)) db.createObjectStore(SETTINGS);
    };
    req.onsuccess = () => {
      const db = req.result;
      db.onversionchange = () => { db.close(); opening = null; };
      resolve(db);
    };
    req.onerror = () => { opening = null; reject(req.error); };
    req.onblocked = () => { opening = null; reject(new Error('The storage is open in another window')); };
  });
  return opening;
}

/* For tests: forget the open connection. */
export async function closeDb(): Promise<void> {
  if (opening) (await opening).close();
  opening = null;
}

async function run<T>(store: string, mode: IDBTransactionMode, work: (s: IDBObjectStore) => IDBRequest<T> | void): Promise<T> {
  const db = await openDb();
  return new Promise<T>((resolve, reject) => {
    const tx = db.transaction(store, mode, { durability: 'strict' });
    let result: T;
    const req = work(tx.objectStore(store));
    if (req) req.onsuccess = () => { result = req.result; };
    tx.oncomplete = () => resolve(result);
    tx.onerror = (e) => reject(whyFailed(e, tx));
    tx.onabort = () => reject(tx.error ?? new Error('The save was stopped'));
  });
}

export function addLead(lead: Lead): Promise<IDBValidKey> {
  return run(LEADS, 'readwrite', (s) => s.add(lead));
}

export async function getLead(id: string): Promise<Lead | undefined> {
  return run<Lead | undefined>(LEADS, 'readonly', (s) => s.get(id));
}

export async function updateLead(id: string, change: Partial<Omit<Lead, 'id'>>): Promise<Lead> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(LEADS, 'readwrite', { durability: 'strict' });
    const store = tx.objectStore(LEADS);
    let saved: Lead;
    const req = store.get(id);
    req.onsuccess = () => {
      const lead = req.result as Lead | undefined;
      if (!lead) { tx.abort(); return; }
      saved = { ...lead, ...change, id, updatedAt: new Date().toISOString() };
      store.put(saved);
    };
    tx.oncomplete = () => resolve(saved);
    tx.onerror = (e) => reject(whyFailed(e, tx));
    tx.onabort = () => reject(tx.error ?? new Error(`No entry ${id}`));
  });
}

/* Newest first. */
export async function allLeads(): Promise<Lead[]> {
  const leads = await run<Lead[]>(LEADS, 'readonly', (s) => s.getAll());
  return leads.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export function countLeads(): Promise<number> {
  return run<number>(LEADS, 'readonly', (s) => s.count());
}

export function deleteAllLeads(): Promise<undefined> {
  return run<undefined>(LEADS, 'readwrite', (s) => s.clear());
}

/* Put entries back from a backup. An entry already here is kept unless the backup's copy is newer.
   Returns how many were added and how many updated. */
export async function restoreLeads(leads: Lead[]): Promise<{ added: number; updated: number }> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(LEADS, 'readwrite', { durability: 'strict' });
    const store = tx.objectStore(LEADS);
    let added = 0;
    let updated = 0;
    for (const lead of leads) {
      const req = store.get(lead.id);
      req.onsuccess = () => {
        const here = req.result as Lead | undefined;
        if (!here) { store.put(lead); added++; }
        else if (lead.updatedAt > here.updatedAt) { store.put(lead); updated++; }
      };
    }
    tx.oncomplete = () => resolve({ added, updated });
    tx.onerror = (e) => reject(whyFailed(e, tx));
    tx.onabort = () => reject(tx.error ?? new Error('The restore was stopped'));
  });
}

export function getSetting<T>(key: string): Promise<T | undefined> {
  return run<T | undefined>(SETTINGS, 'readonly', (s) => s.get(key));
}

export function setSetting(key: string, value: unknown): Promise<IDBValidKey> {
  return run(SETTINGS, 'readwrite', (s) => s.put(value, key));
}

/* This tablet's name in exports, made once. */
export async function deviceId(): Promise<string> {
  const known = await getSetting<string>('device');
  if (known) return known;
  const made = `tablet-${crypto.randomUUID().slice(0, 8)}`;
  await setSetting('device', made);
  return made;
}

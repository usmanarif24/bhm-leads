/* A backup is one JSON file with every entry. With a passphrase it is encrypted (AES-GCM, key from
   PBKDF2-SHA-256), so a lost USB stick does not give away visitors' details. Only the browser's own
   Web Crypto is used; nothing leaves the tablet except the file staff save. */

import type { Lead } from './db';

const FORMAT = 'bhm-leads-backup' as const;
const ITERATIONS = 310_000;

interface Plain { format: typeof FORMAT; version: 1; createdAt: string; device: string; count: number; encrypted: false; leads: Lead[] }
interface Sealed {
  format: typeof FORMAT; version: 1; createdAt: string; device: string; count: number; encrypted: true;
  kdf: { name: 'PBKDF2'; hash: 'SHA-256'; iterations: number; salt: string }; iv: string; data: string;
}

export async function makeBackup(leads: Lead[], device: string, passphrase = ''): Promise<string> {
  const head = { format: FORMAT, version: 1 as const, createdAt: new Date().toISOString(), device, count: leads.length };
  if (!passphrase) return JSON.stringify({ ...head, encrypted: false, leads } satisfies Plain, null, 1);
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const key = await keyFrom(passphrase, salt, ITERATIONS);
  const data = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, new TextEncoder().encode(JSON.stringify(leads)));
  const sealed: Sealed = {
    ...head, encrypted: true,
    kdf: { name: 'PBKDF2', hash: 'SHA-256', iterations: ITERATIONS, salt: b64(salt) },
    iv: b64(iv), data: b64(new Uint8Array(data)),
  };
  return JSON.stringify(sealed);
}

export function isEncrypted(text: string): boolean {
  try { return JSON.parse(text)?.encrypted === true; } catch { return false; }
}

export class BackupError extends Error {}

export async function readBackup(text: string, passphrase = ''): Promise<Lead[]> {
  let file: Plain | Sealed;
  try { file = JSON.parse(text); } catch { throw new BackupError('This is not a backup file.'); }
  if (file?.format !== FORMAT || file.version !== 1) throw new BackupError('This is not a backup from this app.');
  let leads: unknown;
  if (file.encrypted) {
    if (!passphrase) throw new BackupError('This backup needs its passphrase.');
    try {
      const key = await keyFrom(passphrase, unb64(file.kdf.salt), file.kdf.iterations);
      const clear = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(file.iv) }, key, unb64(file.data));
      leads = JSON.parse(new TextDecoder().decode(clear));
    } catch { throw new BackupError('Wrong passphrase, or the file is damaged.'); }
  } else {
    leads = file.leads;
  }
  if (!Array.isArray(leads) || !leads.every(looksLikeLead)) throw new BackupError('The entries in this backup are damaged.');
  return leads;
}

function looksLikeLead(x: unknown): x is Lead {
  const l = x as Lead;
  return !!l && typeof l === 'object'
    && ['id', 'createdAt', 'updatedAt', 'name', 'email', 'organisation', 'role'].every((k) => typeof l[k as keyof Lead] === 'string');
}

async function keyFrom(passphrase: string, salt: Uint8Array<ArrayBuffer>, iterations: number): Promise<CryptoKey> {
  const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(passphrase), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey(
    { name: 'PBKDF2', hash: 'SHA-256', salt, iterations }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt'],
  );
}

export function b64(bytes: Uint8Array): string {
  let s = '';
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s);
}

export function unb64(text: string): Uint8Array<ArrayBuffer> {
  const s = atob(text);
  const out = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i);
  return out;
}

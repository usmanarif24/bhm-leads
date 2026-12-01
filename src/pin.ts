/* The staff PIN. Set on the tablet the first time the staff screen is opened, and kept only as a
   salted PBKDF2 hash. It keeps visitors out of the list; it is not protection against someone who
   takes the tablet away, so staff export, back up and clear the tablet at the end of each day. */

import { b64, unb64 } from './backup';
import { getSetting, setSetting } from './db';

interface Stored { salt: string; hash: string; iterations: number }

const ITERATIONS = 150_000;

export const PIN_SHAPE = /^\d{4,8}$/;

export async function hasPin(): Promise<boolean> {
  return !!(await getSetting<Stored>('pin'));
}

export async function setPin(pin: string): Promise<void> {
  if (!PIN_SHAPE.test(pin)) throw new Error('A PIN is 4 to 8 digits.');
  const salt = crypto.getRandomValues(new Uint8Array(16));
  await setSetting('pin', { salt: b64(salt), hash: await hashPin(pin, salt, ITERATIONS), iterations: ITERATIONS } satisfies Stored);
}

export async function checkPin(pin: string): Promise<boolean> {
  const stored = await getSetting<Stored>('pin');
  if (!stored) return false;
  const hash = await hashPin(pin, unb64(stored.salt), stored.iterations);
  let diff = hash.length ^ stored.hash.length;
  for (let i = 0; i < Math.min(hash.length, stored.hash.length); i++) diff |= hash.charCodeAt(i) ^ stored.hash.charCodeAt(i);
  return diff === 0;
}

async function hashPin(pin: string, salt: Uint8Array<ArrayBuffer>, iterations: number): Promise<string> {
  const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(pin), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations }, base, 256);
  return b64(new Uint8Array(bits));
}

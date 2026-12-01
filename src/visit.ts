/* What a visitor types, tidied and checked. Kept apart from the page so it can be tested. */

import type { WordKey } from './words';

export interface Typed { name: string; email: string; organisation: string; role: string; consent: boolean }
export type Problems = Partial<Record<keyof Typed, WordKey>>;

export const LIMITS = { name: 120, email: 254, organisation: 160, role: 120 } as const;

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export function tidy(raw: Typed): Typed {
  const line = (s: string, max: number) => s.normalize('NFC').replace(/\s+/g, ' ').trim().slice(0, max);
  return {
    name: line(raw.name, LIMITS.name),
    email: line(raw.email, LIMITS.email).replace(/\s/g, '').toLowerCase(),
    organisation: line(raw.organisation, LIMITS.organisation),
    role: line(raw.role, LIMITS.role),
    consent: raw.consent === true,
  };
}

export function problems(t: Typed): Problems {
  const out: Problems = {};
  if (t.name.length < 2) out.name = 'required';
  if (!t.email) out.email = 'required';
  else if (!EMAIL.test(t.email)) out.email = 'badEmail';
  if (!t.organisation) out.organisation = 'required';
  if (!t.role) out.role = 'required';
  if (!t.consent) out.consent = 'needConsent';
  return out;
}

export function firstName(name: string): string {
  return name.trim().split(/\s+/)[0] ?? '';
}

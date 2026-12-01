/* The export staff open in Excel. UTF-8 with a byte-order mark so Excel shows Arabic correctly,
   Windows line ends, every cell quoted, and cells that Excel would run as a formula made plain. */

import type { Lead, Vip } from './db';

export const VIP_WORDS: Record<Vip, string> = {
  none: 'Not answered',
  declined: 'Declined',
  opened: 'Opened calendar, not booked: follow up',
  requested: 'Wants a meeting, calendar offline: follow up',
  booked: 'Booked',
};

const COLUMNS: [string, (l: Lead) => string][] = [
  ['Registered (Dubai time)', (l) => dubaiTime(l.createdAt)],
  ['Name', (l) => l.name],
  ['Email', (l) => l.email],
  ['Organisation', (l) => l.organisation],
  ['Role', (l) => l.role],
  ['Language', (l) => (l.lang === 'ar' ? 'Arabic' : 'English')],
  ['VIP meeting', (l) => VIP_WORDS[l.vip]],
  ['Booked at (Dubai time)', (l) => (l.bookedAt ? dubaiTime(l.bookedAt) : '')],
  ['Calendly booking', (l) => l.calendlyEvent ?? ''],
  ['Consent', (l) => (l.consent ? 'Yes' : 'No')],
  ['Consent version', (l) => l.consentVersion],
  ['Consent wording', (l) => l.consentText],
  ['Entry ID', (l) => l.id],
  ['Device', (l) => l.device],
];

export function toCsv(leads: Lead[]): string {
  const rows = [COLUMNS.map(([title]) => title), ...leads.map((l) => COLUMNS.map(([, get]) => get(l)))];
  return '﻿' + rows.map((r) => r.map(cell).join(',')).join('\r\n') + '\r\n';
}

function cell(value: string): string {
  const plain = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
  return `"${plain.replace(/"/g, '""')}"`;
}

const DUBAI = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Asia/Dubai', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
});

export function dubaiTime(iso: string): string {
  const p = Object.fromEntries(DUBAI.formatToParts(new Date(iso)).map((x) => [x.type, x.value]));
  return `${p.year}-${p.month}-${p.day} ${p.hour}:${p.minute}`;
}

/* A file name that sorts by time, in Dubai time, without characters Windows refuses. */
export function stampedName(prefix: string, ext: string, now = new Date()): string {
  return `${prefix}-${dubaiTime(now.toISOString()).replace(' ', '_').replace(':', '')}.${ext}`;
}

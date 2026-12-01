/* The VIP booking: Calendly's own page in a frame, filled in from what the visitor typed.
   Calendly takes name, email and custom answers (a1, a2…) from the address; the entry's ID goes in
   utm_content so a booking in Calendly can be matched to its entry. Calendly tells the page about a
   booking with a postMessage ("calendly.event_scheduled") when embed_domain is given. */

import { CONFIG } from './config';
import type { Lead } from './db';

export const CALENDLY_ORIGIN = 'https://calendly.com';

export function bookingUrl(lead: Pick<Lead, 'id' | 'name' | 'email' | 'organisation' | 'role'>, host: string, base: string = CONFIG.calendlyUrl): string {
  const url = new URL(base);
  const q = url.searchParams;
  q.set('embed_domain', host);
  q.set('embed_type', 'Inline');
  q.set('hide_gdpr_banner', '1');
  q.set('primary_color', '18459d'); // BHM Intelligence blue for Calendly's buttons and chosen day (paid plans)
  q.set('month', CONFIG.calendlyMonth);
  q.set('name', lead.name);
  q.set('email', lead.email);
  q.set(CONFIG.calendlyAnswers.organisation, lead.organisation);
  q.set(CONFIG.calendlyAnswers.role, lead.role);
  q.set('utm_source', 'gitex-stand');
  q.set('utm_medium', 'tablet');
  q.set('utm_content', lead.id);
  return url.toString();
}

export type CalendlyNews =
  | { kind: 'booked'; event?: string }
  | { kind: 'activity' } // the visitor is using the calendar: picked a day or a time
  | null;

/* What a message from the frame means, or null when it is not from Calendly. */
export function readCalendlyMessage(origin: string, data: unknown): CalendlyNews {
  if (origin !== CALENDLY_ORIGIN) return null;
  const d = data as { event?: unknown; payload?: { event?: { uri?: unknown } } } | null;
  if (!d || typeof d.event !== 'string' || !d.event.startsWith('calendly.')) return null;
  if (d.event === 'calendly.event_scheduled') {
    const uri = d.payload?.event?.uri;
    return { kind: 'booked', event: typeof uri === 'string' && uri.startsWith('https://') ? uri : undefined };
  }
  return { kind: 'activity' };
}

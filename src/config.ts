/* Everything someone may need to change before the stand opens, in one place. */

export const CONFIG = {
  /* The VIP meeting page on Calendly: https://calendly.com/<account>/<event>, no query.
     Until it is set, the "Book a VIP meeting" step records the wish and staff follow up. */
  calendlyUrl: 'https://calendly.com/bhm-intelligence/vip-meeting-at-gitex-global-2026',

  /* Calendly fills its own custom questions from a1, a2… in the order they appear on the
     event's booking form. Name and email are Calendly's own fields and always filled. */
  calendlyAnswers: { organisation: 'a1', role: 'a2' },

  /* The calendar opens on the GITEX month. */
  calendlyMonth: '2026-12',

  /* How long without a touch before the page clears for the next visitor (milliseconds). */
  idle: {
    form: 60_000,
    thanks: 25_000,
    booking: 180_000, // touches inside Calendly's frame cannot be seen by the page, so this is longer
    booked: 15_000,
    staff: 120_000,
    warning: 10_000, // the "Are you still there?" countdown before clearing
  },

  /* Shown on the staff screen in red when the last export or backup is older than this. */
  backupWarnHours: 2,

  /* Wrong PINs in a row before the PIN pad waits. */
  pinTries: 5,
  pinWaitMs: 30_000,

  /* Raise when the consent wording in words.ts changes, so each entry records which wording it agreed to. */
  consentVersion: '2026-12-01',
} as const;

export function calendlyIsSet(url: string = CONFIG.calendlyUrl): boolean {
  return /^https:\/\/calendly\.com\/[A-Za-z0-9_-]+(\/[A-Za-z0-9_-]+)?$/.test(url) && !url.includes('REPLACE-ME');
}

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { bookingUrl, readCalendlyMessage } from '../src/calendly';
import { calendlyIsSet } from '../src/config';
import { Idle } from '../src/idle';
import { firstName, problems, tidy } from '../src/visit';
import { WORDS } from '../src/words';

describe('what the visitor types', () => {
  it('is tidied', () => {
    expect(tidy({ name: '  Mariam   Al  Hashimi ', email: ' Mariam@Example.AE ', organisation: ' X ', role: ' CFO', consent: true }))
      .toEqual({ name: 'Mariam Al Hashimi', email: 'mariam@example.ae', organisation: 'X', role: 'CFO', consent: true });
  });

  it('must be complete, with a real-looking email and the consent ticked', () => {
    expect(problems(tidy({ name: '', email: 'x@', organisation: '', role: '', consent: false })))
      .toEqual({ name: 'required', email: 'badEmail', organisation: 'required', role: 'required', consent: 'needConsent' });
    expect(problems(tidy({ name: 'مريم', email: 'm@bhm.ae', organisation: 'BHM', role: 'CEO', consent: true }))).toEqual({});
  });

  it('greets by first name', () => {
    expect(firstName('Mariam Al Hashimi')).toBe('Mariam');
    expect(firstName('مريم الهاشمي')).toBe('مريم');
  });

  it('has every word in both languages', () => {
    expect(Object.keys(WORDS.ar).sort()).toEqual(Object.keys(WORDS.en).sort());
    for (const text of Object.values(WORDS.ar)) expect(text.trim()).not.toBe('');
  });
});

describe('the VIP booking', () => {
  const visitor = { id: 'abc-123', name: 'Mariam Al Hashimi', email: 'mariam@example.ae', organisation: 'Example & Co', role: 'CFO' };

  it('opens Calendly filled in from the form', () => {
    const url = new URL(bookingUrl(visitor, 'one.github.io', 'https://calendly.com/someone/vip'));
    expect(url.origin + url.pathname).toBe('https://calendly.com/someone/vip');
    const q = url.searchParams;
    expect(q.get('name')).toBe('Mariam Al Hashimi');
    expect(q.get('email')).toBe('mariam@example.ae');
    expect(q.get('a1')).toBe('Example & Co');
    expect(q.get('a2')).toBe('CFO');
    expect(q.get('utm_content')).toBe('abc-123');
    expect(q.get('embed_domain')).toBe('one.github.io');
    expect(q.get('month')).toBe('2026-12');
    expect(q.get('primary_color')).toBe('18459d');
  });

  it('only believes messages from Calendly', () => {
    const booked = { event: 'calendly.event_scheduled', payload: { event: { uri: 'https://api.calendly.com/scheduled_events/1' } } };
    expect(readCalendlyMessage('https://calendly.com', booked)).toEqual({ kind: 'booked', event: 'https://api.calendly.com/scheduled_events/1' });
    expect(readCalendlyMessage('https://evil.example', booked)).toBeNull();
    expect(readCalendlyMessage('https://calendly.com', { event: 'calendly.date_and_time_selected' })).toEqual({ kind: 'activity' });
    expect(readCalendlyMessage('https://calendly.com', 'hello')).toBeNull();
    expect(readCalendlyMessage('https://calendly.com', { event: 'calendly.event_scheduled', payload: { event: { uri: 'javascript:x' } } }))
      .toEqual({ kind: 'booked', event: undefined });
  });

  it('knows when the Calendly page has not been set', () => {
    expect(calendlyIsSet('https://calendly.com/REPLACE-ME/vip-meeting')).toBe(false);
    expect(calendlyIsSet('https://calendly.com/usman/vip-meeting')).toBe(true);
    expect(calendlyIsSet('https://calendly.com/usman/vip?x=1')).toBe(false);
    expect(calendlyIsSet('http://calendly.com/usman/vip')).toBe(false);
  });
});

describe('clearing for the next visitor', () => {
  let target: EventTarget;
  const hooks = { warn: vi.fn(), calm: vi.fn(), clear: vi.fn() };
  let idle: Idle;

  beforeEach(() => {
    vi.useFakeTimers();
    target = new EventTarget();
    idle = new Idle(target, hooks);
    for (const f of Object.values(hooks)) f.mockClear();
  });
  afterEach(() => { idle.dispose(); vi.useRealTimers(); });

  it('warns, counts down, then clears', () => {
    idle.arm(60_000, 10_000);
    vi.advanceTimersByTime(49_999);
    expect(hooks.warn).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(hooks.warn).toHaveBeenLastCalledWith(10);
    vi.advanceTimersByTime(9_000);
    expect(hooks.warn).toHaveBeenLastCalledWith(1);
    expect(hooks.clear).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1_000);
    expect(hooks.clear).toHaveBeenCalledOnce();
  });

  it('a touch starts the wait again', () => {
    idle.arm(60_000, 10_000);
    vi.advanceTimersByTime(40_000);
    target.dispatchEvent(new Event('pointerdown'));
    vi.advanceTimersByTime(40_000);
    expect(hooks.warn).not.toHaveBeenCalled();
  });

  it('a touch during the warning keeps the visitor where they are', () => {
    idle.arm(60_000, 10_000);
    vi.advanceTimersByTime(55_000);
    target.dispatchEvent(new Event('pointerdown'));
    expect(hooks.calm).toHaveBeenCalledOnce();
    vi.advanceTimersByTime(20_000);
    expect(hooks.clear).not.toHaveBeenCalled();
  });

  it('does nothing while stopped', () => {
    idle.arm(60_000, 10_000);
    idle.stop();
    target.dispatchEvent(new Event('pointerdown'));
    vi.advanceTimersByTime(600_000);
    expect(hooks.clear).not.toHaveBeenCalled();
  });
});

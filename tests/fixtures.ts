import type { Lead } from '../src/db';

export function lead(over: Partial<Lead> = {}): Lead {
  return {
    id: crypto.randomUUID(), createdAt: '2026-11-20T06:00:00.000Z', updatedAt: '2026-11-20T06:00:00.000Z', lang: 'en',
    name: 'Mariam Al Hashimi', email: 'mariam@example.ae', organisation: 'Example Holding', role: 'CFO',
    consent: true, consentVersion: '2026-12-01', consentText: 'I agree', vip: 'none', device: 'tablet-test', ...over,
  };
}

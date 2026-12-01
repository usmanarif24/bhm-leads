import { IDBFactory } from 'fake-indexeddb';
import { beforeEach, describe, expect, it } from 'vitest';
import { addLead, allLeads, closeDb, countLeads, deleteAllLeads, deviceId, getLead, restoreLeads, updateLead } from '../src/db';
import { lead } from './fixtures';

beforeEach(async () => {
  await closeDb();
  globalThis.indexedDB = new IDBFactory(); // a fresh, empty tablet for every test
});

describe('the entries on the tablet', () => {
  it('keeps an entry and gives it back', async () => {
    const l = lead();
    await addLead(l);
    expect(await getLead(l.id)).toEqual(l);
    expect(await countLeads()).toBe(1);
  });

  it('survives the page being opened again', async () => {
    const l = lead();
    await addLead(l);
    await closeDb(); // as when the page closes; the same storage underneath
    expect(await getLead(l.id)).toEqual(l);
  });

  it('refuses the same entry twice rather than overwrite it', async () => {
    const l = lead();
    await addLead(l);
    await expect(addLead({ ...l, name: 'Someone else' })).rejects.toBeTruthy();
    expect((await getLead(l.id))?.name).toBe('Mariam Al Hashimi');
  });

  it('records the VIP answer and when it changed', async () => {
    const l = lead();
    await addLead(l);
    const saved = await updateLead(l.id, { vip: 'booked', calendlyEvent: 'https://api.calendly.com/scheduled_events/x' });
    expect(saved.vip).toBe('booked');
    expect(saved.updatedAt > l.updatedAt).toBe(true);
    expect((await getLead(l.id))?.vip).toBe('booked');
  });

  it('says so when the entry to change is not there', async () => {
    await expect(updateLead('missing', { vip: 'declined' })).rejects.toBeTruthy();
  });

  it('lists the newest first', async () => {
    await addLead(lead({ id: 'a', createdAt: '2026-12-08T06:00:00Z' }));
    await addLead(lead({ id: 'b', createdAt: '2026-12-09T06:00:00Z' }));
    expect((await allLeads()).map((l) => l.id)).toEqual(['b', 'a']);
  });

  it('deletes them all', async () => {
    await addLead(lead());
    await deleteAllLeads();
    expect(await countLeads()).toBe(0);
  });

  it('restores a backup without losing newer answers on the tablet', async () => {
    const here = lead({ id: 'same', vip: 'booked', updatedAt: '2026-12-09T00:00:00Z' });
    await addLead(here);
    const result = await restoreLeads([
      lead({ id: 'same', vip: 'none', updatedAt: '2026-12-08T00:00:00Z' }), // older copy: kept as on the tablet
      lead({ id: 'new' }),
    ]);
    expect(result).toEqual({ added: 1, updated: 0 });
    expect((await getLead('same'))?.vip).toBe('booked');
    expect(await countLeads()).toBe(2);
  });

  it('names the tablet once and keeps the name', async () => {
    const first = await deviceId();
    expect(first).toMatch(/^tablet-[0-9a-f]{8}$/);
    expect(await deviceId()).toBe(first);
  });
});

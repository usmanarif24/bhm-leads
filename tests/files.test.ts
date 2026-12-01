import { IDBFactory } from 'fake-indexeddb';
import { beforeEach, describe, expect, it } from 'vitest';
import { BackupError, isEncrypted, makeBackup, readBackup } from '../src/backup';
import { dubaiTime, stampedName, toCsv } from '../src/csv';
import { closeDb } from '../src/db';
import { checkPin, hasPin, setPin } from '../src/pin';
import { lead } from './fixtures';

describe('the CSV export', () => {
  it('opens in Excel with Arabic intact', () => {
    const csv = toCsv([lead({ name: 'مريم الهاشمي', lang: 'ar' })]);
    expect(csv.startsWith('﻿"Registered (Dubai time)"')).toBe(true);
    expect(csv).toContain('"مريم الهاشمي"');
    expect(csv).toContain('"Arabic"');
    expect(csv.split('\r\n')).toHaveLength(3); // heading, one entry, final line end
  });

  it('keeps commas, quotes and line breaks inside their cell', () => {
    const csv = toCsv([lead({ organisation: 'Smith, Jones & "Partners"\nLLC' })]);
    expect(csv).toContain('"Smith, Jones & ""Partners""\nLLC"');
  });

  it('never lets a cell run as a formula', () => {
    const csv = toCsv([lead({ name: '=HYPERLINK("http://x")', role: '+971 CEO', organisation: '@corp' })]);
    expect(csv).toContain(`"'=HYPERLINK(""http://x"")"`);
    expect(csv).toContain(`"'+971 CEO"`);
    expect(csv).toContain(`"'@corp"`);
  });

  it('shows times in Dubai time', () => {
    expect(dubaiTime('2026-12-08T05:30:00Z')).toBe('2026-12-08 09:30');
    expect(dubaiTime('2026-12-08T20:15:00Z')).toBe('2026-12-09 00:15');
    expect(stampedName('bhm-leads', 'csv', new Date('2026-12-08T05:30:00Z'))).toBe('bhm-leads-2026-12-08_0930.csv');
  });
});

describe('the backup file', () => {
  const leads = [lead(), lead({ name: 'مريم', vip: 'booked' })];

  it('reads back what it wrote', async () => {
    const text = await makeBackup(leads, 'tablet-1');
    expect(isEncrypted(text)).toBe(false);
    expect(await readBackup(text)).toEqual(leads);
  });

  it('with a passphrase, hides the entries and reads them back only with it', async () => {
    const text = await makeBackup(leads, 'tablet-1', 'gitex stand 2026');
    expect(isEncrypted(text)).toBe(true);
    expect(text).not.toContain('mariam@example.ae');
    expect(text).not.toContain('مريم');
    expect(await readBackup(text, 'gitex stand 2026')).toEqual(leads);
    await expect(readBackup(text, 'wrong')).rejects.toBeInstanceOf(BackupError);
    await expect(readBackup(text)).rejects.toThrow('passphrase');
  });

  it('refuses a file that is not one of its backups', async () => {
    await expect(readBackup('not json')).rejects.toBeInstanceOf(BackupError);
    await expect(readBackup('{"format":"other"}')).rejects.toBeInstanceOf(BackupError);
    await expect(readBackup(JSON.stringify({ format: 'bhm-leads-backup', version: 1, encrypted: false, leads: [{ id: 1 }] })))
      .rejects.toThrow('damaged');
  });
});

describe('the staff PIN', () => {
  beforeEach(async () => {
    await closeDb();
    globalThis.indexedDB = new IDBFactory();
  });

  it('is set once, then only the same PIN opens', async () => {
    expect(await hasPin()).toBe(false);
    expect(await checkPin('1234')).toBe(false);
    await setPin('482916');
    expect(await hasPin()).toBe(true);
    expect(await checkPin('482916')).toBe(true);
    expect(await checkPin('482917')).toBe(false);
    expect(await checkPin('')).toBe(false);
  });

  it('is 4 to 8 digits', async () => {
    await expect(setPin('123')).rejects.toThrow();
    await expect(setPin('12a4')).rejects.toThrow();
    await expect(setPin('123456789')).rejects.toThrow();
  });
});

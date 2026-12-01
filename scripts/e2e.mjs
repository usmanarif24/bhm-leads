// The whole page in Edge, as on the Surface: build first (npm run build), then npm run e2e.
// Screenshots go to e2e-out/ (git-ignored). Uses only made-up visitors.
import assert from 'node:assert/strict';
import { mkdirSync, readFileSync } from 'node:fs';
import { chromium } from 'playwright-core';
import { preview } from 'vite';

const OUT = 'e2e-out';
mkdirSync(OUT, { recursive: true });

const server = await preview({ preview: { host: '127.0.0.1', port: 4173, strictPort: true }, logLevel: 'warn' });
const URL = 'http://127.0.0.1:4173/';
const browser = await chromium.launch({ channel: 'msedge' });
const problems = [];

async function fresh(options = {}) {
  const context = await browser.newContext({ viewport: { width: 1368, height: 912 }, acceptDownloads: true, hasTouch: true, ...options });
  // Downloads instead of Edge's "Save as" window, which a test cannot click.
  await context.addInitScript(() => { delete window.showSaveFilePicker; });
  const page = await context.newPage();
  page.on('console', (m) => { if (m.type() === 'error') problems.push(m.text()); });
  page.on('pageerror', (e) => problems.push(String(e)));
  return { context, page };
}

async function fill(page, who) {
  await page.fill('#f-name', who.name);
  await page.fill('#f-email', who.email);
  await page.fill('#f-organisation', who.organisation);
  await page.fill('#f-role', who.role);
  if (who.consent !== false) await page.check('#f-consent');
}

async function holdLogo(page) {
  const box = await page.locator('.logo-btn').boundingBox();
  await page.mouse.move(box.x + 20, box.y + 20);
  await page.mouse.down();
  await page.waitForTimeout(2700);
  await page.mouse.up();
}

async function pin(page, digits) {
  for (const d of digits) await page.click(`[data-pin="${d}"]`);
  await page.click('[data-pin="ok"]');
}

try {
  const { context, page } = await fresh();
  await page.goto(URL);
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.reload(); // now the offline copy serves the page
  assert.ok(await page.evaluate(() => !!navigator.serviceWorker.controller), 'the offline copy is in charge');
  await page.screenshot({ path: `${OUT}/1-form-en.png` });

  // Nothing filled in: every problem shown, nothing saved.
  await page.click('button[type=submit]');
  assert.equal(await page.textContent('#e-email'), 'Please fill this in');
  assert.equal(await page.textContent('#e-consent'), 'Please tick the box to continue');
  await page.fill('#f-email', 'not-an-email');
  await page.click('button[type=submit]');
  assert.equal(await page.textContent('#e-email'), 'Please enter a valid email address');
  await page.screenshot({ path: `${OUT}/2-form-problems.png` });

  // An English visitor who does not want a meeting.
  await fill(page, { name: 'Test Visitor One', email: 'one@example.com', organisation: 'Example, "Quoted" LLC', role: 'Head of Strategy' });
  await page.click('button[type=submit]');
  await page.waitForSelector('.stage-thanks');
  assert.equal(await page.textContent('h1'), 'Thank you, Test');
  await page.screenshot({ path: `${OUT}/3-thanks-en.png` });
  await page.click('[data-act=vip-no]');
  await page.waitForSelector('.stage-form');
  assert.equal(await page.inputValue('#f-name'), '', 'the form is empty for the next visitor');

  // An Arabic visitor who wants a meeting: the page turns right to left; the words typed so far stay.
  await page.fill('#f-name', 'زائر تجريبي');
  await page.click('[data-act=lang]');
  assert.equal(await page.getAttribute('html', 'dir'), 'rtl');
  assert.equal(await page.inputValue('#f-name'), 'زائر تجريبي');
  assert.equal(await page.textContent('h1'), 'مرحباً بكم في BHM Intelligence');
  await page.screenshot({ path: `${OUT}/4-form-ar.png` });
  await fill(page, { name: 'زائر تجريبي', email: 'two@example.com', organisation: 'مؤسسة تجريبية', role: 'مدير' });
  await page.click('button[type=submit]');
  await page.waitForSelector('.stage-thanks');
  assert.equal(await page.textContent('h1'), 'شكراً لك، زائر');
  await page.screenshot({ path: `${OUT}/5-thanks-ar.png` });
  await page.click('[data-act=vip-yes]');
  // Online: Calendly's booking page opens inside the page and answers it. Nothing is booked.
  await page.waitForSelector('.stage-booking');
  await page.waitForSelector('.frame.ready', { timeout: 20_000 });
  await page.screenshot({ path: `${OUT}/6-vip-booking.png` });
  await page.click('[data-act=finish]');
  await page.waitForSelector('.stage-form');
  assert.equal(await page.getAttribute('html', 'dir'), 'ltr', 'the next visitor starts in English');

  // No internet at all, and the page reloaded: it still opens and still saves.
  await context.setOffline(true);
  await page.reload();
  await page.waitForSelector('.stage-form');
  await fill(page, { name: '=Formula Visitor', email: 'three@example.com', organisation: 'Offline Co', role: 'CTO' });
  await page.click('button[type=submit]');
  await page.waitForSelector('.stage-thanks');
  await page.click('[data-act=vip-yes]');
  await page.waitForSelector('.stage-offline');
  await page.click('[data-act=finish]');

  // The staff screen: hold the logo, choose a PIN, see the three entries.
  await holdLogo(page);
  await page.waitForSelector('.stage-pin');
  await page.waitForFunction(() => document.querySelector('.stage-pin h1')?.textContent === 'Choose a staff PIN');
  await pin(page, '2468');
  await page.waitForFunction(() => document.querySelector('.stage-pin h1')?.textContent === 'Enter the same PIN again');
  await pin(page, '2468');
  await page.waitForSelector('.stage-staff table');
  assert.equal(await page.locator('tbody tr').count(), 3);
  assert.match(await page.textContent('.saved'), /Never saved off the tablet/);
  await page.screenshot({ path: `${OUT}/7-staff.png` });

  const [download] = await Promise.all([page.waitForEvent('download'), page.click('[data-staff=csv]')]);
  const csv = readFileSync(await download.path(), 'utf8');
  assert.ok(csv.startsWith('﻿'), 'Excel reads it as UTF-8');
  assert.match(csv, /"زائر تجريبي"/);
  assert.match(csv, /"Example, ""Quoted"" LLC"/);
  assert.match(csv, /"'=Formula Visitor"/);
  assert.match(csv, /Wants a meeting, calendar offline: follow up/);
  assert.match(csv, /"Declined"/);
  assert.match(csv, /Opened calendar, not booked: follow up/);
  await page.waitForFunction(() => /Last saved off the tablet/.test(document.querySelector('.saved')?.textContent ?? ''));

  // An encrypted backup, then lock: the PIN is needed again.
  await page.fill('#passphrase', 'stand-test-passphrase');
  const [backup] = await Promise.all([page.waitForEvent('download'), page.click('[data-staff=backup]')]);
  const sealed = readFileSync(await backup.path(), 'utf8');
  assert.ok(!sealed.includes('one@example.com'), 'the backup hides the entries');
  await page.click('[data-staff=lock]');
  await page.waitForSelector('.stage-form');
  await holdLogo(page);
  await page.waitForSelector('.stage-pin');
  await pin(page, '1111');
  await page.waitForFunction(() => document.querySelector('.stage-pin .lede')?.textContent === 'Wrong PIN.');
  await context.close();

  // The entries are still there after the browser is closed and opened again is shown by the
  // reload above; here, the page clears itself when a visitor walks away mid-form.
  const second = await fresh();
  await second.page.clock.install();
  await second.page.goto(URL);
  await second.page.fill('#f-name', 'Walked Away');
  await second.page.clock.runFor(50_500);
  await second.page.waitForSelector('.still:not([hidden])');
  await second.page.screenshot({ path: `${OUT}/8-still-there.png` });
  await second.page.clock.runFor(11_000);
  await second.page.waitForSelector('.still[hidden]', { state: 'attached' });
  assert.equal(await second.page.inputValue('#f-name'), '', 'the half-filled form was cleared');
  await second.context.close();

  // A phone-sized window still fits (the tablet may be turned to portrait).
  const narrow = await fresh({ viewport: { width: 820, height: 1180 } });
  await narrow.page.goto(URL);
  await narrow.page.screenshot({ path: `${OUT}/9-portrait.png` });
  assert.ok(await narrow.page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), 'no sideways scroll');
  await narrow.context.close();

  const real = problems.filter((p) => !/Failed to load resource/.test(p));
  assert.deepEqual(real, [], 'no errors in the page');
  console.log('e2e: all good. Screenshots in e2e-out/');
} finally {
  await browser.close();
  await server.close();
}

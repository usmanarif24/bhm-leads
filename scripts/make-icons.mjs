// Draws the app icons (public/icon.svg, icon-192.png, icon-512.png) from the logo's two arrows on navy.
// Run once after a logo change: npm run icons. Uses the Edge installed on Windows to rasterise the SVG.
import { readFileSync, writeFileSync } from 'node:fs';
import { chromium } from 'playwright-core';

const src = readFileSync(new URL('../src/brand-paths.ts', import.meta.url), 'utf8');
const path = (key) => src.match(new RegExp(`"${key}": "([^"]+)"`))[1];

// The arrows sit in x 210–327, y 452–587; the square keeps them inside the maskable safe zone.
const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="156 407 225 225">
<rect x="156" y="407" width="225" height="225" fill="#0B0F3B"/>
<path fill="#FFFFFF" d="${path('arrow1')}"/>
<path fill="#70D44B" d="${path('arrow2')}"/>
</svg>
`;
writeFileSync(new URL('../public/icon.svg', import.meta.url), svg);

const browser = await chromium.launch({ channel: 'msedge' });
const page = await browser.newPage();
for (const size of [192, 512]) {
  await page.setViewportSize({ width: size, height: size });
  await page.setContent(`<html><body style="margin:0">${svg.replace('<svg ', `<svg width="${size}" height="${size}" `)}</body></html>`);
  await page.screenshot({ path: new URL(`../public/icon-${size}.png`, import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1') });
}
await browser.close();
console.log('icons written to public/');

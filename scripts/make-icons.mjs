// Draws the app icons (public/icon.svg, icon-192.png, icon-512.png) from the logo's two arrows on navy.
// Run after a logo change: npm run icons. Uses the Edge installed on Windows to rasterise the SVG.
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

const src = readFileSync(new URL('../src/brand-paths.ts', import.meta.url), 'utf8');
const field = (key) => src.match(new RegExp(`${key}: "([^"]+)"`))[1];
const box = Object.fromEntries([...src.match(/arrowsBox: \{([^}]+)\}/)[1].matchAll(/(\w+): ([\d.]+)/g)].map((m) => [m[1], +m[2]]));

// A square around the arrows, with room for the maskable safe zone (the arrows fill about 60% of it).
const side = Math.max(box.w, box.h) / 0.6;
const x = box.x + box.w / 2 - side / 2;
const y = box.y + box.h / 2 - side / 2;
const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${x.toFixed(2)} ${y.toFixed(2)} ${side.toFixed(2)} ${side.toFixed(2)}">
<rect x="${x.toFixed(2)}" y="${y.toFixed(2)}" width="${side.toFixed(2)}" height="${side.toFixed(2)}" fill="#0B0F3B"/>
<path fill="#FFFFFF" d="${field('arrow1')}"/>
<path fill="${field('green')}" d="${field('arrow2')}"/>
</svg>
`;
writeFileSync(new URL('../public/icon.svg', import.meta.url), svg);

const browser = await chromium.launch({ channel: 'msedge' });
const page = await browser.newPage();
for (const size of [192, 512]) {
  await page.setViewportSize({ width: size, height: size });
  await page.setContent(`<html><body style="margin:0">${svg.replace('<svg ', `<svg width="${size}" height="${size}" `)}</body></html>`);
  await page.screenshot({ path: fileURLToPath(new URL(`../public/icon-${size}.png`, import.meta.url)) });
}
await browser.close();
console.log('icons written to public/');

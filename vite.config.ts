/// <reference types="vitest/config" />
import { createHash } from 'node:crypto';
import { readdirSync } from 'node:fs';
import { defineConfig, type Plugin } from 'vite';

/* The offline worker. After the build, it lists every file the page needs (scripts, styles, fonts,
   icons) and writes `sw.js`, which keeps them on the tablet. A new build has a new list and a new
   version, so the tablet picks it up the next time it is online, and applies it at the next idle reset. */
function offlineWorker(): Plugin {
  return {
    name: 'bhm-offline-worker',
    apply: 'build',
    enforce: 'post',
    generateBundle(_options, bundle) {
      const built = Object.keys(bundle).filter((f) => !f.endsWith('.map') && f !== 'sw.js');
      const fromPublic = readdirSync('public').filter((f) => !f.startsWith('.'));
      const files = ['./', ...new Set([...built, ...fromPublic])].sort();
      const hash = createHash('sha256');
      for (const name of files) {
        hash.update(name);
        const item = bundle[name];
        if (item?.type === 'asset') hash.update(typeof item.source === 'string' ? item.source : Buffer.from(item.source));
      }
      const version = hash.digest('hex').slice(0, 12);
      this.emitFile({ type: 'asset', fileName: 'sw.js', source: workerSource(files, version) });
    },
  };
}

function workerSource(files: string[], version: string): string {
  return `/* Written by the build (vite.config.ts). Keeps the page on the tablet so it runs without internet.
   Visitors' entries are not here: they are in IndexedDB, which this worker never touches. */
const CACHE = 'bhm-leads-${version}';
const FILES = ${JSON.stringify(files)};

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(FILES)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith('bhm-leads-') && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET' || new URL(request.url).origin !== self.location.origin) return;
  event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const lookup = request.mode === 'navigate' ? './' : request;
    const hit = await cache.match(lookup, { ignoreSearch: true, ignoreVary: true });
    if (hit) return hit;
    return fetch(request);
  })());
});
`;
}

/* The built page may only load its own files and frame Calendly: the browser itself refuses any other
   address, so visitors' details cannot be sent anywhere else by mistake. (Build only: the dev server
   needs inline scripts for live reload.) */
const POLICY = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self'",
  "font-src 'self'",
  "img-src 'self' data:",
  "connect-src 'self'",
  "worker-src 'self'",
  "manifest-src 'self'",
  'frame-src https://calendly.com',
  "object-src 'none'",
  "base-uri 'none'",
  "form-action 'none'",
].join('; ');

function contentPolicy(): Plugin {
  return {
    name: 'bhm-content-policy',
    apply: 'build',
    transformIndexHtml: () => [{ tag: 'meta', attrs: { 'http-equiv': 'Content-Security-Policy', content: POLICY }, injectTo: 'head-prepend' }],
  };
}

export default defineConfig({
  // Relative paths: the same build runs from GitHub Pages (/bhm-leads/), a local preview or a folder.
  base: './',
  plugins: [contentPolicy(), offlineWorker()],
  build: { target: 'es2022', assetsInlineLimit: 0 },
  test: {
    environment: 'node',
    setupFiles: ['tests/setup.ts'],
    include: ['tests/**/*.test.ts'],
  },
});

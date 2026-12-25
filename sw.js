'use strict';

const base = self.registration.scope;
const prefix = 'dyshi:' + base + ':';
const version = prefix + 'v20';
const assets = [
  './', './style.css?v=20', './app.js?v=20', './controls.js?v=20', './guided.js?v=20',
  './breath.wav', './ambient.wav', './cues.wav', './orb.webp?v=20', './manifest.webmanifest',
  './icon-32.png', './icon-180.png', './icon-192.png', './icon-512.png', './icon-maskable-512.png'
].map(path => new URL(path, base).href);

function shellResponse(response, url) {
  if (!response.ok || response.redirected || response.type === 'opaque') return false;
  url = new URL(url).pathname;
  const mime = response.headers.get('Content-Type') || '';
  if (url.endsWith('.js')) return /javascript|ecmascript/i.test(mime);
  if (url.endsWith('.wav')) return /audio\/(?:x-)?(?:wave?|vnd\.wave)|application\/octet-stream/i.test(mime);
  if (url.endsWith('.css')) return /text\/css/i.test(mime);
  if (url.endsWith('.webmanifest')) return /json|manifest/i.test(mime);
  if (url.endsWith('.png') || url.endsWith('.webp')) return /image\//i.test(mime);
  return /text\/html/i.test(mime);
}

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(version);
    await Promise.all(assets.map(async url => {
      const response = await fetch(url, {credentials:'same-origin', cache:'reload'});
      // A private host can redirect to login. Never treat a login page as app content.
      if (!shellResponse(response, url)) throw Error('Unavailable asset: ' + new URL(url).pathname);
      if (url === base && !(await response.clone().text()).includes('<h1 id="greeting">ДЫШИ</h1>')) {
        throw Error('Unexpected app document');
      }
      await cache.put(url, response);
    }));
    await self.skipWaiting();
  })());
});
self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    for (const key of await caches.keys()) {
      if (key.startsWith(prefix) && key !== version) await caches.delete(key);
    }
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', event => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  // Client-only fragments point to the same cached document.
  url.hash = '';
  const key = url.href === new URL('index.html', base).href ? base : url.href;
  if (!assets.includes(key)) return;
  // Network first preserves hosting access checks. Only a failed connection
  // falls back to this installation's static files, never an HTTP auth error.
  event.respondWith((async () => {
    try {
      return key === base ? await fetch(req, {cache:'no-cache'}) : await fetch(req);
    } catch (err) {
      const cached = await (await caches.open(version)).match(key);
      if (cached) return cached;
      throw err;
    }
  })());
});

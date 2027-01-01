/*
 * Keeps the app itself (not rooms or results) so it opens without a connection.
 * Pages come from the network first; hashed files never change, so their copy is used.
 */
const PAGES = 'wanger-pages-1';
const FILES = 'wanger-files-1';
const MAX_FILES = 200;

self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      const res = await fetch('/', { cache: 'no-cache' });
      if (!res.ok) throw new Error('shell unavailable');
      const html = await res.clone().text();
      await (await caches.open(PAGES)).put('/', res);
      const files = new Set(html.match(/\/assets\/[^"]+/g) || []);
      await (await caches.open(FILES)).addAll([...files, '/boot.js', '/icon.svg']);
      await self.skipWaiting();
    })(),
  );
});
self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      for (const name of await caches.keys())
        if (name.startsWith('wanger-') && name !== PAGES && name !== FILES) await caches.delete(name);
      await self.clients.claim();
    })(),
  );
});
async function keep(name, key, response) {
  const cache = await caches.open(name);
  await cache.put(key, response);
  if (name !== FILES) return;
  // Files of older releases fall out, oldest first.
  const keys = await cache.keys();
  for (const old of keys.slice(0, Math.max(0, keys.length - MAX_FILES))) await cache.delete(old);
}
self.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== self.location.origin || url.pathname.startsWith('/api/')) return;
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request).then(
        (res) => {
          // Every page is the same file apart from its preview text, so one copy serves all of them.
          if (res.ok && (res.headers.get('content-type') || '').includes('text/html'))
            event.waitUntil(keep(PAGES, '/', res.clone()));
          return res;
        },
        async () => (await caches.match('/', { cacheName: PAGES })) || Response.error(),
      ),
    );
    return;
  }
  const hashed = url.pathname.startsWith('/assets/');
  if (!hashed && url.pathname !== '/boot.js' && url.pathname !== '/icon.svg') return;
  event.respondWith(
    (async () => {
      const saved = await caches.match(request, { cacheName: FILES });
      if (hashed && saved) return saved;
      try {
        const res = await fetch(request);
        if (res.ok) event.waitUntil(keep(FILES, request, res.clone()));
        return res;
      } catch {
        return saved || Response.error();
      }
    })(),
  );
});

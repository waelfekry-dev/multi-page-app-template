// Service worker: شبكة أولاً (عشان أي نسخة جديدة تظهر فورًا)، وكاش للطوارئ بس.
// بيستبدل نفسه على طول (skipWaiting + clientsClaim) عشان مفيش نسخة قديمة تعيش.
const BUILD = '0649442';
const CACHE = `store-${BUILD}`;

self.addEventListener('install', () => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter((key) => key !== CACHE).map((key) => caches.delete(key)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;
  let url;
  try { url = new URL(request.url); } catch (error) { return; }
  if (url.origin !== self.location.origin) return;
  event.respondWith((async () => {
    try {
      const fresh = await fetch(request, { cache: 'no-store' });
      if (fresh && fresh.ok) {
        const copy = fresh.clone();
        const cache = await caches.open(CACHE);
        cache.put(request, copy).catch(() => {});
        return fresh;
      }
      throw new Error('bad response');
    } catch (error) {
      const cached = await caches.match(request);
      if (cached) return cached;
      return new Response('', { status: 504, statusText: 'offline' });
    }
  })());
});

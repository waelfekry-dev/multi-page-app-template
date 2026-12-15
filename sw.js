// Service worker: الكود (HTML/JS/CSS/JSON) بيتجاب من الشبكة دايمًا — ممنوع نسخة قديمة تعيش.
// الكاش للصور بس، وللطوارئ لما النت يقطع.
const BUILD = 'catalog-2';
const CACHE = `store-${BUILD}`;
const CODE = /\.(html|js|mjs|css|json|webmanifest)$/i;

self.addEventListener('install', () => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    // امسح كل كاش قديم بأي اسم، واستلم الصفحات المفتوحة على طول.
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

  // الكود: شبكة فقط. لو النت قطع، بنرد خطأ صريح بدل ما نخدم نسخة قديمة.
  if (CODE.test(url.pathname)) {
    event.respondWith(fetch(request, { cache: 'no-store' }).catch(() => new Response('', { status: 504, statusText: 'offline' })));
    return;
  }

  // الصور وباقي الملفات: كاش مع تحديث في الخلفية.
  event.respondWith((async () => {
    try {
      const fresh = await fetch(request);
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

// Service worker: بيحمي التطبيق من الشاشة السوداء.
// - التنقل بين الصفحات: شبكة أولاً، ولو النت قطع بنخدم آخر نسخة محفوظة، ولو مفيش بنرد صفحة عربية فيها زرار إعادة محاولة.
// - ملفات الكود: شبكة أولاً مع كاش احتياطي (عشان أول فتح في WebView ما يبقش فاضي).
// - الصور: كاش مع تحديث في الخلفية.
const BUILD = 'safe-3';
const CACHE = `store-${BUILD}`;
const OFFLINE_HTML = `<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1"><title>تعذر التحميل</title>
<style>body{font-family:system-ui,"Noto Sans Arabic",sans-serif;background:#eef2fb;color:#12204a;display:grid;place-items:center;min-height:100vh;margin:0;padding:24px;text-align:center}
.card{background:#fff;border-radius:18px;padding:24px;box-shadow:0 8px 20px rgba(18,32,74,.1);max-width:420px}
h1{font-size:19px;margin:0 0 8px}p{color:#6b7a99;margin:0 0 16px;font-size:14px}
a{display:inline-block;background:linear-gradient(135deg,#ffd36a,#f0a92c);color:#3a2600;font-weight:800;text-decoration:none;padding:12px 22px;border-radius:14px}</style>
</head><body><div class="card"><h1>تعذر تحميل المتجر</h1>
<p>اتأكد من اتصال النت وحاول تاني.</p><a href="./index.html">إعادة المحاولة</a></div></body></html>`;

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

async function fromCache(request, fallbackUrl) {
  const cache = await caches.open(CACHE);
  const hit = await cache.match(request);
  if (hit) return hit;
  if (fallbackUrl) {
    const page = await cache.match(fallbackUrl);
    if (page) return page;
  }
  return null;
}

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;
  let url;
  try { url = new URL(request.url); } catch (error) { return; }
  if (url.origin !== self.location.origin) return;

  const isPage = request.mode === 'navigate' || /\.html$/i.test(url.pathname) || url.pathname.endsWith('/');
  if (isPage) {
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
        const cached = await fromCache(request, './index.html');
        if (cached) return cached;
        return new Response(OFFLINE_HTML, { status: 200, headers: { 'Content-Type': 'text/html; charset=utf-8' } });
      }
    })());
    return;
  }

  if (/\.(js|mjs|css|json|webmanifest)$/i.test(url.pathname)) {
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
        const cached = await fromCache(request);
        if (cached) return cached;
        return new Response('', { status: 503, statusText: 'offline' });
      }
    })());
    return;
  }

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
      const cached = await fromCache(request);
      if (cached) return cached;
      return new Response('', { status: 503, statusText: 'offline' });
    }
  })());
});

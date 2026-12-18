// Service worker: التطبيق بيفتح ويشتغل من غير نت.
// - عند التثبيت: بينزّل كل صفحات التطبيق وملفاته في الكاش (قائمة من assets/sw-manifest.json).
// - التنقل بين الصفحات: النسخة المحفوظة فوراً، والتحديث في الخلفية.
// - الصور: كاش مع تحديث في الخلفية.
// - مفيش نسخة محفوظة للصفحة: صفحة عربية فيها زرار إعادة محاولة.
const BUILD = 'v2.0.72-79';
const CACHE = `store-${BUILD}`;
const MANIFEST_URL = './assets/sw-manifest.json';
const CORE = ['./', './index.html', './assets/css/app.css', './assets/js/app.js', './assets/favicon.svg'];
// صور الأصناف: كاش-أولًا بحد أقصى للحجم، والخطوط: كاش-أولًا عشان المتجر يفتح بنفس الشكل بدون نت.
const IMG_CACHE = 'store-img-v1';
const FONT_CACHE = 'store-fonts-v1';
const MAX_IMAGES = 80;
const KEEP_CACHES = new Set([CACHE, IMG_CACHE, FONT_CACHE]);
const FONT_HOSTS = /(^|\.)(fonts\.googleapis\.com|fonts\.gstatic\.com)$/i;
const OFFLINE_HTML = `<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1"><title>تعذر التحميل</title>
<style>body{font-family:system-ui,"Noto Sans Arabic",sans-serif;background:#eef2fb;color:#12204a;display:grid;place-items:center;min-height:100vh;margin:0;padding:24px;text-align:center}
.card{background:#fff;border-radius:18px;padding:24px;box-shadow:0 8px 20px rgba(18,32,74,.1);max-width:420px}
h1{font-size:19px;margin:0 0 8px}p{color:#6b7a99;margin:0 0 16px;font-size:14px}
a{display:inline-block;background:linear-gradient(135deg,#ffd36a,#f0a92c);color:#3a2600;font-weight:800;text-decoration:none;padding:12px 22px;border-radius:14px}</style>
</head><body><div class="card"><h1>تعذر تحميل المتجر</h1>
<p>اتأكد من اتصال النت وحاول تاني.</p><a href="./index.html">إعادة المحاولة</a></div></body></html>`;

function offlineResponse() {
  return new Response(OFFLINE_HTML, { status: 200, headers: { 'Content-Type': 'text/html; charset=utf-8' } });
}

// كل ملفات التطبيق من قائمة البناء. لو القائمة مش متاحة بنستخدم الأساسيات.
async function shellFiles() {
  try {
    const response = await fetch(MANIFEST_URL, { cache: 'no-store' });
    if (response && response.ok) {
      const data = await response.json();
      const files = Array.isArray(data && data.files) ? data.files : [];
      if (files.length) return files.map((file) => `./${String(file).replace(/^\.?\//, '')}`);
    }
  } catch (error) { /* الكاش بيشتغل بالأساسيات */ }
  return CORE;
}

async function precache() {
  const cache = await caches.open(CACHE);
  const files = await shellFiles();
  // ملف واحد فاشل ما يوقفش التثبيت: الباقي بيتحفظ والملف بيتجاب أول ما النت يشتغل.
  await Promise.all(files.map(async (file) => {
    try {
      const response = await fetch(file, { cache: 'no-store' });
      if (response && response.ok) await cache.put(file, response);
    } catch (error) { /* الملف بيتحمل بعدين */ }
  }));
  return files.length;
}

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    await precache();
    await self.skipWaiting();
  })());
});

// التحديث من زرار «تحديث»: الـSW الجديد بيشتغل على طول بدل ما يستنى كل التبويبات تقفل.
self.addEventListener('message', (event) => {
  const data = event.data || {};
  if (data && (data.type === 'SKIP_WAITING' || data.type === 'skipWaiting')) {
    self.skipWaiting();
  }
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter((key) => !KEEP_CACHES.has(key)).map((key) => caches.delete(key)));
    await self.clients.claim();
    // لو التثبيت كان من غير نت، بنكمّل التحميل هنا.
    precache().catch(() => {});
  })());
});

// حد أقصى لعدد الملفات في الكاش: الأقدم بيتشال الأول (LRU بالترتيب).
async function trimCache(name, maxEntries) {
  try {
    const cache = await caches.open(name);
    const keys = await cache.keys();
    const extra = keys.length - maxEntries;
    for (let i = 0; i < extra; i += 1) await cache.delete(keys[i]);
  } catch (error) { /* التقليم اختياري */ }
}

// كاش-أولًا: الصورة المحفوظة بتتعرض فورًا (بدون نت)، وغير المحفوظة بتتجاب وتتحفظ.
async function cacheFirstPut(request, cacheName, maxEntries) {
  const cache = await caches.open(cacheName);
  const hit = await cache.match(request);
  if (hit) return hit;
  try {
    const response = await fetch(request);
    if (response && (response.ok || response.type === 'opaque')) {
      try { await cache.put(request, response.clone()); } catch (error) { /* الكاش مليان */ }
      if (maxEntries) trimCache(cacheName, maxEntries);
    }
    return response;
  } catch (error) {
    return null;
  }
}

async function cached(request, fallbackUrl) {
  const cache = await caches.open(CACHE);
  const hit = await cache.match(request, { ignoreSearch: true });
  if (hit) return hit;
  if (fallbackUrl) {
    const page = await cache.match(fallbackUrl, { ignoreSearch: true });
    if (page) return page;
  }
  return null;
}

async function putCopy(request, response) {
  try {
    const cache = await caches.open(CACHE);
    await cache.put(request, response.clone());
  } catch (error) { /* الكاش اختياري */ }
}

// النسخة المحفوظة فوراً + تحديث في الخلفية (يفتح بسرعة، وبيتجدد لوحده).
// شبكة أولًا بحد زمني: بنجيب أحدث نسخة من النت، ولو النت بطيء/فاصل بنعرض الكاش.
// السبب: الملفات من غير بصمة في الاسم، فلما ننشر إصلاح الكاش القديم كان بيفضل يخدم
// نسخة قديمة لفتحة كاملة، واللي شافه المالك إن المتجر «مش بياخد التغيير».
const NETWORK_FIRST_MS = 4000;

async function networkFirst(event, request, fallbackUrl) {
  // no-store: نتخطى كاش المتصفح (GitHub Pages بيدي max-age=600)، عشان بعد أي تحديث
  // الملفات الجديدة توصل فورًا مش بعد ١٠ دقايق.
  const network = fetch(request, { cache: 'no-store' })
    .then((response) => {
      if (response && response.ok) putCopy(request, response);
      return response;
    })
    .catch(() => null);
  const timeout = new Promise((resolve) => {
    const handle = setTimeout(() => resolve(null), NETWORK_FIRST_MS);
    if (handle && typeof handle.unref === 'function') handle.unref();
  });
  const fresh = await Promise.race([network, timeout]);
  if (fresh && fresh.ok) return fresh;
  const hit = await cached(request, fallbackUrl);
  if (hit) {
    event.waitUntil(network);
    return hit;
  }
  return await network;
}

async function staleWhileRevalidate(event, request, fallbackUrl) {
  const hit = await cached(request, fallbackUrl);
  const network = fetch(request)
    .then((response) => {
      if (response && response.ok) putCopy(request, response);
      return response;
    })
    .catch(() => null);
  if (hit) {
    event.waitUntil(network);
    return hit;
  }
  const fresh = await network;
  if (fresh && fresh.ok) return fresh;
  return null;
}

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;
  let url;
  try { url = new URL(request.url); } catch (error) { return; }
  // الخطوط من جوجل: كاش-أولًا، عشان الشكل يبقى واحد بدون نت.
  if (FONT_HOSTS.test(url.hostname)) {
    event.respondWith((async () => {
      const hit = await cacheFirstPut(request, FONT_CACHE, 40);
      return hit || new Response('', { status: 503, statusText: 'offline' });
    })());
    return;
  }
  // طلبات الخدمة (Apps Script) برة الكاش: بيانات لازم تبقى طازة.
  if (url.origin !== self.location.origin) return;

  // صور الأصناف والبانر: كاش-أولًا بحد أقصى، فالصفحة ما بتكسرش لو الصورة ما وصلتش.
  if (request.destination === 'image' || /\.(png|jpe?g|webp|gif|avif|svg)$/i.test(url.pathname)) {
    event.respondWith((async () => {
      const hit = await cacheFirstPut(request, IMG_CACHE, MAX_IMAGES);
      return hit || new Response('', { status: 503, statusText: 'offline' });
    })());
    return;
  }

  const isPage = request.mode === 'navigate' || /\.html$/i.test(url.pathname) || url.pathname.endsWith('/');
  if (isPage) {
    event.respondWith((async () => {
      const page = await networkFirst(event, request, './index.html');
      if (page) return page;
      return offlineResponse();
    })());
    return;
  }

  if (/\.(js|mjs|css|json|webmanifest|svg)$/i.test(url.pathname)) {
    event.respondWith((async () => {
      const hit = await networkFirst(event, request);
      if (hit) return hit;
      return new Response('', { status: 503, statusText: 'offline' });
    })());
    return;
  }

  event.respondWith((async () => {
    const hit = await cached(request);
    const network = fetch(request)
      .then((response) => {
        if (response && response.ok) putCopy(request, response);
        return response;
      })
      .catch(() => null);
    if (hit) {
      event.waitUntil(network);
      return hit;
    }
    const fresh = await network;
    if (fresh && fresh.ok) return fresh;
    return new Response('', { status: 503, statusText: 'offline' });
  })());
});

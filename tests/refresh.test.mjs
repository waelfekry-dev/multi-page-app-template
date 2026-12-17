import test from 'node:test';
import assert from 'node:assert/strict';
import { loadPage, noLoad, flush } from './helpers/dom.mjs';
import { createIndicator, refreshNow, wirePullToRefresh } from '../assets/js/refresh.js';

const gesture = (document) => {
  const win = document.defaultView;
  return (type, y, target) => {
    const event = new win.Event(type, { bubbles: true, cancelable: true });
    const points = type === 'touchend' ? [] : [{ clientY: y, clientX: 100 }];
    Object.defineProperty(event, 'touches', { value: points });
    (target || document).dispatchEvent(event);
    return event;
  };
};

test('التحديث: بيجيب آخر كتالوج، يوري ✓ اتحدّث دلوقتي، ويعيد الرسم من غير ما يرجع لفوق', async () => {
  const { document } = loadPage('index.html');
  let refreshed = 0;
  let reloaded = 0;
  const result = await refreshNow(document, {
    refresh: async () => { refreshed += 1; return { ok: true, at: Date.now() }; },
    reload: () => { reloaded += 1; },
    delay: 0,
  });
  assert.equal(result.ok, true);
  assert.equal(refreshed, 1, 'الكتالوج اتجاب من جديد');
  const bar = document.querySelector('.ptr');
  assert.ok(bar, 'المؤشر موجود');
  assert.match(bar.textContent, /اتحدّث دلوقتي/);
  assert.equal(bar.dataset.state, 'done');
  await new Promise((resolve) => setTimeout(resolve, 10));
  assert.equal(reloaded, 1, 'الصفحة اتعادت من الكاش الجديد');
});

test('التحديث من غير نت: بيقول «مفيش نت — بترجع لآخر نسخة محفوظة» ومش بيعيد التحميل', async () => {
  const { document } = loadPage('index.html');
  let reloaded = 0;
  const result = await refreshNow(document, {
    refresh: async () => ({ ok: false, offline: true, reason: 'offline', at: 1 }),
    reload: () => { reloaded += 1; },
    delay: 0,
  });
  assert.equal(result.ok, false);
  assert.equal(result.offline, true);
  const bar = document.querySelector('.ptr');
  assert.match(bar.textContent, /مفيش نت — بترجع لآخر نسخة محفوظة/);
  await new Promise((resolve) => setTimeout(resolve, 10));
  assert.equal(reloaded, 0, 'المحتوى المحفوظ فضل زي ما هو');
});

test('التحديث: المؤشر بيتعمل مرة واحدة ومش بيتكرر', () => {
  const { document } = loadPage('index.html');
  const first = createIndicator(document);
  const second = createIndicator(document);
  assert.equal(first, second);
  assert.equal(document.querySelectorAll('.ptr').length, 1);
});

test('التحديث: السحب لتحت من أول الصفحة بيشغّل التحديث بعد الحد', async () => {
  const { document } = loadPage('index.html');
  let reloaded = 0;
  assert.equal(wirePullToRefresh(document, { scrollY: () => 0, refresh: async () => ({ ok: true }), reload: () => { reloaded += 1; }, delay: 0 }), true);

  const fire = gesture(document);

  fire('touchstart', 10);
  fire('touchmove', 60);
  const bar = document.querySelector('.ptr');
  assert.equal(bar.classList.contains('is-on'), true, 'المؤشر ظهر أثناء السحب');
  assert.match(bar.textContent, /اسحب لتحت للتحديث/);
  fire('touchmove', 220);
  assert.match(bar.textContent, /سيب عشان يحدّث/);
  fire('touchend', 220);
  await flush();
  assert.equal(reloaded, 1, 'التحديث اتنفذ');
  assert.match(bar.textContent, /اتحدّث دلوقتي/);
});

test('التحديث: السحب القليل مبيحدّثش', async () => {
  const { document } = loadPage('index.html');
  let reloaded = 0;
  wirePullToRefresh(document, { scrollY: () => 0, refresh: async () => ({ ok: true }), reload: () => { reloaded += 1; }, delay: 0 });
  const fire = gesture(document);
  fire('touchstart', 10);
  fire('touchmove', 40);
  fire('touchend', 40);
  await flush();
  assert.equal(reloaded, 0, 'لسه محصلش تحديث');
});

test('التحديث: السحب جوّه البانر أو القايمة مش بيشغّل تحديث الصفحة', async () => {
  const { document } = loadPage('index.html');
  let reloaded = 0;
  wirePullToRefresh(document, { scrollY: () => 0, refresh: async () => ({ ok: true }), reload: () => { reloaded += 1; }, delay: 0 });
  const slider = document.querySelector('#home-slider');
  const fire = gesture(document);
  fire('touchstart', 10, slider);
  fire('touchmove', 220, slider);
  fire('touchend', 220, slider);
  await flush();
  assert.equal(reloaded, 0, 'سحب البانر مش بيتحسب تحديث صفحة');
});

test('التحديث: زرار «تحديث» في الهيدر موجود في الصفحات', async () => {
  const { document, storage } = loadPage('index.html');
  const { init } = await import('../assets/js/pages/home.js');
  await init({ document, storage, load: noLoad });
  const button = document.querySelector('.topbar-actions [data-action="refreshPage"]');
  assert.ok(button, 'زرار التحديث في الهيدر');
  assert.equal(button.getAttribute('aria-label'), 'تحديث');
  assert.equal(document.querySelectorAll('.topbar-actions [data-action="refreshPage"]').length, 1, 'مش مكرر');
});

/* ===== كاش الهيدر: التحديث لازم يجيب نسخة جديدة من الخدمة ===== */

test('زرار/سحب التحديث بيمسح كاش الهيدر كمان مش كاش الكتالوج بس', async () => {
  const { clearCache } = await import('../assets/js/data/live.js');
  const { writeHeaderCache, readHeaderCache, HEADER_CACHE_KEY } = await import('../assets/js/data/header.js');
  const store = new Map();
  const storage = {
    getItem: (key) => (store.has(key) ? store.get(key) : null),
    setItem: (key, value) => { store.set(key, String(value)); },
    removeItem: (key) => { store.delete(key); },
  };
  globalThis.localStorage = storage;
  writeHeaderCache(storage, { header_line1: 'ROSE SWEETS' });
  assert.ok(readHeaderCache(storage), 'الكاش مكتوب');
  clearCache();
  assert.equal(storage.getItem(HEADER_CACHE_KEY), null, 'كاش الهيدر اتمسح');
  delete globalThis.localStorage;
});

test('قراءة الهيدر بتروح للخدمة حتى لو الكاش لسه جديد (سبب تأخر ظهور الحفظ)', async () => {
  const { refreshHeader, writeHeaderCache, HEADER_CACHE_KEY } = await import('../assets/js/data/header.js');
  const store = new Map();
  const storage = {
    getItem: (key) => (store.has(key) ? store.get(key) : null),
    setItem: (key, value) => { store.set(key, String(value)); },
    removeItem: (key) => { store.delete(key); },
  };
  // كاش عمره صفر (جديد) وفيه قيمة قديمة — زمان ده كان بيمنع السؤال ١٠ دقايق.
  writeHeaderCache(storage, { header_line1: 'ROSE SWEETS' });
  let calls = 0;
  let seenBody = '';
  const fetchImpl = async (url, options) => {
    calls += 1;
    seenBody = String(options && options.body ? options.body : '');
    return new Response(JSON.stringify({ ok: true, header: { header_line1: 'ROSE SWEETS', header_line2: 'Happy New Year', header_line3: 'جديد' } }), {
      status: 200, headers: { 'Content-Type': 'application/json' },
    });
  };
  const result = await refreshHeader({ storage, fetchImpl, url: 'https://example.test/exec' });
  assert.equal(calls, 1, 'الخدمة اتسألت حتى والكاش جديد');
  assert.equal(result.ok, true);
  assert.equal(result.cached, false);
  assert.equal(result.config.line3, 'جديد');
  assert.match(seenBody, /_t=\d+/, 'فيه cache-buster على الطلب');
  assert.equal(storage.getItem(HEADER_CACHE_KEY).includes('جديد'), true, 'الكاش اتحدّث بالقيمة الجديدة');
});

/* ===== التحديث لما يبقى فيه إصدار أحدث ===== */

test('فيه إصدار أحدث: التحديث بيعمل applyUpdate (SW جديد + مسح كاش + إعادة تحميل مرة واحدة)', async () => {
  const { document } = loadPage('index.html');
  let reloaded = 0;
  let updated = 0;
  const result = await refreshNow(document, {
    refresh: async () => ({ ok: true }),
    checkUpdate: async () => ({ versionName: '9.9.9', versionCode: 999 }),
    applyUpdate: async () => { updated += 1; },
    reload: () => { reloaded += 1; },
    delay: 0,
  });
  assert.equal(result.ok, true);
  assert.equal(result.updated, true);
  await new Promise((resolve) => setTimeout(resolve, 10));
  assert.equal(reloaded, 0, 'مفيش إعادة تحميل مزدوجة');
});

test('مفيش إصدار أحدث: التحديث بيعيد الرسم العادي', async () => {
  const { document } = loadPage('index.html');
  let reloaded = 0;
  const result = await refreshNow(document, {
    refresh: async () => ({ ok: true }),
    checkUpdate: async () => null,
    reload: () => { reloaded += 1; },
    delay: 0,
  });
  assert.equal(result.ok, true);
  assert.equal(result.updated, undefined);
  await new Promise((resolve) => setTimeout(resolve, 10));
  assert.equal(reloaded, 1);
});

test('فحص الإصدار: بيقارن versionCode المنشور باللي إحنا عليه', async () => {
  const { checkAppUpdate } = await import('../assets/js/refresh.js');
  const view = {
    navigator: { onLine: true },
    fetch: async () => ({ ok: true, json: async () => ({ versionName: '99.0.0', versionCode: 999 }) }),
  };
  const newer = await checkAppUpdate(view);
  assert.equal(newer.versionCode, 999);
  const same = await checkAppUpdate({ ...view, fetch: async () => ({ ok: true, json: async () => ({ versionName: '0.0.1', versionCode: 1 }) }) });
  assert.equal(same, null);
  const offline = await checkAppUpdate({ navigator: { onLine: false }, fetch: view.fetch });
  assert.equal(offline, null);
});

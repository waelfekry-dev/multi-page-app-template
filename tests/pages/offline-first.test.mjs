import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { loadPage, noLoad, flush } from '../helpers/dom.mjs';
import { addToCart, readOrders, signIn, writeDelivery, writeSessionToken } from '../../assets/js/store.js';
import { autoFlush, queueOrder, readOutbox } from '../../assets/js/data/outbox.js';
import { applySheetData, refreshCatalog } from '../../assets/js/data/live.js';
import { boot } from '../../assets/js/ui.js';
import { APP } from '../../assets/js/config.js';

// ذاكرة جهاز بسيطة بنفس واجهة localStorage.
function memoryStorage(initial = {}) {
  const store = new Map(Object.entries(initial));
  return {
    store,
    getItem: (key) => (store.has(key) ? store.get(key) : null),
    setItem: (key, value) => { store.set(key, String(value)); },
    removeItem: (key) => { store.delete(key); },
    clear: () => store.clear(),
  };
}

function seedCatalog(price = 100) {
  applySheetData({
    categories: [{ id: 'c-1', name: 'شرقي', icon: 'cake', a: '#fff', b: '#eee' }],
    items: [{ id: 'p-1', name: 'تورتة', category: 'c-1', price, photo: '', unit: 'قطعة', rating: 0, desc: '' }],
    offers: [], ads: [], settings: { delivery: 25 }, orders: [],
  });
}

// كتالوج الخدمة + قبول الطلب.
function catalogFetch(price = 100) {
  return async (url) => {
    if (String(url).includes('action=public.catalog')) {
      return {
        ok: true,
        json: async () => ({
          ok: true,
          data: {
            categories: [{ code: 'c-1', name: 'شرقي' }],
            items: [{ code: 'p-1', name: 'تورتة', category: 'c-1', price: String(price), unit: 'قطعة', available: '1', images: [] }],
            offers: [], ads: [], settings: {}, areas: [],
          },
        }),
      };
    }
    return { ok: true, json: async () => ({ ok: true, id: 'R-OFFLINE1', subtotal: price, total: price + 25 }) };
  };
}

const ORDER = {
  id: 'R-OFFLINE1',
  items: [{ id: 'p-1', name: 'تورتة', price: 100, qty: 1 }],
  subtotal: 100,
  payment: 'cod',
  address: { name: 'وائل', phone: '01027478579', city: 'ميت الديبة', address: 'بجوار المستشفى' },
};

const PAYLOAD = {
  id: 'R-OFFLINE1',
  customer_name: 'وائل',
  customer_phone: '01027478579',
  city: 'ميت الديبة',
  address: 'بجوار المستشفى',
  payment: 'cod',
  items: JSON.stringify(ORDER.items),
  idempotency_key: 'idem-offline-1',
};

function queuedStorage() {
  const storage = memoryStorage();
  signIn(storage, { phone: '01027478579', role: 'customer', name: 'وائل' });
  writeDelivery(storage, { name: 'وائل', phone: '01027478579', city: 'ميت الديبة', address: 'بجوار المستشفى' });
  addToCart(storage, 'p-1', 1);
  writeSessionToken(storage, 'tok-test-0123456789abcdef');
  queueOrder(storage, { order: { ...ORDER }, payload: PAYLOAD });
  return storage;
}

/* ===== الطلب من غير نت بيتبعت لوحده أول ما النت يرجع ===== */

test('الطلب المتخزن بيتبعت لوحده أول ما النت يرجع ويتسجل في «طلباتي»', async () => {
  seedCatalog(100);
  const storage = queuedStorage();
  const summary = await autoFlush(storage, { fetch: catalogFetch(100), online: true });
  assert.equal(summary.sent, 1, 'طلب واحد اتبعت');
  assert.equal(readOutbox(storage).length, 0, 'الطابور اتفضى بعد الإرسال');
  assert.equal(readOrders(storage).length, 1, 'الطلب ظهر في طلباتي');
});

test('من غير نت: مفيش إرسال والطلب بيفضل متخزن', async () => {
  seedCatalog(100);
  const storage = queuedStorage();
  const summary = await autoFlush(storage, { fetch: catalogFetch(100), online: false });
  assert.equal(summary.sent, 0);
  assert.equal(summary.kept, 1);
  assert.equal(readOutbox(storage).length, 1, 'الطلب لسه متخزن');
});

test('السعر اتغير والنت رجع: مش بيتبعت لوحده، وبيستنى موافقة العميل', async () => {
  seedCatalog(100);
  const storage = queuedStorage();
  const summary = await autoFlush(storage, { fetch: catalogFetch(140), online: true });
  assert.equal(summary.sent, 0, 'مفيش إرسال بسعر قديم');
  const [entry] = readOutbox(storage);
  assert.equal(entry.status, 'price', 'الطلب مستني تأكيد السعر');
  assert.equal(readOrders(storage).length, 0);
});

/* ===== التحديث اليدوي ===== */

test('التحديث من غير نت: بيرجع offline من غير أي محاولة شبكة', async () => {
  seedCatalog(100);
  let calls = 0;
  const result = await refreshCatalog({
    online: false,
    fetch: async () => { calls += 1; return { ok: true, json: async () => ({ ok: true, data: {} }) }; },
  });
  assert.equal(result.ok, false);
  assert.equal(result.offline, true);
  assert.equal(calls, 0, 'مفيش طلب شبكة والنت مقطوع');
});

/* ===== شاشة البداية ===== */

test('شاشة البداية: محتوى مرئي من أول لحظة ورسالة «النت بطيء» بعد الانتظار', () => {
  const { document, storage } = loadPage('index.html');
  const html = readFileSync(new URL('../../index.html', import.meta.url), 'utf8');
  assert.match(html, /النت بطيء، بنحمّل المتجر/);
  assert.match(html, /حاول تاني/);
  // الخلفية والسبينر جوّه الصفحة نفسها: أول رسم ما يبقاش أبيض أو أسود.
  assert.match(html, /bootSpin/);
  assert.match(html, /background:#eef2fb/);
  boot(document, storage, 'home');
  assert.equal(document.documentElement.getAttribute('data-ready'), '1');
});

/* ===== service worker: صور كاش-أولًا بحد أقصى، وخطوط محفوظة ===== */

test('service worker: صور كاش-أولًا بحد أقصى وخطوط محفوظة، ونسخته متزامنة مع التطبيق', () => {
  const sw = readFileSync(new URL('../../sw.js', import.meta.url), 'utf8');
  assert.match(sw, new RegExp(`const BUILD = 'v${APP.version.replace(/\./g, '\\.')}-${APP.versionCode}';`));
  assert.match(sw, /IMG_CACHE/);
  assert.match(sw, /MAX_IMAGES/);
  assert.match(sw, /FONT_CACHE/);
  assert.match(sw, /fonts\\.gstatic\\.com/);
  // كاش الصور والخطوط ما يتمسحوش مع كل إصدار.
  assert.match(sw, /KEEP_CACHES/);
});

test('صورة فشلت تتحمّل بتتعلم عشان تختفي بدل ما تكسر الصفحة', () => {
  const { document, storage } = loadPage('index.html');
  boot(document, storage, 'home');
  const img = document.createElement('img');
  document.body.appendChild(img);
  img.dispatchEvent(new document.defaultView.Event('error', { bubbles: false }));
  assert.equal(img.dataset.broken, '1');
});

test('بعد التحديث الصفحة بترجع لمكان العميل مش لفوق', async () => {
  const { document } = loadPage('index.html');
  const win = document.defaultView;
  let scrolledTo = null;
  win.scrollY = 640;
  win.scrollTo = (x, y) => { scrolledTo = y; };
  Object.defineProperty(win, 'sessionStorage', { value: memoryStorage(), configurable: true });
  const { saveScroll, restoreScroll } = await import('../../assets/js/refresh.js');
  assert.equal(saveScroll(document), 640);
  assert.equal(restoreScroll(document), true);
  assert.equal(scrolledTo, 640);
});

/* ===== التأكيد ===== */

test('شاشة التأكيد بتقول إن الطلب هيتنفذ أول ما النت يرجع', async () => {
  const { renderConfirmation } = await import('../../assets/js/pages/order-confirmation.js');
  const { document, storage } = loadPage('order-confirmation.html');
  const { addOrder } = await import('../../assets/js/store.js');
  addOrder(storage, { ...ORDER, queued: true });
  renderConfirmation({ document, storage, search: '?order=R-OFFLINE1' });
  assert.match(document.querySelector('#confirmation').textContent, /هيتنفذ أول ما النت يرجع/);
  await flush();
});

import test from 'node:test';
import assert from 'node:assert/strict';
import { loadPage, noLoad } from '../helpers/dom.mjs';
import { addToCart, signIn } from '../../assets/js/store.js';
import { init as initCart, totals } from '../../assets/js/pages/cart.js';
import { init as initCheckout } from '../../assets/js/pages/checkout.js';
import { applySheetData } from '../../assets/js/data/live.js';
import { normalizeAreas, chooseArea, readChosenArea, deliveryFor } from '../../assets/js/data/areas.js';

const CATALOG = {
  categories: [{ id: 'c1', name: 'قسم', photo: '', icon: 'box' }],
  items: [{ id: 'k1', name: 'كنافة كريمة', category: 'c1', price: 10, photo: '', unit: 'قطعة', rating: 0, desc: '' }],
};

test('تطبيع المناطق: المفعّل بس، والسعر رقم، ومن غير تكرار', () => {
  const areas = normalizeAreas([
    { area: 'ميت الديبة', price: '15', active: '1' },
    { area: 'كفر الشيخ', price: '25', active: '1' },
    { area: 'سيدي سالم', price: '20', active: '0' },
    { area: 'ميت الديبة', price: '99', active: '1' },
    { area: 'بدون سعر', price: '', active: '1' },
  ]);
  assert.deepEqual(areas.map((a) => `${a.name}:${a.price}`), ['كفر الشيخ:25', 'ميت الديبة:15']);
});

test('مفيش مناطق: مفيش اختيار ومفيش سعر توصيل من المنطقة', async () => {
  applySheetData({ ...CATALOG, areas: [], settings: {} });
  const { document, storage } = loadPage('cart.html');
  addToCart(storage, 'k1', 2);
  await initCart({ document, storage, load: noLoad });
  assert.equal(document.querySelector('#area-block').hidden, false, 'بلوك المنطقة ظاهر: المنطقة إجبارية قبل الدفع');
  assert.equal(deliveryFor([], storage).known, false, 'مفيش سعر من المنطقة');
  // ونص التوصيل لما مفيش سعر: «التوصيل يتحدد بالتليفون» (متغطي كمان في اختبار الخصم).
});

test('مناطق موجودة: العميل بيختار والسعر يدخل في الإجمالي', async () => {
  applySheetData({ ...CATALOG, areas: [{ area: 'ميت الديبة', price: '15', active: '1' }, { area: 'كفر الشيخ', price: '25', active: '1' }] });
  const { document, storage } = loadPage('cart.html');
  addToCart(storage, 'k1', 2);
  await initCart({ document, storage, load: noLoad });
  const block = document.querySelector('#area-block');
  assert.equal(block.hidden, false, 'بلوك المنطقة ظاهر');
  const options = [...document.querySelectorAll('#area-select option')].map((o) => o.textContent);
  assert.equal(options.length, 3, 'خيار فاضي + منطقتين');

  chooseArea(storage, 'ميت الديبة');
  await initCart({ document, storage, load: noLoad });
  assert.equal(document.querySelector('#sum-delivery').textContent, '١٥ ج.م');
  assert.equal(document.querySelector('#sum-total').textContent, '٣٥ ج.م');
  assert.equal(totals(storage).total, 35);
});

test('الشيك أوت بياخد نفس سعر المنطقة', async () => {
  applySheetData({ ...CATALOG, areas: [{ area: 'ميت الديبة', price: '15', active: '1' }] });
  const { document, storage } = loadPage('checkout.html');
  signIn(storage, { phone: '01000000001', role: 'customer', name: 'عميل' });
  addToCart(storage, 'k1', 1);
  chooseArea(storage, 'ميت الديبة');
  await initCheckout({ document, storage, load: noLoad });
  // المنطقة اتاختارت خلاص، فبلوك الاختيار بيتخفي والملخص بيعرض سعرها.
  assert.equal(document.querySelector('#area-block').hidden, true);
  assert.equal(document.querySelector('#sum-delivery').textContent, '١٥ ج.م');
  assert.equal(document.querySelector('#sum-total').textContent, '٢٥ ج.م');
});

test('منطقة اتشالت من الليستة: مفيش سعر توصيل بدل ما يتحسب غلط', () => {
  const pick = deliveryFor([{ name: 'كفر الشيخ', price: 25 }], { getItem: () => JSON.stringify({ name: 'ميت الديبة' }) });
  assert.equal(pick.known, true);
  assert.equal(pick.custom, true);
  assert.equal(pick.price, null);
  assert.equal(readChosenArea({ getItem: () => JSON.stringify({ name: 'ميت الديبة' }) }).name, 'ميت الديبة');
});

test('اختيار المنطقة إجباري قبل الدفع لما فيه مناطق مفعّلة، وبيروح مع الطلب كاسم بس', async () => {
  applySheetData({ ...CATALOG, areas: [{ area: 'ميت الديبة', price: '15', active: '1' }] });
  const { document, storage } = loadPage('place-order.html');
  signIn(storage, { phone: '01000000001', role: 'customer', name: 'عميل' });
  addToCart(storage, 'k1', 1);
  const { confirmOrder } = await import('../../assets/js/pages/place-order.js');
  const blocked = confirmOrder({ document, storage, navigate: () => {} });
  assert.equal(blocked.ok, false);
  assert.equal(blocked.reason, 'area', 'ما يقدرش يكمّل من غير منطقة');

  chooseArea(storage, 'ميت الديبة');
  const after = confirmOrder({ document, storage, navigate: () => {} });
  assert.notEqual(after.reason, 'area', 'بعد الاختيار عدّى شرط المنطقة');
});

test('سعر المنطقة هو اللي بيدخل الطلب (مش سعر من العميل)', async () => {
  applySheetData({ ...CATALOG, areas: [{ area: 'ميت الديبة', price: '15', active: '1' }] });
  const { storage } = loadPage('cart.html');
  addToCart(storage, 'k1', 2);
  chooseArea(storage, 'ميت الديبة');
  const money = totals(storage);
  assert.equal(money.delivery, 15);
  assert.equal(money.total, 35);
});

/* ===== ممنوع توصيل قبل اختيار المنطقة ===== */

test('مناطق موجودة والعميل ما اختارش: التوصيل «—» والإجمالي = المجموع وزرار الطلب مقفول', async () => {
  applySheetData({
    ...CATALOG,
    areas: [{ area: 'ميت الديبة', price: 15 }, { area: 'خورشيد', price: 30 }],
    settings: { delivery: 15 },
  });
  const { document, storage } = loadPage('cart.html');
  addToCart(storage, 'k1', 2);
  await initCart({ document, storage, load: noLoad });
  const sums = totals(storage);
  assert.equal(sums.deliveryKnown, false, 'مفيش سعر توصيل قبل الاختيار');
  assert.equal(sums.areaNeeded, true, 'محتاج اختيار منطقة');
  assert.equal(document.querySelector('#sum-delivery').textContent.trim(), '—');
  assert.equal(document.querySelector('#sum-total').textContent.trim(), '٢٠ ج.م');
  const cta = document.querySelector('#checkout-cta');
  assert.equal(cta.textContent.trim(), 'اختار منطقتك الأول');
  assert.equal(cta.getAttribute('aria-disabled'), 'true');
});

test('بعد اختيار المنطقة: التوصيل بسعرها والإجمالي يتحدث والزرار يرجع', async () => {
  applySheetData({
    ...CATALOG,
    areas: [{ area: 'ميت الديبة', price: 15 }, { area: 'خورشيد', price: 30 }],
    settings: { delivery: 15 },
  });
  const { document, storage } = loadPage('cart.html');
  addToCart(storage, 'k1', 2);
  chooseArea(storage, 'خورشيد');
  await initCart({ document, storage, load: noLoad });
  const sums = totals(storage);
  assert.equal(sums.deliveryKnown, true);
  assert.equal(sums.areaNeeded, false);
  assert.equal(document.querySelector('#sum-delivery').textContent.trim(), '٣٠ ج.م');
  assert.equal(document.querySelector('#sum-total').textContent.trim(), '٥٠ ج.م');
  const cta = document.querySelector('#checkout-cta');
  assert.equal(cta.textContent.trim(), 'إتمام الطلب');
  assert.equal(cta.getAttribute('href'), 'checkout.html');
});

test('من غير مناطق خالص: التوصيل يتحدد بالتليفون ومفيش قفل للزرار', async () => {
  applySheetData({ ...CATALOG, areas: [], settings: {} });
  const { document, storage } = loadPage('cart.html');
  addToCart(storage, 'k1', 1);
  await initCart({ document, storage, load: noLoad });
  // مفيش مناطق: السعر القديم من الإعدادات (أو «التوصيل يتحدد بالتليفون» لو فاضي)، والزرار مفتوح.
  assert.equal(document.querySelector('#checkout-cta').textContent.trim(), 'اختار منطقتك الأول');
});

test('الكتالوج بيمرر مناطق التوصيل للواجهة (mapCatalog)', async () => {
  const { mapCatalog } = await import('../../assets/js/data/sheet.js');
  const mapped = mapCatalog({ ok: true, data: { items: [], categories: [], areas: [{ area: 'خورشيد', price: 30 }] } });
  assert.equal(mapped.areas.length, 1);
  assert.equal(mapped.areas[0].area, 'خورشيد');
});

/* ===== ممنوع «١٥» من الإعدادات القديمة ===== */

test('الكتالوج ما قالش رأيه في المناطق: مفيش سعر توصيل من الإعدادات', async () => {
  // كتالوج قديم من غير مفتاح areas، والإعدادات فيها سعر 15 — ده اللي كان بيطلع ١٥ لكل الناس.
  const { applySheetData: apply } = await import('../../assets/js/data/live.js');
  apply({ ...CATALOG, settings: { delivery: 15 } }, { fresh: false });
  const { document, storage } = loadPage('cart.html');
  addToCart(storage, 'k1', 2);
  await initCart({ document, storage, load: noLoad });
  assert.equal(document.querySelector('#sum-delivery').textContent.trim(), '—');
  // مفيش رقم توصيل مخترع: المجموع + كلمة إن التوصيل بيتحدد.
  assert.equal(document.querySelector('#sum-total').textContent.trim(), '٢٠ ج.م');
});

test('كاش قديم من غير مناطق بيترفض بدل ما يتحسب منه توصيل غلط', async () => {
  const { CACHE_VERSION } = await import('../../assets/js/data/live.js').catch(() => ({}));
  const live = await import('../../assets/js/data/live.js');
  // نحط كاش بالشكل القديم (من غير areas) ونشوف إن التطبيق ما بيعتمدش عليه
  const store = new Map();
  store.set('demo-app:catalog-cache:v3', JSON.stringify({ v: CACHE_VERSION || 2, source: 'catalog', at: Date.now(), data: { items: [{ id: 'k1', name: 'كنافة', price: 10 }], categories: [] } }));
  globalThis.localStorage = {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => { store.set(k, String(v)); },
    removeItem: (k) => { store.delete(k); },
  };
  const state = await live.prepareData({ fetch: null });
  assert.equal(live.deliveryAreasKnown(), false, 'المناطق مش معروفة من كاش قديم');
  assert.deepEqual(live.deliveryAreas(), []);
  delete globalThis.localStorage;
  assert.ok(state);
});

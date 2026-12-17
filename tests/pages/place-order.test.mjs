import test from 'node:test';
import assert from 'node:assert/strict';
import { loadPage, click, noLoad } from '../helpers/dom.mjs';
import { addToCart, signIn, writeDelivery } from '../../assets/js/store.js';
import { init, confirmOrder } from '../../assets/js/pages/place-order.js';
import { applySheetData } from '../../assets/js/data/live.js';
import { chooseArea } from '../../assets/js/data/areas.js';

const seed = () => applySheetData({
  categories: [{ id: 'c-1', name: 'شرقي', icon: 'cake', a: '#fff', b: '#eee' }],
  items: [{ id: 'p-1', name: 'تورتة', category: 'c-1', price: 100, photo: '', unit: 'قطعة', rating: 0, desc: '' }],
  offers: [], ads: [], settings: { delivery: 25 }, orders: [],
});

const signedIn = (storage) => {
  signIn(storage, { phone: '01000000001', role: 'customer', name: 'عميل' });
  writeDelivery(storage, { name: 'عميل', phone: '01000000001', city: 'ميت الديبة', address: 'بجوار المسجد' });
  chooseArea(storage, 'ميت الديبة');
  addToCart(storage, 'p-1', 2);
};

test('تأكيد الطلب: ملخص الطلب والعنوان وطريقة الدفع', async () => {
  seed();
  const { document, storage } = loadPage('place-order.html');
  signedIn(storage);
  storage.setItem('demo-app:payment', 'cod');
  await init({ document, storage, load: noLoad, navigate: () => {} });
  assert.match(document.querySelector('#po-items').textContent, /تورتة/);
  assert.match(document.querySelector('#po-address').textContent, /ميت الديبة/);
  assert.match(document.querySelector('#po-method').textContent, /الدفع عند الاستلام/);
  assert.match(document.querySelector('#po-total').textContent, /٢٢٥/);
});

test('تأكيد الطلب: مش مسجل دخول بيطلب تسجيل الدخول', async () => {
  seed();
  const { document, storage } = loadPage('place-order.html');
  addToCart(storage, 'p-1', 1);
  await init({ document, storage, load: noLoad, navigate: () => {} });
  assert.match(document.querySelector('#po-gate').textContent, /تسجيل الدخول/);
  assert.equal(document.querySelector('#po-body').hidden, true);
});

test('تأكيد الطلب: من غير طريقة دفع بيروح لصفحة طرق الدفع', async () => {
  seed();
  const { document, storage } = loadPage('place-order.html');
  signedIn(storage);
  const urls = [];
  await init({ document, storage, load: noLoad, navigate: (u) => urls.push(u) });
  click(document.defaultView, document.querySelector('[data-action="confirmOrder"]'));
  assert.deepEqual(urls, ['payment-method.html']);
});

test('تأكيد الطلب: بعد العنوان والدفع بيروح لصفحة الطريقة', async () => {
  seed();
  const { document, storage } = loadPage('place-order.html');
  signedIn(storage);
  storage.setItem('demo-app:payment', 'vodafone');
  storage.setItem('demo-app:address-confirmed', '1');
  const urls = [];
  const result = confirmOrder({ document, storage, navigate: (u) => urls.push(u) });
  assert.equal(result.ok, true);
  assert.deepEqual(urls, ['vodafone-cash.html']);
});

test('تأكيد الطلب: العنوان غير المؤكد بيرجّع لصفحة إتمام الطلب', async () => {
  seed();
  const { document, storage } = loadPage('place-order.html');
  signedIn(storage);
  // مفيش خطوة «تأكيد عنوان» منفصلة: العنوان بيبقى مؤكد لما يبقى كامل، فناقصه المدينة = غير مؤكد.
  writeDelivery(storage, { city: '' });
  storage.setItem('demo-app:payment', 'cod');
  const urls = [];
  const result = confirmOrder({ document, storage, navigate: (u) => urls.push(u) });
  assert.equal(result.ok, false);
  assert.equal(result.reason, 'address');
  assert.deepEqual(urls, ['checkout.html']);
});

// صنف من غير سعر: مفيش تأكيد طلب من غير موافقة صريحة إن السعر يتحدد مع المحل.
const unpricedSeed = () => applySheetData({
  categories: [{ id: 'c-1', name: 'شرقي', icon: 'cake', a: '#fff', b: '#eee' }],
  items: [{ id: 'p-1', name: 'تورتة', category: 'c-1', price: null, photo: '', unit: 'قطعة', rating: 0, desc: '' }],
  offers: [], ads: [], settings: { delivery: 25 }, orders: [],
});

test('تأكيد الطلب: صنف من غير سعر بيقفل الزرار لحد الموافقة', async () => {
  unpricedSeed();
  const { document, storage } = loadPage('place-order.html');
  signedIn(storage);
  storage.setItem('demo-app:payment', 'cod');
  storage.setItem('demo-app:address-confirmed', '1');
  const urls = [];
  await init({ document, storage, load: noLoad, navigate: (u) => urls.push(u) });
  const box = document.querySelector('#po-price-ack');
  assert.ok(box, 'لازم يظهر تنبيه السعر عند الطلب');
  assert.match(box.textContent, /سعره لسه ما اتحددش/);
  assert.equal(document.querySelector('#po-total').textContent, 'عند التأكيد', 'مافيش إجمالي ٠');
  const button = document.querySelector('[data-action="confirmOrder"]');
  assert.equal(button.disabled, true, 'الزرار مقفول قبل الموافقة');
  const blocked = confirmOrder({ document, storage, navigate: (u) => urls.push(u) });
  assert.equal(blocked.ok, false);
  assert.equal(blocked.reason, 'price');
  assert.deepEqual(urls, [], 'مفيش انتقال لصفحة الدفع');
});

test('تأكيد الطلب: بعد الموافقة على تحديد السعر الزرار بيفتح والطلب بيكمل', async () => {
  unpricedSeed();
  const { document, storage } = loadPage('place-order.html');
  signedIn(storage);
  storage.setItem('demo-app:payment', 'cod');
  storage.setItem('demo-app:address-confirmed', '1');
  const urls = [];
  await init({ document, storage, load: noLoad, navigate: (u) => urls.push(u) });
  const check = document.querySelector('#po-price-ack-box');
  check.checked = true;
  check.dispatchEvent(new document.defaultView.Event('change', { bubbles: true }));
  assert.equal(document.querySelector('[data-action="confirmOrder"]').disabled, false);
  const result = confirmOrder({ document, storage, navigate: (u) => urls.push(u) });
  assert.equal(result.ok, true);
  assert.deepEqual(urls, ['cod.html']);
});

test('تأكيد الطلب: تغيير السلة بيلغي الموافقة القديمة', async () => {
  unpricedSeed();
  const { document, storage } = loadPage('place-order.html');
  signedIn(storage);
  await init({ document, storage, load: noLoad, navigate: () => {} });
  const check = document.querySelector('#po-price-ack-box');
  check.checked = true;
  check.dispatchEvent(new document.defaultView.Event('change', { bubbles: true }));
  assert.equal(document.querySelector('[data-action="confirmOrder"]').disabled, false);
  addToCart(storage, 'p-1', 3);
  await init({ document, storage, load: noLoad, navigate: () => {} });
  assert.equal(document.querySelector('[data-action="confirmOrder"]').disabled, true, 'الموافقة بتتلغي لما الطلب يتغير');
});

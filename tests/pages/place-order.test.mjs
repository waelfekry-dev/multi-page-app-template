import test from 'node:test';
import assert from 'node:assert/strict';
import { loadPage, click, noLoad } from '../helpers/dom.mjs';
import { addToCart, signIn, writeDelivery } from '../../assets/js/store.js';
import { init, confirmOrder } from '../../assets/js/pages/place-order.js';
import { applySheetData } from '../../assets/js/data/live.js';

const seed = () => applySheetData({
  categories: [{ id: 'c-1', name: 'شرقي', icon: 'cake', a: '#fff', b: '#eee' }],
  items: [{ id: 'p-1', name: 'تورتة', category: 'c-1', price: 100, photo: '', unit: 'قطعة', rating: 0, desc: '' }],
  offers: [], ads: [], settings: { delivery: 25 }, orders: [],
});

const signedIn = (storage) => {
  signIn(storage, { phone: '01000000001', role: 'customer', name: 'عميل' });
  writeDelivery(storage, { name: 'عميل', phone: '01000000001', city: 'ميت الديبة', address: 'بجوار المسجد' });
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
  assert.match(document.querySelector('#po-total').textContent, /225/);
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
  storage.setItem('demo-app:payment', 'cod');
  const urls = [];
  const result = confirmOrder({ document, storage, navigate: (u) => urls.push(u) });
  assert.equal(result.ok, false);
  assert.equal(result.reason, 'address');
  assert.deepEqual(urls, ['checkout.html']);
});

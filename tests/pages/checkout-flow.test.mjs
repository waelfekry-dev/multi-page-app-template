import test from 'node:test';
import assert from 'node:assert/strict';
import { loadPage, noLoad, click, fillCheckout, serviceReply } from '../helpers/dom.mjs';
import { addOrder, addToCart, readCart, readOrders, readSession, readSessionToken, signIn, writeDelivery, writeSessionToken } from '../../assets/js/store.js';
import { init } from '../../assets/js/pages/checkout.js';
import { confirmOrder } from '../../assets/js/pages/place-order.js';
import { whatsappOrderMessage, submitOrder, PAY_METHODS } from '../../assets/js/pages/pay-shared.js';
import { applySheetData } from '../../assets/js/data/live.js';
import { chooseArea } from '../../assets/js/data/areas.js';

const CATS = [{ id: 'c-1', name: 'شرقي', icon: 'cake', a: '#fff', b: '#eee' }];

function seedData() {
  applySheetData({
    categories: CATS,
    items: [{ id: 'p-1', name: 'تورتة', category: 'c-1', price: 100, photo: '', unit: 'قطعة', rating: 0, desc: '' }],
    offers: [], ads: [], settings: { delivery: 25 }, orders: [],
  });
}

function signedIn(storage, phone = '01027478579') {
  signIn(storage, { phone, role: 'customer', name: 'وائل' });
  writeDelivery(storage, { name: 'وائل', phone, city: 'ميت الديبة', address: 'بجوار المستشفى' });
  chooseArea(storage, 'ميت الديبة');
  addToCart(storage, 'p-1', 1);
}

test('الشيك أوت: مش مسجل دخول = رسالة تسجيل الدخول ومفيش طلب', async () => {
  seedData();
  const { document, storage } = loadPage('checkout.html');
  addToCart(storage, 'p-1', 1);
  const state = await init({ document, storage, load: noLoad, navigate: () => {} });
  assert.equal(state.lines, 0);
  assert.match(document.querySelector('#checkout-empty').textContent, /برجاء تسجيل الدخول لإتمام عملية التوصيل/);
  assert.equal(document.querySelector('#checkout-empty a').getAttribute('href'), 'login.html?next=checkout.html');
});

test('الشيك أوت: العنوان المحفوظ بيظهر وبينتأكد قبل الطلب', async () => {
  seedData();
  const { document, storage } = loadPage('checkout.html');
  signedIn(storage);
  await init({ document, storage, load: noLoad, navigate: () => {} });
  const body = document.querySelector('#checkout-address-body').textContent;
  assert.match(body, /وائل/);
  assert.match(body, /ميت الديبة/);
  assert.match(body, /بجوار المستشفى/);
  assert.match(body, /العنوان مؤكد/);
  click(document.defaultView, document.querySelector('[data-action="confirmAddress"]'));
  assert.match(document.querySelector('#checkout-address-body').textContent, /العنوان مؤكد/);
});

test('تأكيد الطلب: من غير طريقة دفع بيروح لصفحة طرق الدفع', async () => {
  seedData();
  const { document, storage } = loadPage('place-order.html');
  signedIn(storage);
  const urls = [];
  confirmOrder({ document, storage, navigate: (u) => urls.push(u) });
  assert.deepEqual(urls, ['payment-method.html']);
});

test('تأكيد الطلب: بعد اختيار الدفع والتأكيد بيروح لصفحة الطريقة', async () => {
  seedData();
  const { document, storage } = loadPage('place-order.html');
  signedIn(storage);
  storage.setItem('demo-app:payment', 'vodafone');
  storage.setItem('demo-app:address-confirmed', '1');
  const urls = [];
  confirmOrder({ document, storage, navigate: (u) => urls.push(u) });
  assert.deepEqual(urls, ['vodafone-cash.html']);
});

test('رسالة الواتساب: مقدمة ثم الاسم ثم التليفون ثم العنوان ثم الفاتورة', () => {
  seedData();
  const { storage } = loadPage('checkout.html');
  signedIn(storage);
  const message = whatsappOrderMessage(storage, 'vodafone');
  const lines = message.split('\n');
  assert.match(lines[0], /طلبية جديدة/);
  assert.match(lines[1], /^الاسم: وائل/);
  assert.match(lines[2], /^رقم التلفون: 01027478579/);
  assert.match(lines[3], /^العنوان: ميت الديبة — بجوار المستشفى/);
  assert.equal(lines[4], '');
  assert.match(lines[5], /الفاتورة/);
  assert.match(message, /تورتة × ١ — ١٠٠ ج\.م/);
  assert.match(message, /الإجمالي: ١٢٥ ج\.م/);
  assert.match(message, /طريقة الدفع: فودافون كاش/);
});

test('إنشاء الطلب: بيتحفظ بطريقة الدفع والإيصال وبينتهي في طلباتي', async () => {
  seedData();
  const { document, storage } = loadPage('checkout.html');
  signedIn(storage);
  const done = [];
  writeSessionToken(storage, 'tok-test-0123456789abcdef');
  const result = await submitOrder({
    document, storage, onDone: (order) => done.push(order),
    fetchImpl: serviceReply({ ok: true, id: 'R-TEST', subtotal: 100, total: 125 }),
  }, 'instapay');
  assert.equal(result.ok, true);
  assert.equal(done.length, 1);
  const order = done[0];
  assert.equal(order.payment, 'instapay');
  assert.equal(order.paymentLabel, PAY_METHODS.instapay.label);
  assert.equal(order.address.city, 'ميت الديبة');
  const saved = readOrders(storage).find((entry) => entry.id === order.id);
  assert.ok(saved, 'الطلب اتحفظ');
  assert.deepEqual(readCart(storage), [], 'السلة اتفضّت بعد الطلب');
});

test('إنشاء الطلب: الإيصال ورقم التحويل بيتحفظوا مع الطلب', async () => {
  seedData();
  const { document, storage } = loadPage('checkout.html');
  signedIn(storage);
  const done = [];
  addToCart(storage, 'p-1', 1);
  writeSessionToken(storage, 'tok-test-0123456789abcdef');
  const result = await submitOrder({
    document, storage, onDone: (o) => done.push(o),
    fetchImpl: serviceReply({ ok: true, id: 'R-TEST', subtotal: 100, total: 125 }),
    receipt: { number: '01098765432', photo: 'data:image/png;base64,AAA', name: 'receipt.png' },
  }, 'vodafone');
  assert.equal(result.ok, true);
  const order = done[done.length - 1];
  assert.equal(order.transferNumber, '01098765432');
  assert.match(order.receiptPhoto, /^data:image\/png;base64/);
  assert.equal(order.receiptName, 'receipt.png');
});

test('إنشاء الطلب: من غير تسجيل دخول مرفوض', async () => {
  seedData();
  const { document, storage } = loadPage('checkout.html');
  addToCart(storage, 'p-1', 1);
  const result = await submitOrder({ document, storage, onDone: () => {} }, 'cod');
  assert.equal(result.ok, false);
  assert.equal(result.reason, 'auth');
});

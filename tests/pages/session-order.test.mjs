import test from 'node:test';
import assert from 'node:assert/strict';
import { loadPage, noLoad, serviceReply } from '../helpers/dom.mjs';
import {
  addToCart, readOrders, readSession, readSessionToken, signIn, writeDelivery, writeSessionToken,
} from '../../assets/js/store.js';
import { submitOrder } from '../../assets/js/pages/pay-shared.js';
import { init as initOrder } from '../../assets/js/pages/order.js';
import { init as initOrders } from '../../assets/js/pages/orders.js';
import { applySheetData } from '../../assets/js/data/live.js';
import { chooseArea } from '../../assets/js/data/areas.js';

function seedData() {
  applySheetData({
    categories: [{ id: 'c-1', name: 'شرقي', icon: 'cake', a: '#fff', b: '#eee' }],
    items: [{ id: 'p-1', name: 'تورتة', category: 'c-1', price: 100, photo: '', unit: 'قطعة', rating: 0, desc: '' }],
    offers: [], ads: [], settings: { delivery: 25 }, orders: [],
  });
}

function signedIn(storage) {
  signIn(storage, { phone: '01027478579', role: 'customer', name: 'وائل' });
  writeDelivery(storage, { name: 'وائل', phone: '01027478579', city: 'ميت الديبة', address: 'بجوار المستشفى' });
  chooseArea(storage, 'ميت الديبة');
  addToCart(storage, 'p-1', 1);
}

/* ===== ١) مفيش «تم» من غير رد ناجح من السيرفر ===== */

test('جلسة ظاهرة من غير توكن: مفيش طلب محلي، ورسالة دخول تاني', async () => {
  seedData();
  const { document, storage } = loadPage('cod.html');
  signedIn(storage);
  const nav = [];
  const result = await submitOrder({ document, storage, navigate: (url) => nav.push(url) }, 'cod');
  assert.equal(result.ok, false);
  assert.equal(result.reason, 'auth');
  assert.equal(result.sessionExpired, true);
  assert.equal(readOrders(storage).length, 0, 'ممنوع يتسجل طلب محلي');
  assert.equal(readSession(storage), null, 'الجلسة القديمة اتمسحت');
  assert.match(nav[0], /^login\.html\?next=/);
  assert.match(document.querySelector('#toast').textContent, /سجّل الدخول تاني/);
});

test('السيرفر قال الجلسة انتهت: بنمسح الجلسة والتوكن ومفيش طلب', async () => {
  seedData();
  const { document, storage } = loadPage('cod.html');
  signedIn(storage);
  writeSessionToken(storage, 'tok-test-0123456789abcdef');
  const nav = [];
  const result = await submitOrder({
    document, storage, navigate: (url) => nav.push(url),
    fetchImpl: serviceReply({ ok: false, code: 'session', sessionExpired: true, error: 'الجلسة انتهت. سجّل الدخول تاني.' }),
  }, 'cod');
  assert.equal(result.ok, false);
  assert.equal(result.reason, 'auth');
  assert.equal(readOrders(storage).length, 0);
  assert.equal(readSession(storage), null);
  assert.equal(readSessionToken(storage), '');
  assert.match(nav[0], /^login\.html\?next=/);
});

test('السيرفر رفض الطلب: مفيش تسجيل محلي ومفيش «تم»', async () => {
  seedData();
  const { document, storage } = loadPage('cod.html');
  signedIn(storage);
  writeSessionToken(storage, 'tok-test-0123456789abcdef');
  const result = await submitOrder({
    document, storage, navigate: () => {},
    fetchImpl: serviceReply({ ok: false, error: 'الصنف غير متوفر حاليًا.' }),
  }, 'cod');
  assert.equal(result.ok, false);
  assert.equal(result.reason, 'remote');
  assert.equal(readOrders(storage).length, 0);
  assert.match(document.querySelector('#toast').textContent, /غير متوفر/);
});

test('السيرفر قبل الطلب: بنحفظ الإجمالي اللي رجع من السيرفر', async () => {
  seedData();
  const { document, storage } = loadPage('cod.html');
  signedIn(storage);
  writeSessionToken(storage, 'tok-test-0123456789abcdef');
  const result = await submitOrder({
    document, storage, onDone: () => {},
    fetchImpl: serviceReply({ ok: true, id: 'R-TEST', subtotal: 200, total: 225 }),
  }, 'cod');
  assert.equal(result.ok, true);
  const [order] = readOrders(storage);
  assert.equal(order.subtotal, 200);
  assert.equal(order.total, 225);
});

test('ضغطتين ورا بعض = طلب واحد', async () => {
  seedData();
  const { document, storage } = loadPage('cod.html');
  signedIn(storage);
  writeSessionToken(storage, 'tok-test-0123456789abcdef');
  const env = { document, storage, onDone: () => {}, fetchImpl: serviceReply({ ok: true, id: 'R-TEST' }) };
  const [first, second] = await Promise.all([submitOrder(env, 'cod'), submitOrder(env, 'cod')]);
  assert.equal(first.ok, true);
  assert.equal(second.reason, 'pending');
  assert.equal(readOrders(storage).length, 1);
});

/* ===== ٧) تفاصيل الطلب من السيرفر ===== */

const SERVER_ORDER = {
  id: 'R-SRV00001',
  createdAt: '2026-12-15T10:00:00.000Z',
  status: 'preparing',
  payment: 'cod',
  address: { name: 'وائل', phone: '01111111111', city: 'طنطا', address: 'شارع ٥' },
  items: [{ id: 'p-1', name: 'تورتة', price: 100, qty: 2 }],
  subtotal: 200,
  delivery: 25,
  deliveryKnown: true,
  priceOnConfirm: false,
  total: 225,
};

test('صفحة تفاصيل الطلب بتقرا من السيرفر مش من الجهاز', async () => {
  seedData();
  const { document, storage } = loadPage('order.html');
  signIn(storage, { phone: '01027478579', role: 'customer', name: 'وائل' });
  writeSessionToken(storage, 'tok-test-0123456789abcdef');
  const id = await initOrder({
    document, storage, load: noLoad, search: '?id=R-SRV00001',
    fetchImpl: serviceReply({ ok: true, order: SERVER_ORDER }),
  });
  assert.equal(id, 'R-SRV00001');
  const text = document.querySelector('#order').textContent;
  assert.match(text, /R-SRV00001/);
  assert.match(text, /٢٢٥ ج\.م/, 'الإجمالي من السيرفر');
  assert.match(text, /200 ج\.م/, 'سطر الصنف محسوب من السيرفر');
  assert.equal(readOrders(storage).length, 0, 'مفيش نسخة محلية مطلوبة');
});

test('طلب مش بتاع صاحب الجلسة: صفحة الطلب بتقول مش موجود', async () => {
  seedData();
  const { document, storage } = loadPage('order.html');
  signIn(storage, { phone: '01027478579', role: 'customer', name: 'وائل' });
  writeSessionToken(storage, 'tok-test-0123456789abcdef');
  await initOrder({
    document, storage, load: noLoad, search: '?id=R-OTHER001',
    fetchImpl: serviceReply({ ok: false, code: 'notfound', error: 'الطلب مش موجود في حسابك.' }),
  });
  assert.match(document.querySelector('#order').textContent, /مش موجود/);
});

test('طلباتي: الإجمالي من السيرفر، والجلسة المنتهية بتسيب بوابة الدخول', async () => {
  seedData();
  const { document, storage } = loadPage('orders.html');
  signIn(storage, { phone: '01027478579', role: 'customer', name: 'وائل' });
  writeSessionToken(storage, 'tok-test-0123456789abcdef');
  await initOrders({
    document, storage, load: noLoad,
    fetchImpl: serviceReply({ ok: true, orders: [SERVER_ORDER] }),
  });
  const text = document.querySelector('#orders-list').textContent;
  assert.match(text, /R-SRV00001/);
  assert.match(text, /٢٢٥ ج\.م/);

  const expired = loadPage('orders.html');
  signIn(expired.storage, { phone: '01027478579', role: 'customer', name: 'وائل' });
  writeSessionToken(expired.storage, 'tok-test-0123456789abcdef');
  await initOrders({
    document: expired.document, storage: expired.storage, load: noLoad,
    fetchImpl: serviceReply({ ok: false, code: 'session', sessionExpired: true }),
  });
  assert.equal(readSession(expired.storage), null);
  assert.equal(expired.document.querySelector('#login-required').hidden, false);
});

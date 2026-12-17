import test from 'node:test';
import assert from 'node:assert/strict';
import { loadPage, noLoad } from '../helpers/dom.mjs';
import { addOrder, signIn } from '../../assets/js/store.js';
import { init } from '../../assets/js/pages/order.js';

const ORDER = {
  id: 'DEMO-1002', createdAt: '2026-01-02T10:00:00.000Z',
  items: [{ id: 'p-02', name: 'تيشيرت أساسي', price: 180, qty: 2 }],
  subtotal: 360, delivery: 25, total: 385,
  address: { name: 'اسم تجريبي', phone: '01000000000', city: 'city-2', address: 'عنوان تجريبي ٥', notes: '' },
  payment: 'wallet', account: null, status: 'new',
};

test('تفاصيل الطلب: بدون دخول لا تظهر البيانات', async () => {
  const { document, storage } = loadPage('order.html');
  const id = await init({ document, storage, load: noLoad, search: '?id=DEMO-1002' });
  assert.equal(id, null);
  assert.equal(document.querySelector('#login-required').hidden, false);
});

test('تفاصيل الطلب: تعرض العناصر والإجمالي والخط الزمني', async () => {
  const { document, storage } = loadPage('order.html');
  signIn(storage, { phone: '01000000000' });
  addOrder(storage, ORDER);
  const id = await init({ document, storage, load: noLoad, search: '?id=DEMO-1002' });

  assert.equal(id, 'DEMO-1002');
  const text = document.querySelector('#order').textContent;
  assert.match(text, /DEMO-1002/);
  assert.match(text, /٣٨٥/);
  assert.equal(document.querySelectorAll('#order .timeline .step').length, 6);
  assert.equal(document.querySelector('#order .timeline .step.now') !== null, true);
});

test('تفاصيل الطلب: رقم غير موجود يعطي رسالة', async () => {
  const { document, storage } = loadPage('order.html');
  signIn(storage, { phone: '01000000000' });
  const id = await init({ document, storage, load: noLoad, search: '?id=DEMO-7777' });
  assert.equal(id, null);
  assert.match(document.querySelector('#order').textContent, /الطلب غير موجود/);
});

test('تتبع الطلب: بلوك المندوب بالاسم والرقم + اتصال وواتساب', async () => {
  const { document, storage } = loadPage('order.html');
  signIn(storage, { phone: '01000000000' });
  addOrder(storage, { ...ORDER, id: 'DEMO-1003', status: 'delivering', courierName: 'محمد المندوب', courierPhone: '01098765432' });
  await init({ document, storage, load: noLoad, search: '?id=DEMO-1003' });

  const block = document.querySelector('#order-courier');
  assert.ok(block, 'بلوك المندوب لازم يظهر');
  assert.match(block.textContent, /محمد المندوب/);
  assert.match(block.textContent, /01098765432/);
  assert.equal(document.querySelector('#order-call').getAttribute('href'), 'tel:01098765432');
  assert.equal(document.querySelector('#order-whatsapp').getAttribute('href'), 'https://wa.me/201098765432');
});

test('تتبع الطلب: مفيش بلوك مندوب لو الطلب لسه ما خرجش', async () => {
  const { document, storage } = loadPage('order.html');
  signIn(storage, { phone: '01000000000' });
  addOrder(storage, { ...ORDER, id: 'DEMO-1004', status: 'preparing', courierName: '', courierPhone: '' });
  await init({ document, storage, load: noLoad, search: '?id=DEMO-1004' });
  assert.equal(document.querySelector('#order-courier'), null);
});

test('تتبع الطلب: بلوك المندوب فيه الاسم والرقم وخط السير', async () => {
  const { document, storage } = loadPage('order.html');
  signIn(storage, { phone: '01000000000' });
  addOrder(storage, { ...ORDER, id: 'DEMO-1005', status: 'delivering', courierName: 'محمد', courierPhone: '01098765432', courierRoute: 'ميت الديبة — شارع المستشفى' });
  await init({ document, storage, load: noLoad, search: '?id=DEMO-1005' });
  const block = document.querySelector('#order-courier');
  assert.match(block.textContent, /محمد/);
  assert.match(block.textContent, /01098765432/);
  assert.match(block.textContent, /خط السير/);
  assert.match(block.textContent, /ميت الديبة — شارع المستشفى/);
});

test('كل حالات الطلب بتظهر صح في «طلباتي» والتفاصيل، بما فيها الخروج القديم والإلغاء', async () => {
  const { renderOrder } = await import('../../assets/js/pages/order.js');
  const { renderOrders } = await import('../../assets/js/pages/orders.js');
  const detail = loadPage('order.html');
  const list = loadPage('orders.html');
  signIn(detail.storage, { phone: '01000000000' });
  signIn(list.storage, { phone: '01000000000' });
  const fixtures = [
    ['new', 'تم استلام الطلب', 'جديد'], ['confirmed', 'تم تأكيد الطلب'],
    ['preparing', 'قيد التجهيز'], ['ready', 'الطلب جاهز'],
    ['out', 'في الطريق'], ['delivering', 'في الطريق'], ['مع المندوب', 'في الطريق'],
    ['delivered', 'تم التسليم'], ['cancelled', 'تم إلغاء الطلب'], ['canceled', 'تم إلغاء الطلب'],
    ['حالة غير معروفة', 'الحالة غير متاحة'],
  ];
  for (const [status, label, listLabel] of fixtures) {
    const order = { ...ORDER, status, courierPhone: '01000000000' };
    renderOrders({ ...list, orders: [order] });
    // الطلب المسلَّم بيختفي من «طلباتي» (زي ما وائل طلب) — بنتأكد إنه مش موجود.
    if (status === 'delivered') {
      assert.equal(list.document.querySelector('#orders-list .pill'), null, status);
    } else {
      assert.equal(list.document.querySelector('#orders-list .pill').textContent, listLabel || label, status);
    }
    renderOrder({ ...detail, order });
    assert.equal(detail.document.querySelector('#order .pill').textContent, label, status);
    const current = detail.document.querySelector('#order .timeline .step.now .strong');
    if (['cancelled', 'canceled', 'حالة غير معروفة'].includes(status)) assert.equal(current, null, status);
    else assert.equal(current.textContent, label, status);
    if (status === 'cancelled') assert.equal(detail.document.querySelector('#order-courier'), null);
  }
});

/* ===== زرار «تم التسليم» ===== */

import { confirmDelivered } from '../../assets/js/pages/order.js';
import { readOrders, writeOrders, writeSessionToken } from '../../assets/js/store.js';
import { chooseArea } from '../../assets/js/data/areas.js';

function seedDeliverOrder(storage, status) {
  signIn(storage, { phone: '01000000001', name: 'عميل', role: 'customer' });
  writeOrders(storage, [{
    id: 'R-DLV00001',
    code: 'ROS#0007',
    status,
    items: [{ id: '1', name: 'تورتة', price: 10, qty: 1 }],
    subtotal: 10,
    delivery: 15,
    total: 25,
    payment: 'cod',
    address: { name: 'عميل', phone: '01000000001', city: 'كفر الشيخ', address: 'شارع' },
  }]);
}

test('الزرار مقفول قبل «في الطريق»', async () => {
  const { document, storage } = loadPage('order.html');
  seedDeliverOrder(storage, 'new');
  writeSessionToken(storage, 'tok-test-0123456789abcdef');
  let calls = 0;
  const order = await init({ document, storage, load: noLoad, search: '?id=R-DLV00001', token: 'tok', loadOrder: async () => null, deliverRequest: async () => { calls += 1; return { ok: true }; } });
  assert.ok(order);
  const button = document.querySelector('#order-deliver');
  assert.ok(button, 'الزرار موجود');
  assert.equal(button.getAttribute('aria-disabled'), 'true');
  const result = await confirmDelivered({ document, storage, deliverRequest: async () => { calls += 1; return { ok: true }; } });
  assert.equal(result.locked, true);
  assert.equal(calls, 0, 'مفيش أي نداء للخدمة والزرار مقفول');
});

test('الزرار بيسجل التسليم لما الحالة «في الطريق» والطلب بيتحول «تم التسليم»', async () => {
  const { document, storage } = loadPage('order.html');
  seedDeliverOrder(storage, 'delivering');
  writeSessionToken(storage, 'tok-test-0123456789abcdef');
  await init({ document, storage, load: noLoad, search: '?id=R-DLV00001', token: 'tok', loadOrder: async () => null, deliverRequest: async () => ({ ok: true }) });
  const button = document.querySelector('#order-deliver');
  assert.equal(button.getAttribute('aria-disabled'), null, 'الزرار مفتوح');
  const result = await confirmDelivered({ document, storage, deliverRequest: async () => ({ ok: true, status: 'delivered' }) });
  assert.equal(result.ok, true);
  assert.match(button.textContent, /تم التسليم/);
  assert.equal(readOrders(storage)[0].status, 'delivered', 'الحالة اتحفظت محليًا');
});

test('لو الخدمة رفضت أو النت قطع: رسالة عربية والحالة ما بتتغيرش', async () => {
  const { document, storage } = loadPage('order.html');
  seedDeliverOrder(storage, 'delivering');
  writeSessionToken(storage, 'tok-test-0123456789abcdef');
  await init({ document, storage, load: noLoad, search: '?id=R-DLV00001', token: 'tok', loadOrder: async () => null, deliverRequest: async () => ({ ok: true }) });
  const result = await confirmDelivered({ document, storage, deliverRequest: async () => { throw new Error('offline'); } });
  assert.equal(result.ok, false);
  assert.match(document.querySelector('#order-deliver-note').textContent, /جرّب تاني/);
  assert.equal(readOrders(storage)[0].status, 'delivering', 'الحالة زي ما هي');
});

test('صفحة الطلب: الهيكل بيفضل ظاهر لحد ما الطلب يرسم (مش صفحة فاضية)', async () => {
  const { document, storage } = loadPage('order.html');
  let release;
  const pending = new Promise((resolve) => { release = resolve; });
  const running = init({
    document,
    storage,
    load: noLoad,
    search: '?id=R-WAIT1',
    loadOrder: () => pending,
  });
  await new Promise((resolve) => setTimeout(resolve, 20));
  const skeleton = document.querySelector('#order-skeleton');
  assert.equal(skeleton.hidden, false, 'الهيكل ظاهر والطلب لسه بيتحمّل');
  release({ ok: true, order: { id: 'R-WAIT1', code: 'ROS#0777', status: 'new', items: [], subtotal: 10, delivery: 30, total: 40, address: { name: 'عميل', phone: '01000000000', city: 'الطويله', address: 'شارع' } } });
  await running;
  assert.equal(skeleton.hidden, true, 'الهيكل بيتشال بعد ما الطلب يظهر');
});

test('بعد «تم التسليم»: خط الزمن كله «تم» مش «في الانتظار»', async () => {
  const { dom, document, storage } = loadPage('order.html');
  seedDeliverOrder(storage, 'out');
  writeSessionToken(storage, 'tok-test-0123456789abcdef');
  await init({ document, storage, load: noLoad, search: '?id=R-DLV00001', token: 't', loadOrder: async () => ({ ok: true, order: { id: 'R-DLV00001', code: 'ROS#0007', status: 'out', items: [{ id: '1', name: 'تورتة', price: 10, qty: 1 }], subtotal: 10, delivery: 15, total: 25, address: { name: 'عميل', phone: '01000000001', city: 'الطويله', address: 'شارع' } } }) });
  await confirmDelivered({ document, storage, deliverRequest: async () => ({ ok: true, status: 'delivered' }) });
  const waiting = [...document.querySelectorAll('#order .timeline .step .muted.small')].filter((el) => /في الانتظار/.test(el.textContent));
  assert.equal(waiting.length, 0);
});

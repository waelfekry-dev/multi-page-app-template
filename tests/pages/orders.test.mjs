import test from 'node:test';
import assert from 'node:assert/strict';
import { loadPage, noLoad } from '../helpers/dom.mjs';
import { addOrder, signIn } from '../../assets/js/store.js';
import { init, renderOrders } from '../../assets/js/pages/orders.js';

const ORDER = {
  id: 'DEMO-1001', createdAt: '2026-01-01T10:00:00.000Z',
  items: [{ id: 'p-01', name: 'عنصر', price: 100, qty: 1 }],
  subtotal: 100, delivery: 25, total: 125,
  address: { name: 'اسم', phone: '01000000000', city: 'city-1', address: 'عنوان تجريبي', notes: '' },
  payment: 'cod', account: null, status: 'new',
};

test('طلباتي: بدون دخول تعرض دعوة لتسجيل الدخول', async () => {
  const { document, storage } = loadPage('orders.html');
  const result = await init({ document, storage, load: noLoad });
  assert.equal(result.session, null);
  assert.equal(document.querySelector('#login-required').hidden, false);
  assert.equal(document.querySelector('#orders-list').hidden, true);
});

test('طلباتي: بعد الدخول تعرض الطلبات وحالتها', async () => {
  const { document, storage } = loadPage('orders.html');
  signIn(storage, { phone: '01000000000' });
  addOrder(storage, ORDER);
  const result = await init({ document, storage, load: noLoad });

  assert.equal(result.orders, 1);
  assert.equal(document.querySelectorAll('#orders-list .list-row').length, 1);
  assert.equal(document.querySelector('#orders-list .list-row').getAttribute('href'), 'order.html?id=DEMO-1001');
  assert.match(document.querySelector('#orders-list').textContent, /جديد/);
});

test('طلباتي: دخول بدون طلبات يعرض حالة فارغة', async () => {
  const { document, storage } = loadPage('orders.html');
  signIn(storage, { phone: '01000000000' });
  const result = await init({ document, storage, load: noLoad });
  assert.equal(result.orders, 0);
  assert.match(document.querySelector('#orders-empty').textContent, /لا توجد طلبات/);
});

test('«طلباتي»: الطلب اللي اتسلّم بيختفي خالص', async () => {
  const { document, storage } = loadPage('orders.html');
  signIn(storage, { phone: '01000000001', role: 'customer', name: 'عميل' });
  renderOrders({ document, storage, orders: [
    { id: 'R-A', code: 'ROS#0001', status: 'delivering', items: [{ id: 'p', qty: 1 }], total: 40 },
    { id: 'R-B', code: 'ROS#0002', status: 'delivered', items: [{ id: 'p', qty: 1 }], total: 40 },
  ] });
  const text = document.querySelector('#orders-list').textContent;
  assert.match(text, /ROS#0001/);
  assert.doesNotMatch(text, /ROS#0002/);
});

test('«طلباتي»: لو كل الطلبات اتسلّمت تظهر رسالة واضحة', async () => {
  const { document, storage } = loadPage('orders.html');
  signIn(storage, { phone: '01000000001', role: 'customer', name: 'عميل' });
  renderOrders({ document, storage, orders: [{ id: 'R-B', code: 'ROS#0002', status: 'delivered', items: [{ id: 'p', qty: 1 }], total: 40 }] });
  assert.match(document.querySelector('#orders-empty').textContent, /اتسلمت/);
});

test('طلباتي: الطلب «تم التسليم» بالعربي بيختفي زي delivered بالظبط', async () => {
  const { renderOrders } = await import('../../assets/js/pages/orders.js');
  const { loadPage } = await import('../helpers/dom.mjs');
  const { signIn } = await import('../../assets/js/store.js');
  const { document, storage } = loadPage('orders.html');
  signIn(storage, { phone: '01000000001', role: 'customer' });
  const result = renderOrders({
    document,
    storage,
    orders: [
      { id: 'A1', status: 'delivered', items: [], total: 50 },
      { id: 'A2', status: 'تم التسليم', items: [], total: 60 },
      { id: 'A3', status: 'تم التوصيل', items: [], total: 70 },
      { id: 'A4', status: 'قيد التجهيز', items: [], total: 80 },
    ],
  });
  assert.equal(result.orders, 1, 'بس الطلب اللي لسه شغال');
  assert.match(document.querySelector('#orders-list').textContent, /A4/);
  assert.doesNotMatch(document.querySelector('#orders-list').textContent, /A1|A2|A3/);
});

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
  assert.match(text, /385\.00/);
  assert.equal(document.querySelectorAll('#order .timeline .step').length, 4);
  assert.equal(document.querySelector('#order .timeline .step.now') !== null, true);
});

test('تفاصيل الطلب: رقم غير موجود يعطي رسالة', async () => {
  const { document, storage } = loadPage('order.html');
  signIn(storage, { phone: '01000000000' });
  const id = await init({ document, storage, load: noLoad, search: '?id=DEMO-7777' });
  assert.equal(id, null);
  assert.match(document.querySelector('#order').textContent, /الطلب غير موجود/);
});

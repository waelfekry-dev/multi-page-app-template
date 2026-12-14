import test from 'node:test';
import assert from 'node:assert/strict';
import { loadPage, noLoad } from '../helpers/dom.mjs';
import { addOrder } from '../../assets/js/store.js';
import { init } from '../../assets/js/pages/order-confirmation.js';

const ORDER = {
  id: 'DEMO-1001',
  createdAt: '2026-01-01T10:00:00.000Z',
  items: [{ id: 'p-01', name: 'قميص قطن كلاسيكي', price: 320, qty: 2 }],
  subtotal: 640,
  delivery: 25,
  total: 665,
  address: { name: 'اسم تجريبي', phone: '01000000000', city: 'city-1', address: 'شارع تجريبي ١٢', notes: '' },
  payment: 'cod',
  account: null,
  status: 'new',
};

test('تأكيد الطلب: يعرض رقم الطلب والإجمالي', async () => {
  const { document, storage } = loadPage('order-confirmation.html');
  addOrder(storage, ORDER);
  const id = await init({ document, storage, load: noLoad, search: '?order=DEMO-1001' });

  assert.equal(id, 'DEMO-1001');
  assert.equal(document.querySelector('#confirmation').dataset.state, 'done');
  assert.match(document.querySelector('#confirmation').textContent, /DEMO-1001/);
  assert.match(document.querySelector('#confirmation').textContent, /665\.00/);
});

test('تأكيد الطلب: رقم غير موجود يعرض حالة واضحة', async () => {
  const { document, storage } = loadPage('order-confirmation.html');
  const id = await init({ document, storage, load: noLoad, search: '?order=DEMO-9999' });
  assert.equal(id, null);
  assert.equal(document.querySelector('#confirmation').dataset.state, 'missing');
  assert.match(document.querySelector('#confirmation').textContent, /لا يوجد طلب/);
});

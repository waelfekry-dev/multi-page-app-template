import test from 'node:test';
import assert from 'node:assert/strict';
import { loadPage, noLoad } from '../helpers/dom.mjs';
import { addOrder } from '../../assets/js/store.js';
import { init } from '../../assets/js/pages/order-confirmation.js';
import { chooseArea } from '../../assets/js/data/areas.js';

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
  assert.match(document.querySelector('#confirmation').textContent, /٦٦٥/);
});

test('تأكيد الطلب: رقم غير موجود يعرض حالة واضحة', async () => {
  const { document, storage } = loadPage('order-confirmation.html');
  const id = await init({ document, storage, load: noLoad, search: '?order=DEMO-9999' });
  assert.equal(id, null);
  assert.equal(document.querySelector('#confirmation').dataset.state, 'missing');
  assert.match(document.querySelector('#confirmation').textContent, /لا يوجد طلب/);
});

test('التأكيد: طلب على منطقة توصيل من غير إجمالي من الخادم ما يعرضش رقم أقل', async () => {
  const { document, storage } = loadPage('order-confirmation.html');
  const order = {
    id: 'R-CONF1', code: 'ROS#0099', status: 'new', payment: 'cod',
    items: [{ id: 'p', name: 'تورتة', price: 9, qty: 1 }],
    subtotal: 19.5, total: null, area: 'الطويله',
    address: { name: 'عميل', phone: '01000000000', city: 'الطويله', address: 'شارع' },
  };
  addOrder(storage, order);
  await init({ document, storage, load: noLoad, search: '?order=R-CONF1' });
  const text = document.body.textContent;
  assert.match(text, /عند التأكيد/);
  assert.doesNotMatch(text, /19\.5/);
});

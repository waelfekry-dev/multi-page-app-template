import test from 'node:test';
import assert from 'node:assert/strict';
import { loadPage, click, noLoad } from '../helpers/dom.mjs';
import { asDriver, withOrder } from '../helpers/roles.mjs';
import { findOrder } from '../../assets/js/store.js';
import { init } from '../../assets/js/pages/driver-delivery.js';

test('تفاصيل التوصيل: تعرض العميل والعنوان والمبلغ', async () => {
  const { document, storage } = loadPage('driver-delivery.html');
  asDriver(storage);
  withOrder(storage);
  const result = await init({ document, storage, load: noLoad, search: '?id=DEMO-1001' });
  assert.equal(result.order, 'DEMO-1001');
  assert.match(document.querySelector('#delivery').textContent, /665\.00/);
});

test('تفاصيل التوصيل: زر تم التسليم يغيّر حالة الطلب', async () => {
  const { dom, document, storage } = loadPage('driver-delivery.html');
  asDriver(storage);
  withOrder(storage);
  await init({ document, storage, load: noLoad, search: '?id=DEMO-1001' });
  click(dom, document.querySelector('[data-action="markDelivered"]'));
  assert.equal(findOrder(storage, 'DEMO-1001').status, 'delivered');
  assert.match(document.querySelector('#delivery').textContent, /تم التسليم/);
});

test('تفاصيل التوصيل: رقم غير موجود يعطي رسالة', async () => {
  const { document, storage } = loadPage('driver-delivery.html');
  asDriver(storage);
  const result = await init({ document, storage, load: noLoad, search: '?id=DEMO-0000' });
  assert.equal(result.order, null);
  assert.match(document.querySelector('#delivery').textContent, /الطلب غير موجود/);
});

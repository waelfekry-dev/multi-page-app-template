import test from 'node:test';
import assert from 'node:assert/strict';
import { loadPage, noLoad } from '../helpers/dom.mjs';
import { asDriver, withOrder } from '../helpers/roles.mjs';
import { init } from '../../assets/js/pages/driver-home.js';

test('توصيلاتي: تعرض الطلبات المفتوحة بروابط تفاصيلها', async () => {
  const { document, storage } = loadPage('driver-home.html');
  asDriver(storage);
  withOrder(storage);
  const result = await init({ document, storage, load: noLoad });
  assert.equal(result.deliveries, 1);
  assert.equal(document.querySelector('#driver-orders .list-row').getAttribute('href'), 'driver-delivery.html?id=DEMO-1001');
});

test('توصيلاتي: حالة فارغة بدون توصيلات', async () => {
  const { document, storage } = loadPage('driver-home.html');
  asDriver(storage);
  const result = await init({ document, storage, load: noLoad });
  assert.equal(result.deliveries, 0);
  assert.match(document.querySelector('#driver-empty').textContent, /لا توصيلات/);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import { loadPage, click, noLoad } from '../helpers/dom.mjs';
import { asOwner, withOrder } from '../helpers/roles.mjs';
import { readOrders } from '../../assets/js/store.js';
import { init } from '../../assets/js/pages/owner-orders.js';

test('طلبات المحل: تعرض الطلبات وتقدّم الحالة', async () => {
  const { dom, document, storage } = loadPage('owner-orders.html');
  asOwner(storage);
  withOrder(storage);
  const result = await init({ document, storage, load: noLoad });

  assert.equal(result.orders, 1);
  assert.match(document.querySelector('#owner-orders').textContent, /جديد/);
  click(dom, document.querySelector('[data-action="advanceStatus"]'));
  assert.equal(readOrders(storage)[0].status, 'preparing');
  assert.match(document.querySelector('#owner-orders').textContent, /قيد التجهيز/);
});

test('طلبات المحل: حالة فارغة بدون طلبات', async () => {
  const { document, storage } = loadPage('owner-orders.html');
  asOwner(storage);
  const result = await init({ document, storage, load: noLoad });
  assert.equal(result.orders, 0);
  assert.match(document.querySelector('#owner-empty').textContent, /لا توجد طلبات/);
});

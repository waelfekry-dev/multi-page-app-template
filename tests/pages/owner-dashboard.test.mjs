import test from 'node:test';
import assert from 'node:assert/strict';
import { loadPage, noLoad } from '../helpers/dom.mjs';
import { asOwner, withOrder } from '../helpers/roles.mjs';
import { init } from '../../assets/js/pages/owner-dashboard.js';

test('لوحة التحكم: صاحب المحل يرى الأرقام وأحدث الطلبات', async () => {
  const { document, storage } = loadPage('owner-dashboard.html');
  asOwner(storage);
  withOrder(storage);
  const result = await init({ document, storage, load: noLoad });

  assert.equal(result.allowed, true);
  assert.equal(result.orders, 1);
  assert.equal(document.querySelector('#stat-orders').textContent, '1');
  assert.equal(document.querySelector('#stat-revenue').textContent, '665.00 ج.م');
  assert.equal(document.querySelectorAll('#owner-recent .list-row').length, 1);
});

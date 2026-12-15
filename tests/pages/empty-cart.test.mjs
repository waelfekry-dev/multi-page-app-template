import test from 'node:test';
import assert from 'node:assert/strict';
import { loadPage, click, noLoad } from '../helpers/dom.mjs';
import { addToCart, readCart } from '../../assets/js/store.js';
import { init } from '../../assets/js/pages/empty-cart.js';

test('تفريغ السلة: بيعرض عدد الأصناف وبيأكد قبل التنفيذ', async () => {
  const { dom, document, storage } = loadPage('empty-cart.html');
  addToCart(storage, 'p-01', 2);
  await init({ document, storage, load: noLoad });
  assert.equal(document.querySelector('#ec-count-label').textContent, 'صنفين');
  assert.equal(readCart(storage).length, 1, 'مفيش تفريغ قبل التأكيد');
  click(dom, document.querySelector('[data-action="confirmEmpty"]'));
  assert.deepEqual(readCart(storage), []);
  assert.equal(document.querySelector('#ec-done').hidden, false);
});

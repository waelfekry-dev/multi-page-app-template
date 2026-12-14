import test from 'node:test';
import assert from 'node:assert/strict';
import { loadPage, click } from '../helpers/dom.mjs';
import { addToCart, readCart } from '../../assets/js/store.js';
import { init, cartTotal } from '../../assets/js/pages/cart.js';

test('السلة: تعرض الأسطر والإجمالي من التخزين', () => {
  const { document, storage } = loadPage('cart.html');
  addToCart(storage, 'demo-1', 2);
  addToCart(storage, 'demo-2', 1);

  const rows = init({ document, storage });

  assert.equal(rows, 2);
  assert.equal(document.querySelectorAll('#cart-rows tr').length, 2);
  assert.equal(cartTotal(storage), 25 * 2 + 40);
  assert.equal(document.querySelector('#cart-total').textContent, '90.00 $');
  assert.equal(document.querySelector('#cart').dataset.state, 'filled');
});

test('السلة: زر الإزالة يحذف السطر ويحدّث العداد', () => {
  const { dom, document, storage } = loadPage('cart.html');
  addToCart(storage, 'demo-1', 1);
  addToCart(storage, 'demo-2', 1);
  init({ document, storage });

  click(dom, document.querySelector('#cart-rows tr[data-item-id="demo-2"] [data-action="removeLine"]'));

  assert.equal(readCart(storage).length, 1);
  assert.equal(document.querySelectorAll('#cart-rows tr').length, 1);
  assert.equal(document.querySelector('[data-cart-badge]').textContent, '1');
});

test('السلة: تفريغ السلة يعرض حالة فارغة', () => {
  const { dom, document, storage } = loadPage('cart.html');
  addToCart(storage, 'demo-3', 1);
  init({ document, storage });

  click(dom, document.querySelector('[data-action="clearAll"]'));

  assert.equal(readCart(storage).length, 0);
  assert.equal(document.querySelector('#cart').dataset.state, 'empty');
  assert.equal(document.querySelector('#cart-empty').hidden, false);
});

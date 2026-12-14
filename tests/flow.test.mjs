import test from 'node:test';
import assert from 'node:assert/strict';
import { loadPage, click } from './helpers/dom.mjs';
import { readCart } from '../assets/js/store.js';
import { init as initItems } from '../assets/js/pages/items.js';
import { init as initCart } from '../assets/js/pages/cart.js';

test('تدفق كامل: إضافة من صفحة العناصر ثم مراجعة السلة ثم إتمام الطلب', () => {
  const items = loadPage('items.html');
  initItems({ document: items.document, storage: items.storage });

  const addButtons = items.document.querySelectorAll('[data-action="addToCartFromCard"]');
  click(items.dom, addButtons[3]);
  click(items.dom, addButtons[3]);
  click(items.dom, addButtons[1]);

  assert.equal(readCart(items.storage).length, 2);
  assert.equal(items.document.querySelector('[data-cart-badge]').textContent, '3');

  // نقل نفس تخزين المتصفح إلى صفحة السلة
  const cart = loadPage('cart.html');
  cart.storage.setItem('demo-app:cart', items.storage.getItem('demo-app:cart'));

  const rows = initCart({ document: cart.document, storage: cart.storage });
  assert.equal(rows, 2);
  assert.equal(cart.document.querySelectorAll('#cart-rows tr').length, 2);

  click(cart.dom, cart.document.querySelector('[data-action="checkout"]'));

  assert.equal(readCart(cart.storage).length, 0);
  assert.equal(cart.document.querySelector('#checkout-note').hidden, false);
  assert.equal(cart.document.querySelector('#cart').dataset.state, 'empty');
});

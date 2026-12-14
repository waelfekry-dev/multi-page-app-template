import test from 'node:test';
import assert from 'node:assert/strict';
import { loadPage, click } from '../helpers/dom.mjs';
import { readCart } from '../../assets/js/store.js';
import { DEMO_ITEMS } from '../../assets/js/data/items.js';
import { init } from '../../assets/js/pages/items.js';

test('العناصر: تعرض كل العناصر التجريبية', () => {
  const { document, storage } = loadPage('items.html');
  const count = init({ document, storage });

  assert.equal(count, DEMO_ITEMS.length);
  assert.equal(document.querySelectorAll('#items .card').length, DEMO_ITEMS.length);
  assert.equal(document.querySelector('main h1').textContent.trim(), 'العناصر');
});

test('العناصر: رابط التفاصيل يحمل رقم العنصر في المسار', () => {
  const { document, storage } = loadPage('items.html');
  init({ document, storage });
  const first = document.querySelector('#items .card');
  const link = first.querySelector('a');
  assert.equal(link.getAttribute('href'), `item.html?id=${DEMO_ITEMS[0].id}`);
});

test('العناصر: زر الإضافة يضيف للسلة ويحدّث العداد', () => {
  const { dom, document, storage } = loadPage('items.html');
  init({ document, storage });

  const button = document.querySelector('[data-action="addToCartFromCard"]');
  click(dom, button);
  click(dom, button);

  const cart = readCart(storage);
  assert.equal(cart.length, 1);
  assert.equal(cart[0].id, DEMO_ITEMS[0].id);
  assert.equal(cart[0].qty, 2);
  assert.equal(document.querySelector('[data-cart-badge]').textContent, '2');
  assert.equal(document.querySelector('#toast').textContent, 'تمت الإضافة إلى السلة');
});

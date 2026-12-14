import test from 'node:test';
import assert from 'node:assert/strict';
import { loadPage, click } from '../helpers/dom.mjs';
import { readCart } from '../../assets/js/store.js';
import { DEMO_ITEMS } from '../../assets/js/data/items.js';
import { init } from '../../assets/js/pages/item.js';

test('تفاصيل العنصر: تفتح العنصر المطلوب من الرابط مباشرة', () => {
  const { document, storage } = loadPage('item.html', { url: 'https://example.test/item.html?id=demo-2' });
  const item = init({ document, storage, search: '?id=demo-2' });

  assert.equal(item.id, 'demo-2');
  assert.equal(document.querySelector('#item').dataset.state, 'found');
  assert.equal(document.querySelector('#item h2').textContent.trim(), DEMO_ITEMS[1].name);
});

test('تفاصيل العنصر: رقم غير موجود يعطي رسالة ورابط رجوع', () => {
  const { document, storage } = loadPage('item.html');
  init({ document, storage, search: '?id=not-real' });

  assert.equal(document.querySelector('#item').dataset.state, 'missing');
  assert.match(document.querySelector('#item h2').textContent, /غير موجود/);
  assert.equal(document.querySelector('#item a').getAttribute('href'), 'items.html');
});

test('تفاصيل العنصر: زر الإضافة يضيف للسلة', () => {
  const { dom, document, storage } = loadPage('item.html');
  init({ document, storage, search: '?id=demo-5' });

  click(dom, document.querySelector('[data-action="addToCartFromDetail"]'));

  const cart = readCart(storage);
  assert.equal(cart.length, 1);
  assert.equal(cart[0].id, 'demo-5');
  assert.equal(document.querySelector('[data-cart-badge]').textContent, '1');
});

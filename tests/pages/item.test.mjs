import test from 'node:test';
import assert from 'node:assert/strict';
import { loadPage, click, noLoad } from '../helpers/dom.mjs';
import { readCart, readFavorites } from '../../assets/js/store.js';
import { findItem } from '../../assets/js/data/items.js';
import { init } from '../../assets/js/pages/item.js';

test('تفاصيل العنصر: تفتح العنصر من الرابط مباشرة', async () => {
  const { document, storage } = loadPage('item.html');
  const result = await init({ document, storage, load: noLoad, search: '?id=p-05' });

  assert.equal(result.item, 'p-05');
  assert.equal(document.querySelector('#item').dataset.state, 'found');
  assert.match(document.querySelector('#item').textContent, new RegExp(findItem('p-05').name));
});

test('تفاصيل العنصر: عداد الكمية يضبط ما يُضاف للسلة', async () => {
  const { dom, document, storage } = loadPage('item.html');
  await init({ document, storage, load: noLoad, search: '?id=p-05' });

  click(dom, document.querySelector('[data-action="incQty"]'));
  click(dom, document.querySelector('[data-action="incQty"]'));
  assert.equal(document.querySelector('#qty-value').textContent, '3');

  click(dom, document.querySelector('[data-action="addToCartFromDetail"]'));
  assert.deepEqual(readCart(storage), [{ id: 'p-05', qty: 3 }]);
});

test('تفاصيل العنصر: زر المفضلة يضيف ويحذف', async () => {
  const { dom, document, storage } = loadPage('item.html');
  await init({ document, storage, load: noLoad, search: '?id=p-02' });

  click(dom, document.querySelector('[data-action="toggleFavoriteFromDetail"]'));
  assert.deepEqual(readFavorites(storage), ['p-02']);
  click(dom, document.querySelector('[data-action="toggleFavoriteFromDetail"]'));
  assert.deepEqual(readFavorites(storage), []);
});

test('تفاصيل العنصر: رقم غير موجود يعطي رسالة', async () => {
  const { document, storage } = loadPage('item.html');
  const result = await init({ document, storage, load: noLoad, search: '?id=nope' });
  assert.equal(result.item, null);
  assert.equal(document.querySelector('#item').dataset.state, 'missing');
  assert.match(document.querySelector('#item').textContent, /العنصر غير موجود/);
});

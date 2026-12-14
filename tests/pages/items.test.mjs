import test from 'node:test';
import assert from 'node:assert/strict';
import { loadPage, noLoad } from '../helpers/dom.mjs';
import { ITEMS } from '../../assets/js/data/items.js';
import { init } from '../../assets/js/pages/items.js';

test('العناصر: تعرض كل العناصر وشرائح التصنيفات', async () => {
  const { document, storage } = loadPage('items.html');
  const cards = await init({ document, storage, load: noLoad });

  assert.equal(cards, ITEMS.length);
  assert.equal(document.querySelectorAll('#items .card').length, ITEMS.length);
  assert.equal(document.querySelectorAll('#items-chips .chip').length, 7);
});

test('العناصر: رابط كل بطاقة يحمل رقم العنصر', async () => {
  const { document, storage } = loadPage('items.html');
  await init({ document, storage, load: noLoad });
  const first = document.querySelector('#items .card a.card-link');
  assert.equal(first.getAttribute('href'), `item.html?id=${ITEMS[0].id}`);
});

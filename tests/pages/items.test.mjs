import test from 'node:test';
import assert from 'node:assert/strict';
import { loadPage, noLoad } from '../helpers/dom.mjs';
import { FIXTURE_ITEMS as ITEMS } from '../helpers/fixtures.mjs';
import { init } from '../../assets/js/pages/items.js';

test('العناصر: تعرض كل العناصر من غير شريط شرائح (التصنيفات في القائمة الجانبية)', async () => {
  const { document, storage } = loadPage('items.html');
  const cards = await init({ document, storage, load: noLoad });

  assert.equal(cards, ITEMS.length);
  assert.equal(document.querySelectorAll('#items .card').length, ITEMS.length);
  assert.equal(document.querySelector('#items-chips'), null, 'شريط الشرائح اتشال');
  assert.equal(document.querySelectorAll('.chip, .chips').length, 0);
  // مفيش فراغ مكانه: أول عنصر بعد الهيدر هو شبكة العناصر أو الهيكل
  const main = document.querySelector('main');
  assert.equal(main.firstElementChild.id === 'items' || main.firstElementChild.id === 'items-skeleton', true);
});

test('العناصر: رابط كل بطاقة يحمل رقم العنصر', async () => {
  const { document, storage } = loadPage('items.html');
  await init({ document, storage, load: noLoad });
  const first = document.querySelector('#items .card a.card-link');
  assert.equal(first.getAttribute('href'), `item.html?id=${ITEMS[0].id}`);
});

test('العناصر: رابط كل بطاقة يحمل رقم العنصر', async () => {
  const { document, storage } = loadPage('items.html');
  await init({ document, storage, load: noLoad });
  const first = document.querySelector('#items .card a.card-link');
  assert.equal(first.getAttribute('href'), `item.html?id=${ITEMS[0].id}`);
});


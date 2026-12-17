import test from 'node:test';
import assert from 'node:assert/strict';
import { loadPage, click, noLoad } from '../helpers/dom.mjs';
import { toggleFavorite } from '../../assets/js/store.js';
import { init } from '../../assets/js/pages/favorites.js';

test('المفضلة: حالة فارغة عندما لا شيء محفوظ', async () => {
  const { document, storage } = loadPage('favorites.html');
  const count = await init({ document, storage, load: noLoad });
  assert.equal(count, 0);
  assert.match(document.querySelector('#favorites').textContent, /لا شيء في المفضلة/);
});

test('المفضلة: تعرض ما حُفظ فقط', async () => {
  const { document, storage } = loadPage('favorites.html');
  toggleFavorite(storage, 'p-03');
  toggleFavorite(storage, 'p-09');
  const count = await init({ document, storage, load: noLoad });

  assert.equal(count, 2);
  assert.equal(document.querySelector('#favorites-count').textContent, '٢');
  const ids = [...document.querySelectorAll('#favorites .card')].map((card) => card.dataset.itemId);
  assert.deepEqual(ids, ['p-03', 'p-09']);
});

test('المفضلة: إزالة عنصر من البطاقة تحدّث الصفحة', async () => {
  const { dom, document, storage } = loadPage('favorites.html');
  toggleFavorite(storage, 'p-03');
  await init({ document, storage, load: noLoad });

  click(dom, document.querySelector('#favorites [data-action="toggleFavoriteFromCard"]'));
  assert.equal(document.querySelectorAll('#favorites .card').length, 0);
});

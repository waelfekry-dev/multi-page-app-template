import test from 'node:test';
import assert from 'node:assert/strict';
import { loadPage, noLoad } from '../helpers/dom.mjs';
import { itemsByCategory } from '../../assets/js/data/catalog.js';
import { init } from '../../assets/js/pages/category.js';

test('التصنيف: يعرض عناصر التصنيف المطلوب فقط', async () => {
  const { document, storage } = loadPage('category.html');
  const result = await init({ document, storage, load: noLoad, search: '?id=shoes' });

  assert.equal(result.category, 'shoes');
  assert.equal(result.cards, itemsByCategory('shoes').length);
  assert.match(document.querySelector('#category-head').textContent, /أحذية/);
});

test('التصنيف: رقم غير معروف يعطي حالة فارغة مع طريق رجوع', async () => {
  const { document, storage } = loadPage('category.html');
  const result = await init({ document, storage, load: noLoad, search: '?id=not-real' });

  assert.equal(result.category, null);
  assert.match(document.querySelector('#category-items').textContent, /التصنيف غير موجود/);
  assert.equal(document.querySelector('#category-items a').getAttribute('href'), 'categories.html');
});

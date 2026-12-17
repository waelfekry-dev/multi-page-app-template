import test from 'node:test';
import assert from 'node:assert/strict';
import { loadPage, noLoad } from '../helpers/dom.mjs';
import { FIXTURE_CATEGORIES as CATEGORIES } from '../helpers/fixtures.mjs';
import { init } from '../../assets/js/pages/categories.js';

test('التصنيفات: بطاقة لكل تصنيف برابط صفحته', async () => {
  const { document, storage } = loadPage('categories.html');
  const count = await init({ document, storage, load: noLoad });

  assert.equal(count, CATEGORIES.length);
  const links = [...document.querySelectorAll('#categories a')].map((a) => a.getAttribute('href'));
  assert.deepEqual(links, CATEGORIES.map((category) => `category.html?id=${category.id}`));
});

test('التصنيفات: كل بطاقة تعرض عدد عناصرها', async () => {
  const { document, storage } = loadPage('categories.html');
  await init({ document, storage, load: noLoad });
  assert.match(document.querySelector('#categories').textContent, /4 أصناف/);
});

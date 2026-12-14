import test from 'node:test';
import assert from 'node:assert/strict';
import { loadPage, click } from '../helpers/dom.mjs';
import { DEMO_ITEMS } from '../../assets/js/data/items.js';
import { init, filterItems } from '../../assets/js/pages/search.js';

test('البحث: يعرض كل النتائج قبل البحث', () => {
  const { document, storage } = loadPage('search.html');
  init({ document, storage });

  assert.equal(document.querySelectorAll('#results li').length, DEMO_ITEMS.length);
  assert.equal(document.querySelector('#results-count').textContent, String(DEMO_ITEMS.length));
});

test('البحث: زر البحث يفلتر ويكتب رابط الصفحة الصحيح', () => {
  const { dom, document, storage } = loadPage('search.html');
  init({ document, storage });

  document.querySelector('#q').value = 'عنصر';
  click(dom, document.querySelector('[data-action="runSearch"]'));

  assert.equal(document.querySelectorAll('#results li').length, DEMO_ITEMS.length);

  document.querySelector('#q').value = 'عنصر تجريبي ٣';
  click(dom, document.querySelector('[data-action="runSearch"]'));

  const results = document.querySelectorAll('#results li');
  assert.equal(results.length, 1);
  assert.equal(results[0].querySelector('a').getAttribute('href'), 'item.html?id=demo-3');
});

test('البحث: فلترة بفئة موجودة', () => {
  assert.equal(filterItems('فئة ب').length, 2);
  assert.equal(filterItems('').length, DEMO_ITEMS.length);
  assert.equal(filterItems('لا شيء بهذا الاسم').length, 0);
});

import { toArabicDigits } from '../../assets/js/ui.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { loadPage, noLoad } from '../helpers/dom.mjs';
import { FIXTURE_ITEMS as ITEMS } from '../helpers/fixtures.mjs';
import { init } from '../../assets/js/pages/search.js';

test('البحث: يعرض كل العناصر قبل الكتابة', async () => {
  const { document, storage } = loadPage('search.html');
  const count = await init({ document, storage, load: noLoad });
  assert.equal(count, ITEMS.length);
  assert.equal(document.querySelector('#results-count').textContent, toArabicDigits(ITEMS.length));
});

test('البحث: التصفية الفورية أثناء الكتابة', async () => {
  const { dom, document, storage } = loadPage('search.html');
  await init({ document, storage, load: noLoad });

  const input = document.querySelector('#q');
  input.value = 'حذاء';
  input.dispatchEvent(new dom.window.Event('input', { bubbles: true }));

  const cards = document.querySelectorAll('#results .card');
  assert.ok(cards.length >= 3, `عدد النتائج ${cards.length}`);
  assert.match(document.querySelector('#results-title').textContent, /حذاء/);
});

test('البحث: لا نتائج يعرض حالة فارغة', async () => {
  const { dom, document, storage } = loadPage('search.html');
  await init({ document, storage, load: noLoad });
  const input = document.querySelector('#q');
  input.value = 'كلمة غير موجودة إطلاقاً';
  input.dispatchEvent(new dom.window.Event('input', { bubbles: true }));

  assert.equal(document.querySelector('#results-count').textContent, '٠');
  assert.match(document.querySelector('#results').textContent, /مفيش نتائج بالكود أو الاسم/);
});

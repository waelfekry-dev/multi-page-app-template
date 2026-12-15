import test from 'node:test';
import assert from 'node:assert/strict';
import { loadPage, noLoad } from '../helpers/dom.mjs';
import { init } from '../../assets/js/pages/privacy.js';

test('الخصوصية: الصفحة بتفتح وفيها شرح البيانات ورابط الحذف', async () => {
  const { document, storage } = loadPage('privacy.html');
  await init({ document, storage, load: noLoad });
  const text = document.querySelector('main').textContent;
  assert.match(text, /البيانات اللي بنحتفظ بها/);
  assert.match(text, /الطلبات|الطلب/);
  assert.match(text, /واتساب/);
  assert.ok(document.querySelector('a[href="delete-data.html"]'), 'رابط صفحة حذف البيانات');
});

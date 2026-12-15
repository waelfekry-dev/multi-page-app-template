import test from 'node:test';
import assert from 'node:assert/strict';
import { loadPage, click } from '../helpers/dom.mjs';
import { init } from '../../assets/js/pages/clear-cache-confirm.js';

test('تأكيد مسح الذاكرة: بينفّذ ويعرض رسالة تم', async () => {
  const { dom, document, storage } = loadPage('clear-cache-confirm.html');
  storage.setItem('demo-app:catalog-cache', '{}');
  await init({ document, storage });
  click(dom, document.querySelector('[data-action="confirmCache"]'));
  assert.equal(document.querySelector('#cc-done').hidden, false);
  assert.equal(document.querySelector('#cc-wrap').hidden, true);
});

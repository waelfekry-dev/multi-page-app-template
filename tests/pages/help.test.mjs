import test from 'node:test';
import assert from 'node:assert/strict';
import { loadPage, noLoad } from '../helpers/dom.mjs';
import { init } from '../../assets/js/pages/help.js';

test('المساعدة: تعرض الأسئلة الشائعة وتعدّها', async () => {
  const { document, storage } = loadPage('help.html');
  const total = await init({ document, storage, load: noLoad });

  assert.equal(total, 5);
  assert.equal(document.querySelector('#faq-count').textContent, '5');
  assert.equal(document.querySelectorAll('#faq details').length, 5);
});

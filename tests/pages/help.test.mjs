import test from 'node:test';
import assert from 'node:assert/strict';
import { loadPage, noLoad } from '../helpers/dom.mjs';
import { init } from '../../assets/js/pages/help.js';

test('المساعدة: تعرض الأسئلة الشائعة وتعدّها', async () => {
  const { document, storage } = loadPage('help.html');
  const total = await init({ document, storage, load: noLoad });

  assert.equal(total, 6);
  assert.equal(document.querySelector('#faq-count').textContent, '6');
  assert.equal(document.querySelectorAll('#faq details').length, 6);
});

test('المساعدة: مفيش كلام عن «القالب» في صفحة بيشوفها الزبون', () => {
  const { document } = loadPage('help.html');
  assert.doesNotMatch(document.body.textContent, /القالب/);
  const { document: about } = loadPage('about.html');
  assert.doesNotMatch(about.body.textContent, /القالب/);
});

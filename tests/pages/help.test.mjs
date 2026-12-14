import test from 'node:test';
import assert from 'node:assert/strict';
import { loadPage } from '../helpers/dom.mjs';
import { init } from '../../assets/js/pages/help.js';

test('المساعدة: تعرض الأسئلة الشائعة وتعدّها', () => {
  const { document, storage } = loadPage('help.html');
  const total = init({ document, storage });

  assert.equal(total, 3);
  assert.equal(document.querySelectorAll('#faq details').length, 3);
  assert.equal(document.querySelector('#faq-count').textContent, '3');
  assert.equal(document.querySelector('main h1').textContent.trim(), 'المساعدة');
});

test('المساعدة: روابط الرجوع موجودة', () => {
  const { document, storage } = loadPage('help.html');
  init({ document, storage });
  const hrefs = [...document.querySelectorAll('main a[data-nav]')].map((link) => link.getAttribute('href'));
  assert.ok(hrefs.includes('index.html'));
  assert.ok(hrefs.includes('items.html'));
});

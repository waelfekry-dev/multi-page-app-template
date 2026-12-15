import test from 'node:test';
import assert from 'node:assert/strict';
import { loadPage, noLoad } from '../helpers/dom.mjs';
import { init } from '../../assets/js/pages/help.js';

test('المساعدة: تعرض الأسئلة الشائعة وتعدّها', async () => {
  const { document, storage } = loadPage('help.html');
  const total = await init({ document, storage, load: noLoad });

  const count = document.querySelectorAll('#faq details').length;
  assert.ok(count >= 8, 'الأسئلة الشائعة لازم تغطي الطلب والتوصيل والدفع والاسترجاع');
  assert.equal(total, count);
  assert.equal(document.querySelector('#faq-count').textContent, String(count));
  // أسئلة المحل الحقيقية مش أسئلة قالب.
  const text = document.querySelector('#faq').textContent;
  ['التوصيل', 'الاسترجاع', 'أدفع', 'عند الطلب'].forEach((word) => assert.match(text, new RegExp(word)));
});

test('المساعدة: مفيش كلام عن «القالب» في صفحة بيشوفها الزبون', () => {
  const { document } = loadPage('help.html');
  assert.doesNotMatch(document.body.textContent, /القالب/);
  const { document: about } = loadPage('about.html');
  assert.doesNotMatch(about.body.textContent, /القالب/);
});

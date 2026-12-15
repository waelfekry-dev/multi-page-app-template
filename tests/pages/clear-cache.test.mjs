import test from 'node:test';
import assert from 'node:assert/strict';
import { loadPage } from '../helpers/dom.mjs';
import { init } from '../../assets/js/pages/clear-cache.js';

test('مسح الذاكرة: صفحة شرح وبتودّي على صفحة التأكيد', async () => {
  const { document, storage } = loadPage('clear-cache.html');
  await init({ document, storage });
  const hrefs = [...document.querySelectorAll('main a[href]')].map((a) => a.getAttribute('href'));
  assert.ok(hrefs.includes('clear-cache-confirm.html'));
  assert.ok(hrefs.includes('delete-data.html'));
});

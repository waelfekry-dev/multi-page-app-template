import test from 'node:test';
import assert from 'node:assert/strict';
import { loadPage } from '../helpers/dom.mjs';
import { init } from '../../assets/js/pages/delete-data.js';

test('حذف البيانات: كل وظيفة ليها صفحتها وبنرجع خطوة واحدة', async () => {
  const { document, storage } = loadPage('delete-data.html');
  await init({ document, storage });
  const links = [...document.querySelectorAll('main a[href]')].map((a) => a.getAttribute('href'));
  assert.deepEqual(links, ['delete-data-confirm.html', 'clear-cache.html']);
  assert.equal(document.querySelectorAll('main button').length, 0, 'مفيش تأكيد مخفي جوه الصفحة');
});

import test from 'node:test';
import assert from 'node:assert/strict';
import { loadPage, click, noLoad } from '../helpers/dom.mjs';
import { asOwner } from '../helpers/roles.mjs';
import { readAvailability } from '../../assets/js/store.js';
import { ITEMS } from '../../assets/js/data/items.js';
import { init } from '../../assets/js/pages/owner-items.js';

test('أصناف المحل: تعرض كل الأصناف وحالتها', async () => {
  const { document, storage } = loadPage('owner-items.html');
  asOwner(storage);
  const result = await init({ document, storage, load: noLoad });
  assert.equal(result.items, ITEMS.length);
  assert.equal(document.querySelectorAll('#owner-items .list-row').length, ITEMS.length);
});

test('أصناف المحل: زر الإيقاف يخزّن حالة عدم التوفّر', async () => {
  const { dom, document, storage } = loadPage('owner-items.html');
  asOwner(storage);
  await init({ document, storage, load: noLoad });
  click(dom, document.querySelector('#owner-items [data-action="toggleAvailability"]'));
  assert.deepEqual(readAvailability(storage), ['p-01']);
  assert.match(document.querySelector('#owner-items').textContent, /غير متاح/);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { loadPage, ROOT, noLoad } from '../helpers/dom.mjs';
import { APP } from '../../assets/js/config.js';
import { init } from '../../assets/js/pages/about.js';

test('حول: تعرض الإصدار والوصف من الإعدادات', async () => {
  const { document, storage } = loadPage('about.html');
  const info = await init({ document, storage, load: noLoad });

  assert.equal(info.version, APP.version);
  assert.equal(document.querySelector('#app-version').textContent, APP.version);
  assert.equal(document.querySelector('#app-description').textContent, APP.description);
});

test('حول: لا يوجد أي اسم تطبيق', async () => {
  const { document, storage } = loadPage('about.html');
  await init({ document, storage, load: noLoad });
  assert.equal(document.querySelector('#app-name'), null);
  assert.equal(Object.prototype.hasOwnProperty.call(APP, 'name'), false);
});

test('حول: الإصدار يطابق package.json', () => {
  const pkg = JSON.parse(readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
  assert.equal(APP.version, pkg.version);
});

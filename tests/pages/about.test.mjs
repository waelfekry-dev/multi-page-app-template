import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { loadPage, ROOT } from '../helpers/dom.mjs';
import { APP } from '../../assets/js/config.js';
import { init } from '../../assets/js/pages/about.js';

test('حول: تعرض الاسم والإصدار من الإعدادات', () => {
  const { document, storage } = loadPage('about.html');
  const info = init({ document, storage });

  assert.equal(info.name, APP.name);
  assert.equal(document.querySelector('#app-name').textContent, APP.name);
  assert.equal(document.querySelector('#app-version').textContent, APP.version);
});

test('حول: الإصدار يطابق package.json', () => {
  const pkg = JSON.parse(readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
  assert.equal(APP.version, pkg.version);
});

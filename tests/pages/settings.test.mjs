import test from 'node:test';
import assert from 'node:assert/strict';
import { loadPage, click } from '../helpers/dom.mjs';
import { readSettings, writeSettings } from '../../assets/js/store.js';
import { init } from '../../assets/js/pages/settings.js';

test('الإعدادات: تعرض القيم المحفوظة', () => {
  const { document, storage } = loadPage('settings.html');
  writeSettings(storage, { dark: true, compact: false });

  init({ document, storage });

  assert.equal(document.querySelector('#set-dark').checked, true);
  assert.equal(document.querySelector('#set-compact').checked, false);
  assert.equal(document.body.classList.contains('dark'), true);
});

test('الإعدادات: الحفظ يخزّن ويطبق فوراً', () => {
  const { dom, document, storage } = loadPage('settings.html');
  init({ document, storage });

  document.querySelector('#set-dark').checked = true;
  document.querySelector('#set-compact').checked = true;
  click(dom, document.querySelector('[data-action="saveSettings"]'));

  assert.deepEqual(readSettings(storage), { dark: true, compact: true });
  assert.equal(document.body.classList.contains('dark'), true);
  assert.equal(document.body.classList.contains('compact'), true);
  assert.equal(document.querySelector('#toast').textContent, 'تم حفظ الإعدادات');
});

test('الإعدادات: إعادة الضبط ترجع كل شيء', () => {
  const { dom, document, storage } = loadPage('settings.html');
  writeSettings(storage, { dark: true, compact: true });
  init({ document, storage });

  click(dom, document.querySelector('[data-action="resetSettings"]'));

  assert.deepEqual(readSettings(storage), { dark: false, compact: false });
  assert.equal(document.body.classList.contains('dark'), false);
  assert.equal(document.querySelector('#set-dark').checked, false);
});

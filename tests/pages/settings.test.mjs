import test from 'node:test';
import assert from 'node:assert/strict';
import { loadPage, click, noLoad } from '../helpers/dom.mjs';
import { readSettings, writeSettings } from '../../assets/js/store.js';
import { init } from '../../assets/js/pages/settings.js';

test('الإعدادات: تعرض القيم المحفوظة', async () => {
  const { document, storage } = loadPage('settings.html');
  writeSettings(storage, { theme: 'dark', lang: 'en', notifyOffers: false, notifyOrders: true });
  await init({ document, storage, load: noLoad });

  assert.equal(document.querySelector('#theme-dark').checked, true);
  assert.equal(document.querySelector('#set-lang').value, 'en');
  assert.equal(document.querySelector('#set-offers').checked, false);
  assert.equal(document.documentElement.dataset.theme, 'dark');
});

test('الإعدادات: الحفظ يطبق المظهر واللغة فوراً', async () => {
  const { dom, document, storage } = loadPage('settings.html');
  await init({ document, storage, load: noLoad });

  document.querySelector('#theme-dark').checked = true;
  document.querySelector('#set-lang').value = 'en';
  click(dom, document.querySelector('[data-action="saveSettings"]'));

  const saved = readSettings(storage);
  assert.equal(saved.theme, 'dark');
  assert.equal(saved.lang, 'en');
  assert.equal(document.documentElement.dataset.theme, 'dark');
  assert.equal(document.documentElement.dir, 'ltr');
  assert.equal(document.querySelector('h1').textContent.trim(), 'Settings');
});

test('الإعدادات: إعادة الضبط ترجع كل شيء للافتراضي', async () => {
  const { dom, document, storage } = loadPage('settings.html');
  writeSettings(storage, { theme: 'dark', lang: 'en', notifyOffers: false, notifyOrders: false });
  await init({ document, storage, load: noLoad });

  click(dom, document.querySelector('[data-action="resetSettings"]'));

  assert.deepEqual(readSettings(storage), { theme: 'light', lang: 'ar', notifyOffers: true, notifyOrders: true, fontSize: 'normal', shopName: '', shopPhone: '' });
  assert.equal(document.documentElement.dataset.theme, 'light');
  assert.equal(document.querySelector('#theme-light').checked, true);
});

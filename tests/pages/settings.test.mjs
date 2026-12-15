import test from 'node:test';
import assert from 'node:assert/strict';
import { loadPage, click, noLoad } from '../helpers/dom.mjs';
import { readSettings, readSettingsDraft, writeSettings } from '../../assets/js/store.js';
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

test('الإعدادات: «حفظ» بيسجّل المسودة وبيفتح صفحة الحفظ', async () => {
  const { dom, document, storage } = loadPage('settings.html');
  await init({ document, storage, load: noLoad });
  document.querySelector('#theme-dark').checked = true;
  document.querySelector('#set-lang').value = 'en';
  const link = document.querySelector('main a[href="save-settings.html"]');
  assert.ok(link, 'زرار الحفظ رابط لصفحة الحفظ');
  click(dom, link);
  assert.equal(readSettingsDraft(storage).theme, 'dark');
  assert.equal(readSettingsDraft(storage).lang, 'en');
  assert.equal(readSettings(storage).theme, 'light', 'مفيش حفظ من صفحة الإعدادات نفسها');
});

test('الإعدادات: «إعادة الضبط» ليها صفحتها', async () => {
  const { document, storage } = loadPage('settings.html');
  writeSettings(storage, { theme: 'dark', lang: 'en', notifyOffers: false, notifyOrders: false });
  await init({ document, storage, load: noLoad });
  assert.ok(document.querySelector('main a[href="reset-settings.html"]'), 'زرار إعادة الضبط رابط لصفحته');
  assert.equal(readSettings(storage).theme, 'dark', 'مفيش إعادة ضبط من صفحة الإعدادات نفسها');
});

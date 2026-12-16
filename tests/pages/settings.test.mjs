import test from 'node:test';
import assert from 'node:assert/strict';
import { loadPage, click, noLoad } from '../helpers/dom.mjs';
import { readSettings, readSettingsDraft, writeSettings } from '../../assets/js/store.js';
import { saveDraft } from '../../assets/js/pages/settings.js';
import { init } from '../../assets/js/pages/settings.js';

test('الإعدادات: تعرض القيم المحفوظة', async () => {
  const { document, storage } = loadPage('settings.html');
  writeSettings(storage, { theme: 'dark', notifyOffers: false, notifyOrders: true });
  await init({ document, storage, load: noLoad });

  assert.equal(document.querySelector('#theme-dark').checked, true);
  assert.equal(document.querySelector('#set-offers').checked, false);
  assert.equal(document.documentElement.dataset.theme, 'dark');
});

test('الإعدادات: «حفظ» بيسجّل المسودة وبيفتح صفحة الحفظ', async () => {
  const { dom, document, storage } = loadPage('settings.html');
  await init({ document, storage, load: noLoad });
  document.querySelector('#theme-dark').checked = true;
  const link = document.querySelector('main a[href="save-settings.html"]');
  assert.ok(link, 'زرار الحفظ رابط لصفحة الحفظ');
  click(dom, link);
  assert.equal(readSettingsDraft(storage).theme, 'dark');
  assert.equal(readSettingsDraft(storage).lang, 'ar');
  assert.equal(readSettings(storage).theme, 'light', 'مفيش حفظ من صفحة الإعدادات نفسها');
});

test('الإعدادات: «إعادة الضبط» ليها صفحتها', async () => {
  const { document, storage } = loadPage('settings.html');
  writeSettings(storage, { theme: 'dark', notifyOffers: false, notifyOrders: false });
  await init({ document, storage, load: noLoad });
  assert.ok(document.querySelector('main a[href="reset-settings.html"]'), 'زرار إعادة الضبط رابط لصفحته');
  assert.equal(readSettings(storage).theme, 'dark', 'مفيش إعادة ضبط من صفحة الإعدادات نفسها');
});

test('حفظ الإعدادات ما بيمسحش اسم المتجر والتليفون لما الحقول مش في الصفحة', () => {
  const { document, storage } = loadPage('settings.html');
  writeSettings(storage, { theme: 'light', notifyOffers: true, notifyOrders: true, shopName: 'ROSE SWEETS', shopPhone: '01000000000' });
  assert.equal(document.querySelector('#set-shop-name'), null, 'الصفحة مفيهاش حقل الاسم');
  saveDraft({ document, storage });
  const draft = readSettingsDraft(storage);
  assert.equal(draft.shopName, 'ROSE SWEETS', 'اسم المتجر اتحفظ زي ما هو');
  assert.equal(draft.shopPhone, '01000000000', 'التليفون اتحفظ زي ما هو');
});

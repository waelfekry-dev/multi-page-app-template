import test from 'node:test';
import assert from 'node:assert/strict';
import { loadPage, click } from '../helpers/dom.mjs';
import { readSettings, writeSettingsDraft, readSettingsDraft } from '../../assets/js/store.js';
import { init } from '../../assets/js/pages/save-settings.js';

test('حفظ الإعدادات: بيعرض المسودة اللي جاية من صفحة الإعدادات', async () => {
  const { document, storage } = loadPage('save-settings.html');
  writeSettingsDraft(storage, { theme: 'dark', lang: 'en', notifyOffers: false, notifyOrders: true, fontSize: 'large' });
  await init({ document, storage });
  const text = document.querySelector('#ss-list').textContent;
  assert.match(text, /داكن/);
  assert.match(text, /English/);
  assert.match(text, /كبير/);
});

test('حفظ الإعدادات: التأكيد بيحفظ ويطبق ويمسح المسودة', async () => {
  const { dom, document, storage } = loadPage('save-settings.html');
  writeSettingsDraft(storage, { theme: 'dark', lang: 'en', notifyOffers: true, notifyOrders: true, fontSize: 'normal' });
  await init({ document, storage });
  click(dom, document.querySelector('[data-action="confirmSave"]'));
  const saved = readSettings(storage);
  assert.equal(saved.theme, 'dark');
  assert.equal(saved.lang, 'en');
  assert.equal(readSettingsDraft(storage), null);
  assert.equal(document.documentElement.dataset.theme, 'dark');
  assert.equal(document.querySelector('#ss-done').hidden, false);
});

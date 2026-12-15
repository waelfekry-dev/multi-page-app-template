import test from 'node:test';
import assert from 'node:assert/strict';
import { loadPage, click } from '../helpers/dom.mjs';
import { readSettings, writeSettings } from '../../assets/js/store.js';
import { init } from '../../assets/js/pages/reset-settings.js';

test('إعادة الضبط: بترجع الإعدادات للافتراضي بعد التأكيد', async () => {
  const { dom, document, storage } = loadPage('reset-settings.html');
  writeSettings(storage, { theme: 'dark', lang: 'en', notifyOffers: false, notifyOrders: false, fontSize: 'large' });
  await init({ document, storage });
  click(dom, document.querySelector('[data-action="confirmReset"]'));
  assert.deepEqual(readSettings(storage), { theme: 'light', lang: 'ar', notifyOffers: true, notifyOrders: true, fontSize: 'normal', shopName: '', shopPhone: '' });
  assert.equal(document.querySelector('#rs-done').hidden, false);
});

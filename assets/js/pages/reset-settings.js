// صفحة «إعادة ضبط الإعدادات»: بترجّع الإعدادات زي الأول بعد تأكيد.
import { clearSettingsDraft, writeSettings } from '../store.js';
import { applyLang, applyTheme, boot } from '../ui.js';
import { applyFont } from './settings.js';

export const DEFAULTS = { theme: 'light', lang: 'ar', notifyOffers: true, notifyOrders: true, fontSize: 'normal', shopName: '', shopPhone: '' };

export function confirmReset(env = {}) {
  const doc = env.document ?? globalThis.document;
  const storage = env.storage ?? globalThis.localStorage;
  const settings = writeSettings(storage, DEFAULTS);
  clearSettingsDraft(storage);
  applyTheme(doc, storage);
  applyLang(doc, storage);
  applyFont(doc, storage);
  const wrap = doc.querySelector('#rs-wrap');
  const done = doc.querySelector('#rs-done');
  if (wrap) wrap.hidden = true;
  if (done) done.hidden = false;
  return { ok: true, settings };
}

export async function init(env = {}) {
  const doc = env.document ?? globalThis.document;
  const storage = env.storage ?? globalThis.localStorage;
  boot(doc, storage, 'reset-settings');
  doc.addEventListener('click', (event) => {
    const button = event.target.closest('[data-action]');
    if (!button) return;
    if (button.dataset.action === 'confirmReset') confirmReset({ document: doc, storage });
  });
  return { ok: true };
}

if (typeof window !== 'undefined' && window.document && !globalThis.__APP_TEST__ && window.document.body?.dataset?.page === 'reset-settings') init();

// صفحة «تأكيد مسح الذاكرة»: بتمسح نسخة بيانات المتجر المحفوظة على الجهاز.
import { clearCache } from '../data/live.js';
import { boot } from '../ui.js';

export function confirmCache(env = {}) {
  const doc = env.document ?? globalThis.document;
  clearCache();
  const wrap = doc.querySelector('#cc-wrap');
  const done = doc.querySelector('#cc-done');
  if (wrap) wrap.hidden = true;
  if (done) done.hidden = false;
  return { ok: true };
}

export async function init(env = {}) {
  const doc = env.document ?? globalThis.document;
  const storage = env.storage ?? globalThis.localStorage;
  boot(doc, storage, 'clear-cache-confirm');
  doc.addEventListener('click', (event) => {
    const button = event.target.closest('[data-action]');
    if (!button) return;
    if (button.dataset.action === 'confirmCache') confirmCache({ document: doc });
  });
  return { ok: true };
}

if (typeof window !== 'undefined' && window.document && !globalThis.__APP_TEST__ && window.document.body?.dataset?.page === 'clear-cache-confirm') init();

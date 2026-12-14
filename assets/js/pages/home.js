import { setActiveNav, renderCartBadge, applyTheme } from '../ui.js';

export function init(env = {}) {
  const doc = env.document ?? globalThis.document;
  const storage = env.storage ?? globalThis.localStorage;
  setActiveNav(doc, 'home');
  applyTheme(doc, storage);
  renderCartBadge(doc, storage);
  return doc.querySelectorAll('.cards .card').length;
}

if (typeof window !== 'undefined' && window.document && !globalThis.__APP_TEST__) init();

import { setActiveNav, renderCartBadge, applyTheme } from '../ui.js';

export function countFaq(doc) {
  return doc.querySelectorAll('#faq details').length;
}

export function init(env = {}) {
  const doc = env.document ?? globalThis.document;
  const storage = env.storage ?? globalThis.localStorage;
  setActiveNav(doc, 'help');
  applyTheme(doc, storage);
  renderCartBadge(doc, storage);
  const total = countFaq(doc);
  const counter = doc.querySelector('#faq-count');
  if (counter) counter.textContent = String(total);
  return total;
}

if (typeof window !== 'undefined' && window.document && !globalThis.__APP_TEST__) init();

import { APP } from '../config.js';
import { setActiveNav, renderCartBadge, applyTheme } from '../ui.js';

export function renderInfo(doc) {
  const version = doc.querySelector('#app-version');
  if (version) version.textContent = APP.version;
  return { version: APP.version };
}

export function init(env = {}) {
  const doc = env.document ?? globalThis.document;
  const storage = env.storage ?? globalThis.localStorage;
  setActiveNav(doc, 'about');
  applyTheme(doc, storage);
  renderCartBadge(doc, storage);
  return renderInfo(doc);
}

if (typeof window !== 'undefined' && window.document && !globalThis.__APP_TEST__) init();

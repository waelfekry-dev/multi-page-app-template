import { APP } from '../config.js';
import { setActiveNav, renderCartBadge, applyTheme } from '../ui.js';

export function renderInfo(doc) {
  const name = doc.querySelector('#app-name');
  const version = doc.querySelector('#app-version');
  if (name) name.textContent = APP.name;
  if (version) version.textContent = APP.version;
  return { name: APP.name, version: APP.version };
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

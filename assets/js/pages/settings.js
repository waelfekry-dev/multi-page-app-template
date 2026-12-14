import { readSettings, writeSettings } from '../store.js';
import { setActiveNav, renderCartBadge, applyTheme, toast } from '../ui.js';

export function syncForm(doc, storage) {
  const settings = readSettings(storage);
  const dark = doc.querySelector('#set-dark');
  const compact = doc.querySelector('#set-compact');
  if (dark) dark.checked = settings.dark;
  if (compact) compact.checked = settings.compact;
  return settings;
}

export function saveSettings(env = {}) {
  const doc = env.document ?? globalThis.document;
  const storage = env.storage ?? globalThis.localStorage;
  const settings = writeSettings(storage, {
    dark: Boolean(doc.querySelector('#set-dark')?.checked),
    compact: Boolean(doc.querySelector('#set-compact')?.checked),
  });
  applyTheme(doc, storage);
  toast(doc, 'تم حفظ الإعدادات');
  return settings;
}

export function resetSettings(env = {}) {
  const doc = env.document ?? globalThis.document;
  const storage = env.storage ?? globalThis.localStorage;
  const settings = writeSettings(storage, { dark: false, compact: false });
  syncForm(doc, storage);
  applyTheme(doc, storage);
  toast(doc, 'تمت إعادة الضبط');
  return settings;
}

export function init(env = {}) {
  const doc = env.document ?? globalThis.document;
  const storage = env.storage ?? globalThis.localStorage;
  setActiveNav(doc, 'settings');
  applyTheme(doc, storage);
  renderCartBadge(doc, storage);
  syncForm(doc, storage);
  doc.addEventListener('click', (event) => {
    const target = event.target.closest('[data-action]');
    if (!target) return;
    if (target.dataset.action === 'saveSettings') saveSettings({ document: doc, storage });
    if (target.dataset.action === 'resetSettings') resetSettings({ document: doc, storage });
  });
  return readSettings(storage);
}

if (typeof window !== 'undefined' && window.document && !globalThis.__APP_TEST__) init();

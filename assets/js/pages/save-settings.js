// صفحة «حفظ الإعدادات»: بتعرض اللي هيتحفظ فعلًا، والحفظ بيحصل هنا بس.
import { readSettings, readSettingsDraft, writeSettings, clearSettingsDraft } from '../store.js';
import { applyLang, applyTheme, boot, escapeHtml } from '../ui.js';
import { applyFont } from './settings.js';

const THEME_LABELS = { light: 'فاتح', dark: 'داكن' };
const LANG_LABELS = { ar: 'العربية', en: 'English' };
const FONT_LABELS = { small: 'صغير', normal: 'عادي', large: 'كبير' };

export function draftOf(storage) {
  return readSettingsDraft(storage) || readSettings(storage);
}

export function draftRows(settings) {
  return [
    ['المظهر', THEME_LABELS[settings.theme] || THEME_LABELS.light],
    ['لغة الواجهة', LANG_LABELS[settings.lang] || LANG_LABELS.ar],
    ['حجم الخط', FONT_LABELS[settings.fontSize] || FONT_LABELS.normal],
    ['إشعارات العروض', settings.notifyOffers ? 'شغالة' : 'مقفولة'],
    ['إشعارات الطلبات', settings.notifyOrders ? 'شغالة' : 'مقفولة'],
  ];
}

export function renderDraft(env = {}) {
  const doc = env.document ?? globalThis.document;
  const storage = env.storage ?? globalThis.localStorage;
  const settings = draftOf(storage);
  const list = doc.querySelector('#ss-list');
  if (list) {
    list.innerHTML = draftRows(settings)
      .map(([label, value]) => `<div class="line"><span>${escapeHtml(label)}</span><span>${escapeHtml(value)}</span></div>`)
      .join('');
  }
  return settings;
}

export function confirmSave(env = {}) {
  const doc = env.document ?? globalThis.document;
  const storage = env.storage ?? globalThis.localStorage;
  const settings = writeSettings(storage, draftOf(storage));
  clearSettingsDraft(storage);
  applyTheme(doc, storage);
  applyLang(doc, storage);
  applyFont(doc, storage);
  const wrap = doc.querySelector('#ss-wrap');
  const done = doc.querySelector('#ss-done');
  if (wrap) wrap.hidden = true;
  if (done) done.hidden = false;
  return { ok: true, settings };
}

export async function init(env = {}) {
  const doc = env.document ?? globalThis.document;
  const storage = env.storage ?? globalThis.localStorage;
  boot(doc, storage, 'save-settings');
  renderDraft({ document: doc, storage });
  doc.addEventListener('click', (event) => {
    const button = event.target.closest('[data-action]');
    if (!button) return;
    if (button.dataset.action === 'confirmSave') confirmSave({ document: doc, storage });
  });
  return { ok: true };
}

if (typeof window !== 'undefined' && window.document && !globalThis.__APP_TEST__ && window.document.body?.dataset?.page === 'save-settings') init();

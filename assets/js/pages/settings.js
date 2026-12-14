import { readSettings, writeSettings } from '../store.js';
import { applyLang, applyTheme, boot, loadDelay, showSkeleton, hideSkeleton, toast } from '../ui.js';
import { prepareData } from '../data/live.js';

export function syncForm(doc, storage) {
  const settings = readSettings(storage);
  const light = doc.querySelector('#theme-light');
  const dark = doc.querySelector('#theme-dark');
  if (light) light.checked = settings.theme === 'light';
  if (dark) dark.checked = settings.theme === 'dark';
  const lang = doc.querySelector('#set-lang');
  if (lang) lang.value = settings.lang;
  const offers = doc.querySelector('#set-offers');
  const orders = doc.querySelector('#set-orders');
  if (offers) offers.checked = settings.notifyOffers;
  if (orders) orders.checked = settings.notifyOrders;
  return settings;
}

export function saveSettings(env = {}) {
  const doc = env.document ?? globalThis.document;
  const storage = env.storage ?? globalThis.localStorage;
  const settings = writeSettings(storage, {
    theme: doc.querySelector('#theme-dark').checked ? 'dark' : 'light',
    lang: doc.querySelector('#set-lang').value,
    notifyOffers: doc.querySelector('#set-offers').checked,
    notifyOrders: doc.querySelector('#set-orders').checked,
  });
  applyTheme(doc, storage);
  applyLang(doc, storage);
  toast(doc, 'تم حفظ الإعدادات');
  return settings;
}

export function resetSettings(env = {}) {
  const doc = env.document ?? globalThis.document;
  const storage = env.storage ?? globalThis.localStorage;
  const settings = writeSettings(storage, { theme: 'light', lang: 'ar', notifyOffers: true, notifyOrders: true });
  syncForm(doc, storage);
  applyTheme(doc, storage);
  applyLang(doc, storage);
  toast(doc, 'تمت إعادة الضبط');
  return settings;
}

export async function init(env = {}) {
  const doc = env.document ?? globalThis.document;
  const storage = env.storage ?? globalThis.localStorage;
  const load = env.load ?? loadDelay;
  await prepareData(env);
  boot(doc, storage, 'settings');
  const skeleton = doc.querySelector('#settings-skeleton');
  const wrapper = doc.querySelector('#settings-wrap');
  showSkeleton(doc, skeleton, { cards: 1, lines: 2 });
  wrapper.hidden = true;
  await load();
  hideSkeleton(skeleton);
  wrapper.hidden = false;
  syncForm(doc, storage);
  doc.addEventListener('click', (event) => {
    const button = event.target.closest('[data-action]');
    if (!button) return;
    if (button.dataset.action === 'saveSettings') saveSettings({ document: doc, storage });
    if (button.dataset.action === 'resetSettings') resetSettings({ document: doc, storage });
  });
  return readSettings(storage);
}

if (typeof window !== 'undefined' && window.document && !globalThis.__APP_TEST__) init();

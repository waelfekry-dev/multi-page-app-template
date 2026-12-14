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
  const font = doc.querySelector('#set-font');
  if (font) font.value = settings.fontSize;
  const shopName = doc.querySelector('#set-shop-name');
  if (shopName) shopName.value = settings.shopName;
  const shopPhone = doc.querySelector('#set-shop-phone');
  if (shopPhone) shopPhone.value = settings.shopPhone;
  const offers = doc.querySelector('#set-offers');
  const orders = doc.querySelector('#set-orders');
  if (offers) offers.checked = settings.notifyOffers;
  if (orders) orders.checked = settings.notifyOrders;
  return settings;
}

const FONT_PX = { small: '14px', normal: '16px', large: '18px' };

export function applyFont(doc, storage) {
  const settings = readSettings(storage);
  const root = doc.documentElement;
  if (root) root.style.fontSize = FONT_PX[settings.fontSize] || FONT_PX.normal;
  return settings.fontSize;
}

export function saveSettings(env = {}) {
  const doc = env.document ?? globalThis.document;
  const storage = env.storage ?? globalThis.localStorage;
  const settings = writeSettings(storage, {
    theme: doc.querySelector('#theme-dark').checked ? 'dark' : 'light',
    lang: doc.querySelector('#set-lang').value,
    notifyOffers: doc.querySelector('#set-offers').checked,
    notifyOrders: doc.querySelector('#set-orders').checked,
    fontSize: doc.querySelector('#set-font') ? doc.querySelector('#set-font').value : 'normal',
    shopName: doc.querySelector('#set-shop-name') ? doc.querySelector('#set-shop-name').value.trim() : '',
    shopPhone: doc.querySelector('#set-shop-phone') ? doc.querySelector('#set-shop-phone').value.trim() : '',
  });
  applyTheme(doc, storage);
  applyLang(doc, storage);
  applyFont(doc, storage);
  toast(doc, 'تم حفظ الإعدادات');
  return settings;
}

export function resetSettings(env = {}) {
  const doc = env.document ?? globalThis.document;
  const storage = env.storage ?? globalThis.localStorage;
  const settings = writeSettings(storage, { theme: 'light', lang: 'ar', notifyOffers: true, notifyOrders: true, fontSize: 'normal', shopName: '', shopPhone: '' });
  syncForm(doc, storage);
  applyTheme(doc, storage);
  applyLang(doc, storage);
  applyFont(doc, storage);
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
  applyFont(doc, storage);
  doc.addEventListener('click', (event) => {
    const button = event.target.closest('[data-action]');
    if (!button) return;
    if (button.dataset.action === 'saveSettings') saveSettings({ document: doc, storage });
    if (button.dataset.action === 'resetSettings') resetSettings({ document: doc, storage });
  });
  return readSettings(storage);
}

if (typeof window !== 'undefined' && window.document && !globalThis.__APP_TEST__) init();

import { readSettings, writeSettingsDraft } from '../store.js';
import { boot, loadDelay, showSkeleton, hideSkeleton } from '../ui.js';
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

// قيم الفورم الحالية. الحفظ نفسه في صفحة «حفظ الإعدادات» و«إعادة الضبط» في صفحتها.
export function formValues(doc) {
  return {
    theme: doc.querySelector('#theme-dark').checked ? 'dark' : 'light',
    lang: doc.querySelector('#set-lang').value,
    notifyOffers: doc.querySelector('#set-offers').checked,
    notifyOrders: doc.querySelector('#set-orders').checked,
    fontSize: doc.querySelector('#set-font') ? doc.querySelector('#set-font').value : 'normal',
    shopName: doc.querySelector('#set-shop-name') ? doc.querySelector('#set-shop-name').value.trim() : '',
    shopPhone: doc.querySelector('#set-shop-phone') ? doc.querySelector('#set-shop-phone').value.trim() : '',
  };
}

// زرار «حفظ» رابط لصفحة الحفظ: بنسجّل اللي اختاره المستخدم في مسودة قبل ما الصفحة تتغيّر.
export function saveDraft(env = {}) {
  const doc = env.document ?? globalThis.document;
  const storage = env.storage ?? globalThis.localStorage;
  return writeSettingsDraft(storage, formValues(doc));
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
  // «حفظ» رابط لصفحة الحفظ و«إعادة الضبط» رابط لصفحتها: بنسجّل المسودة وبنكمّل التنقل عادي.
  doc.addEventListener('click', (event) => {
    const link = event.target.closest('[data-page="save-settings"]');
    if (link) saveDraft({ document: doc, storage });
  });
  return readSettings(storage);
}

if (typeof window !== 'undefined' && window.document && !globalThis.__APP_TEST__ && window.document.body?.dataset?.page === 'settings') init();

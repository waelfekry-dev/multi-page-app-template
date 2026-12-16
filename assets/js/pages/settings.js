import { readSettings, writeSettingsDraft } from '../store.js';
import { boot, loadDelay, showSkeleton, hideSkeleton } from '../ui.js';
import { prepareData } from '../data/live.js';

export function syncForm(doc, storage) {
  const settings = readSettings(storage);
  const light = doc.querySelector('#theme-light');
  const dark = doc.querySelector('#theme-dark');
  if (light) light.checked = settings.theme === 'light';
  if (dark) dark.checked = settings.theme === 'dark';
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

// قيم الفورم الحالية. الحفظ نفسه في صفحة «حفظ الإعدادات» و«إعادة الضبط» في صفحتها.
export function formValues(doc) {
  const values = {
    theme: doc.querySelector('#theme-dark').checked ? 'dark' : 'light',
    notifyOffers: doc.querySelector('#set-offers').checked,
    notifyOrders: doc.querySelector('#set-orders').checked,
  };
  // حقول اسم المتجر والتليفون مش موجودة في صفحة الإعدادات الحالية. لو كتبناهم فاضيين
  // كنا بنمسح الاسم والتليفون المحفوظين على الجهاز مع كل حفظ. بنكتبهم بس لو الحقل موجود.
  const shopName = doc.querySelector('#set-shop-name');
  if (shopName) values.shopName = shopName.value.trim();
  const shopPhone = doc.querySelector('#set-shop-phone');
  if (shopPhone) values.shopPhone = shopPhone.value.trim();
  return values;
}

// زرار «حفظ» رابط لصفحة الحفظ: بنسجّل اللي اختاره المستخدم في مسودة قبل ما الصفحة تتغيّر.
export function saveDraft(env = {}) {
  const doc = env.document ?? globalThis.document;
  const storage = env.storage ?? globalThis.localStorage;
  // المسودة بتبني على المحفوظ: أي حقل مش في الصفحة بيفضل زي ما هو مش فاضي.
  return writeSettingsDraft(storage, { ...readSettings(storage), ...formValues(doc) });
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
  // «حفظ» رابط لصفحة الحفظ و«إعادة الضبط» رابط لصفحتها: بنسجّل المسودة وبنكمّل التنقل عادي.
  doc.addEventListener('click', (event) => {
    const link = event.target.closest('[data-page="save-settings"]');
    if (link) saveDraft({ document: doc, storage });
  });
  return readSettings(storage);
}

if (typeof window !== 'undefined' && window.document && !globalThis.__APP_TEST__ && window.document.body?.dataset?.page === 'settings') init();

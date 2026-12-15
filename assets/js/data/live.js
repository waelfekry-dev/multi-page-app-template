// يربط بيانات الورقة بصفحات التطبيق: يحمّلها مرة عند فتح الصفحة، ويحفظ نسخة مؤقتة،
// ولو فشل المصدر يكمل التطبيق ببيانات العرض ويظهر شريط خطأ واضح للمستخدم.
import { DATA } from '../config.js';
import { ITEMS } from './items.js';
import { CATEGORIES } from './categories.js';
import { loadSheetData, SheetError } from './sheet.js';

const CACHE_KEY = 'demo-app:sheet-cache';

const state = {
  offers: [],
  ads: [],
  settings: {},
  status: 'demo',
  message: '',
  loadedAt: null,
  orders: [],
};

export function dataSourceState() {
  return { ...state };
}

export function liveSettings() {
  return { ...state.settings };
}

export function liveDriverPhone() {
  const raw = String(state.settings.driver_phone || '').replace(/[^0-9+]/g, '');
  return raw.length >= 8 ? raw : '';
}

export function liveOffers() {
  return state.offers.slice();
}

export function liveAds() {
  return state.ads.slice();
}

export function sheetOrders() {
  return state.orders.slice();
}

function replaceContents(target, next) {
  target.length = 0;
  next.forEach((entry) => target.push(entry));
  return target;
}

export function applySheetData(data) {
  if (Array.isArray(data.categories) && data.categories.length > 0) {
    replaceContents(CATEGORIES, data.categories);
  }
  if (Array.isArray(data.items) && data.items.length > 0) {
    replaceContents(ITEMS, data.items);
  }
  state.orders = Array.isArray(data.orders) ? data.orders : [];
  state.offers = Array.isArray(data.offers) ? data.offers : [];
  state.ads = Array.isArray(data.ads) ? data.ads : [];
  state.settings = data.settings && typeof data.settings === 'object' ? { ...data.settings } : {};
  return data;
}

function sessionStore() {
  try {
    return globalThis.sessionStorage || null;
  } catch (error) {
    return null;
  }
}

function readCache(minutes) {
  const store = sessionStore();
  if (!store) return null;
  try {
    const raw = store.getItem(CACHE_KEY);
    if (!raw) return null;
    const cached = JSON.parse(raw);
    if (!cached || !cached.at || !Array.isArray(cached.data?.items)) return null;
    if (Date.now() - cached.at > minutes * 60 * 1000) return null;
    return cached.data;
  } catch (error) {
    return null;
  }
}

function writeCache(data) {
  const store = sessionStore();
  if (!store) return false;
  try {
    store.setItem(CACHE_KEY, JSON.stringify({ at: Date.now(), data }));
    return true;
  } catch (error) {
    return false;
  }
}

export function clearCache() {
  const store = sessionStore();
  if (!store) return false;
  store.removeItem(CACHE_KEY);
  return true;
}

export function readDataConfig(overrides = {}) {
  return {
    products: '',
    categories: '',
    orders: '',
    cacheMinutes: 10,
    ...DATA,
    ...overrides,
  };
}

// تُستدعى في أول init لكل صفحة. بلا روابط مضبوطة تبقى البيانات التجريبية كما هي.
export async function prepareData(env = {}) {
  const config = readDataConfig(env.dataConfig || {});
  const urls = {
    products: config.products,
    categories: config.categories,
    orders: config.orders,
    offers: config.offers || '',
    ads: config.ads || '',
    settings: config.settings || '',
  };
  if (!urls.products || !urls.categories) {
    state.status = 'demo';
    state.message = '';
    return dataSourceState();
  }
  // في المتصفح نستخدم fetch العامة، وفي الاختبارات لا نلمس الشبكة إلا لو مُرِّر fetch صريح.
  const inBrowser = typeof globalThis.window !== 'undefined' && typeof globalThis.window.fetch === 'function';
  const fetcher = env.fetch || (inBrowser ? globalThis.window.fetch.bind(globalThis.window) : null);
  if (typeof fetcher !== 'function') {
    state.status = 'demo';
    state.message = '';
    return dataSourceState();
  }
  try {
    const data = await loadSheetData(fetcher, urls);
    applySheetData(data);
    writeCache(data);
    state.status = 'live';
    state.message = '';
    state.loadedAt = Date.now();
    return dataSourceState();
  } catch (error) {
    const cached = readCache(config.cacheMinutes);
    if (cached) {
      applySheetData(cached);
      state.status = 'cached';
      state.message = error instanceof SheetError ? error.message : 'تعذر تحديث بيانات المتجر.';
      state.loadedAt = Date.now();
      return dataSourceState();
    }
    state.status = 'error';
    state.message = error instanceof SheetError ? error.message : 'تعذر الوصول إلى بيانات المتجر.';
    state.loadedAt = Date.now();
    // مفيش أي منتج وهمي يظهر للزبون: لو الورقة وقعت ومن غير نسخة محفوظة، بنفضّى الكتالوج.
    replaceContents(ITEMS, []);
    replaceContents(CATEGORIES, []);
    return dataSourceState();
  }
}

// شريط خطأ ظاهر أعلى المحتوى عندما لا تُقرأ الورقة، مع زر إعادة محاولة.
export function renderDataSourceBanner(doc, retryHref = '') {
  const currentHref = retryHref
    || (doc.defaultView && doc.defaultView.location ? doc.defaultView.location.href : '');
  const main = doc.querySelector('main');
  if (!main) return false;
  const existing = doc.querySelector('#data-source-banner');
  if (state.status === 'live' || state.status === 'demo') {
    if (existing) existing.remove();
    return false;
  }
  const box = existing || doc.createElement('div');
  box.id = 'data-source-banner';
  box.className = 'banner warn';
  box.setAttribute('role', 'status');
  const title = state.status === 'cached'
    ? 'بيانات محفوظة من آخر تحميل'
    : 'تعذر تحميل بيانات المتجر';
  const detail = state.status === 'cached'
    ? String(state.message || '').slice(0, 160)
    : `مفيش أصناف معروضة دلوقتي. ${String(state.message || '').slice(0, 140)}`;
  box.innerHTML = [
    `<span class="grow"><strong>${title}</strong><br><span class="small muted">${detail}</span></span>`,
    currentHref ? `<a class="btn btn-sm" href="${currentHref}">إعادة المحاولة</a>` : '',
  ].join('');
  if (!existing) main.insertBefore(box, main.firstChild);
  return true;
}

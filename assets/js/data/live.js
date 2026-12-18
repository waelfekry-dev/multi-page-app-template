// يربط بيانات الورقة بصفحات التطبيق: يحمّلها مرة عند فتح الصفحة، ويحفظ نسخة مؤقتة،
import { NET_TIMEOUT_MS, fetchWithTimeout } from './net.js';
// ولو فشل المصدر يكمل التطبيق ببيانات العرض ويظهر شريط خطأ واضح للمستخدم.
import { DATA, SOCIAL } from '../config.js';
import { CATEGORIES, ITEMS } from './catalog.js';
import { loadSheetData, mapCatalog, SheetError } from './sheet.js';

// نفس تهريب ui.js بالظبط، مكتوب هنا عشان مايحصلش استيراد دائري بين live وui.
function escapeHtml(value) {
  return String(value == null ? '' : value).replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]));
}

// مفتاح كاش جديد بإصدار: أي كاش قديم من نسخة بيانات القالب ما بيتقريش خالص.
import { applyOffers } from './offers.js';
import { normalizeAreas } from './areas.js';
import { clearHeaderCache } from './header.js';

const CACHE_KEY = 'demo-app:catalog-cache:v3';
const CACHE_VERSION = 3;
const CACHE_SOURCE = 'catalog';
const LEGACY_CACHE_KEYS = ['demo-app:sheet-cache', 'demo-app:catalog-cache', 'demo-app:catalog-cache:v1', 'demo-app:catalog-cache:v2'];
// نسخة كتالوج محفوظة مع كل نشر: أول فتح من غير كاش بيرسم منها فورًا (بدل 4 ثواني شاشة فاضية)
// وبعدين بيحدّث من الخدمة في الخلفية. دي أصناف المحل الحقيقية وقت النشر، مش بيانات تجريبية.
const SEED_URL = 'assets/data/catalog-seed.json';

// أكواد بيانات القالب الوهمية محفوظة عند التحميل قبل أي استبدال: أي حاجة فيها كود منهم مرفوضة.
// أكواد الكتالوج الوهمي القديم (ملابس/أحذية/…). الكتالوج ده اتشال من الكود خالص،
// بس أي جهاز لسه محفوظ عنده نسخة قديمة منه لازم تترمي بدل ما تتعرض للمستخدم.
const LEGACY_DEMO_ITEM_IDS = ['p-01', 'p-02', 'p-03', 'p-04', 'p-05', 'p-06', 'p-07', 'p-08', 'p-09', 'p-10', 'p-11', 'p-12',
  'p-13', 'p-14', 'p-15', 'p-16', 'p-17', 'p-18', 'p-19', 'p-20', 'p-21', 'p-22', 'p-23', 'p-24'];
const LEGACY_DEMO_CATEGORY_IDS = ['clothes', 'shoes', 'bags', 'watches', 'perfumes', 'accessories'];
const DEMO_ITEM_IDS = new Set([...LEGACY_DEMO_ITEM_IDS, ...ITEMS.map((item) => String(item.id))]);
const DEMO_CATEGORY_IDS = new Set([...LEGACY_DEMO_CATEGORY_IDS, ...CATEGORIES.map((category) => String(category.id))]);

export function isDemoItem(id) {
  return DEMO_ITEM_IDS.has(String(id == null ? '' : id));
}

export function isDemoCategory(id) {
  return DEMO_CATEGORY_IDS.has(String(id == null ? '' : id));
}

// أي بيانات فيها منتج أو تصنيف من القالب الوهمي بترفض بالكامل.
export function isDemoPayload(data) {
  const items = (data && Array.isArray(data.items)) ? data.items : [];
  const categories = (data && Array.isArray(data.categories)) ? data.categories : [];
  if (items.some((item) => isDemoItem(item && item.id))) return true;
  if (categories.some((category) => isDemoCategory(category && category.id))) return true;
  return false;
}

export function purgeLegacyCaches() {
  const store = sessionStore();
  if (!store) return 0;
  let removed = 0;
  LEGACY_CACHE_KEYS.forEach((key) => {
    try {
      if (store.getItem(key) != null) { store.removeItem(key); removed += 1; }
    } catch (error) { /* تجاهل */ }
  });
  return removed;
}

const state = {
  refreshing: false,
  refreshPromise: null,
  offers: [],
  areas: [],
  // الكتالوج اللي وصل بيقول إن مفيش مناطق، ولا لسه ما وصلش كتالوج فيه مناطق؟
  // الافتراضي: مفيش مناطق (متجر مش متظبط) لحد ما كتالوج يقول غير كده.
  areasKnown: true,
  ads: [],
  settings: {},
  status: 'demo',
  message: '',
  loadedAt: null,
  orders: [],
  // تحميل جاري: ممنوع نعرض شريط «بيانات محفوظة» قبل ما نعرف النتيجة.
  loading: false,
  // هل فيه داتا معروضة على الشاشة فعلاً (مش مجرد إن فيه كاش).
  hasData: false,
};

export function dataSourceState() {
  return { ...state };
}

// هل الكتالوج اللي في الإيد قال رأيه في المناطق؟ (كاش قديم من غير مناطق = لأ)
export function deliveryAreasKnown() {
  return Boolean(state.areasKnown);
}

export function deliveryAreas() {
  return Array.isArray(state.areas) ? state.areas.slice() : [];
}

export function liveSettings() {
  return { ...state.settings };
}

// قيم المتجر الظاهرة للزبون: من تبويب «الإعدادات»، وأي مفتاح غايب بيرجع للقيمة الاحتياطية،
// وأي مفتاح موجود وفاضي بيخفي الحاجة بتاعته.
export const STORE_FALLBACK = {
  // اسم المحل الحقيقي: بيظهر لو «اسم المتجر» مش متسجل في الإعدادات.
  name: 'روز سويتس',
  desc: '',
  logo: '',
  address: '',
  delivery: 25,
  facebook: SOCIAL.facebook,
  instagram: SOCIAL.instagram,
  tiktok: SOCIAL.tiktok,
};

// رقم واتساب بالصيغة الدولية: 01013983753 و +201013983753 و 0020... كلهم يوصلوا لنفس الرقم.
export function normalizeWhatsapp(raw) {
  let digits = String(raw == null ? '' : raw).replace(/[^0-9]/g, '');
  if (!digits) return '';
  if (digits.startsWith('00')) digits = digits.slice(2);
  if (digits.startsWith('0')) digits = `20${digits.slice(1)}`;
  else if (digits.length === 10 && digits.startsWith('1')) digits = `20${digits}`;
  return digits.length >= 8 ? digits : '';
}

// أي حد بيعرض حاجة من الإعدادات (اسم المتجر في الهيدر) بيسجّل نفسه هنا،
// فبيتحدّث أول ما الكتالوج يوصل بدل ما يفضل على القيمة الاحتياطية لحد التنقّل.
let settingsAppliedHook = null;
export function onSettingsApplied(fn) {
  settingsAppliedHook = typeof fn === 'function' ? fn : null;
  return true;
}

export function storeInfo() {
  const settings = state.settings || {};
  const pick = (key, fallback) => (Object.prototype.hasOwnProperty.call(settings, key)
    ? String(settings[key] == null ? '' : settings[key]).trim()
    : fallback);
  // الخدمة بترجّع الإعدادات بأسماء camelCase، والورقة المحلية بأسماء snake_case.
  // بنقبل الاتنين، وأول قيمة مش فاضية هي اللي تتحسب.
  const pickAny = (keys, fallback) => {
    for (const key of keys) {
      if (!Object.prototype.hasOwnProperty.call(settings, key)) continue;
      // أول مفتاح موجود هو اللي يحكم حتى لو فاضي (المفتاح الفاضي بيخفي الحاجة).
      return String(settings[key] == null ? '' : settings[key]).trim();
    }
    return fallback;
  };
  const rawFee = pickAny(['delivery_fee', 'delivery'], '');
  const fee = Number(String(rawFee).replace(/[^0-9.]/g, ''));
  const feeKnown = rawFee !== '' && Number.isFinite(fee) && fee > 0;
  const demo = state.status === 'demo';
  const digits = normalizeWhatsapp(pickAny(['order_whatsapp', 'whatsapp', 'shopPhone'], SOCIAL.whatsappNumber));
  return {
    // الاسم الحقيقي من الإعدادات؛ ولو مش متسجل بنرجع لاسم المحل عشان الهيدر ورسالة الواتساب.
    name: pickAny(['shop_name', 'storeName'], '') || STORE_FALLBACK.name,
    nameFromSettings: Boolean(pickAny(['shop_name', 'storeName'], '')),
    desc: pickAny(['shop_desc', 'storeDesc'], STORE_FALLBACK.desc),
    logo: pickAny(['shop_logo', 'logo'], STORE_FALLBACK.logo),
    address: pickAny(['shop_address', 'address'], STORE_FALLBACK.address),
    whatsapp: digits || normalizeWhatsapp(SOCIAL.whatsappNumber),
    // أرقام التحويل بيكتبها صاحب المحل في إعدادات المتجر (تبويب «الإعدادات»)، وممكن تكون فاضية.
    vodafoneCash: pickAny(['vodafone_cash_number', 'vodafoneCash'], ''),
    instapay: pickAny(['instapay_address', 'instapay'], ''),
    // سعر التوصيل بيتحدد من صاحب المحل؛ لو مش متظبط بنقولها صريحة بدل رقم من عندنا.
    delivery: feeKnown ? fee : (demo ? STORE_FALLBACK.delivery : null),
    deliveryKnown: feeKnown || demo,
    facebook: pickAny(['facebook'], STORE_FALLBACK.facebook),
    instagram: pickAny(['instagram'], STORE_FALLBACK.instagram),
    tiktok: pickAny(['tiktok'], STORE_FALLBACK.tiktok),
  };
}

export function whatsappLink(info = storeInfo()) {
  return `https://wa.me/${info.whatsapp}?text=${encodeURIComponent(SOCIAL.whatsappText)}`;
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

// fresh=false: بيانات جاية من الكاش أو من نسخة النشر القديمة، فمفتاح areas ممكن يكون ناقص.
export function applySheetData(data, options = {}) {
  const fresh = options.fresh !== false;
  if (Array.isArray(data.items) && data.items.length > 0) state.hasData = true;
  if (Array.isArray(data.categories) && data.categories.length > 0) {
    replaceContents(CATEGORIES, data.categories);
  }
  if (Array.isArray(data.items) && data.items.length > 0) {
    replaceContents(ITEMS, data.items);
  }
  state.orders = Array.isArray(data.orders) ? data.orders : [];
  state.offers = Array.isArray(data.offers) ? data.offers : [];
  // مناطق التوصيل: الليستة اللي العميل بيختار منها، والسعر بيتحسب منها على الخادم.
  const areasRaw = Array.isArray(data.areas) ? data.areas : (Array.isArray(data.settings && data.settings.areas) ? data.settings.areas : null);
  // رد طازة من الخدمة من غير مفتاح areas = مفيش مناطق فعلًا.
  // كاش/نسخة نشر من غير المفتاح = معلومات ناقصة، وممنوع نحسب منها توصيل.
  state.areasKnown = areasRaw !== null || fresh;
  state.areas = normalizeAreas(areasRaw || []);
  // أسعار العروض بتتحسب في الواجهة بنفس قواعد الخدمة، عشان السلة والتأكيد
  // يعرضوا نفس الرقم اللي بيتسجل في الطلب.
  if (state.offers.length && Array.isArray(data.items) && data.items.length > 0) {
    const discounted = applyOffers(data.items, state.offers, Array.isArray(data.categories) ? data.categories : CATEGORIES);
    replaceContents(ITEMS, discounted);
  }
  state.ads = Array.isArray(data.ads) ? data.ads : [];
  state.settings = data.settings && typeof data.settings === 'object' ? { ...data.settings } : {};
  // الهيدر بيترسم قبل وصول البيانات، فلازم يتحدّث بعدها عشان اللوجو يظهر.
  try {
    const doc = globalThis.window && globalThis.window.document;
    if (doc && doc.querySelector && doc.querySelector('.topbar')) {
      const bar = doc.querySelector('.brand');
      const logo = state.settings.shop_logo || '';
      if (bar && logo && !bar.querySelector('img')) {
        bar.innerHTML = '<img class="brand-logo" alt="" referrerpolicy="no-referrer">';
        bar.querySelector('img').setAttribute('src', logo);
      }
    }
  } catch (error) { /* الرسم الأولي كفاية */ }
  // إعادة رسم اسم المتجر واللوجو بعد وصول الإعدادات الحقيقية.
  try {
    if (typeof settingsAppliedHook === 'function') settingsAppliedHook();
  } catch (error) { /* الرسم الأولي كفاية */ }
  return data;
}

function sessionStore() {
  // localStorage أولاً: الكتالوج بيفضل محفوظ بين فتحات التطبيق، فأول رسم بيبقى فوري.
  try {
    if (globalThis.localStorage) return globalThis.localStorage;
  } catch (error) { /* ممنوع؟ نكمل */ }
  try {
    return globalThis.sessionStorage || null;
  } catch (error) {
    return null;
  }
}

// نفس الكاش بس بيرجّع وقت الحفظ مع البيانات عشان نعرف عمرها.
function readCacheEntry(minutes) {
  const store = sessionStore();
  if (!store) return null;
  try {
    const raw = store.getItem(CACHE_KEY);
    if (!raw) return null;
    const cached = JSON.parse(raw);
    if (!cached || !cached.at) return null;
    if (cached.v !== CACHE_VERSION || cached.source !== CACHE_SOURCE) return null;
    if (!Array.isArray(cached.data?.items) || cached.data.items.length === 0) return null;
    // كاش من نسخة قديمة ما كانتش بتقرا مناطق التوصيل: بنرميه بدل ما نحسب توصيل غلط.
    if (!Array.isArray(cached.data?.areas)) {
      store.removeItem(CACHE_KEY);
      return null;
    }
    if (isDemoPayload(cached.data)) {
      store.removeItem(CACHE_KEY);
      return null;
    }
    if (Date.now() - cached.at > minutes * 60 * 1000) return null;
    return { data: cached.data, at: cached.at };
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
    if (!cached || !cached.at) return null;
    if (cached.v !== CACHE_VERSION || cached.source !== CACHE_SOURCE) return null;
    if (!Array.isArray(cached.data?.items) || cached.data.items.length === 0) return null;
    // كاش من نسخة قديمة ما كانتش بتقرا مناطق التوصيل: بنرميه بدل ما نحسب توصيل غلط.
    if (!Array.isArray(cached.data?.areas)) {
      store.removeItem(CACHE_KEY);
      return null;
    }
    if (isDemoPayload(cached.data)) {
      store.removeItem(CACHE_KEY);
      return null;
    }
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
    store.setItem(CACHE_KEY, JSON.stringify({ v: CACHE_VERSION, source: CACHE_SOURCE, at: Date.now(), data }));
    return true;
  } catch (error) {
    return false;
  }
}

export function clearCache() {
  const store = sessionStore();
  // كاش الهيدر كمان: زرار «تحديث» والسحب لتحت لازم يجيبوا الهيدر الجديد من الخدمة.
  // كاش الهيدر بيتخزن في localStorage، فبنمسحه من مكانه الأصلي كمان مش من كاش الكتالوج بس.
  try { clearHeaderCache(); } catch (error) { /* لو التخزين مقفول نكمل */ }
  try { if (store) clearHeaderCache(store); } catch (error) { /* نفس الحكاية */ }
  if (!store) return false;
  store.removeItem(CACHE_KEY);
  return true;
}

export function readDataConfig(overrides = {}) {
  return {
    catalog: '',
    attempts: 3,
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
  state.loading = true;
  try {
    return await prepareDataInner(env);
  } finally {
    state.loading = false;
  }
}

async function prepareDataInner(env = {}) {
  const config = readDataConfig(env.dataConfig || {});
  purgeLegacyCaches();
  // المسار الأساسي: كتالوج الـAPI. مفيش قراءة لتبويب «الطلبات» من المتجر خالص.
  if (config.catalog) {
    return prepareFromCatalog(config, env);
  }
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
      applySheetData(cached, { fresh: false });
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
    state.hasData = false;
    return dataSourceState();
  }
}

async function fetchCatalogPayload(config, env) {
  const inBrowser = typeof globalThis.window !== 'undefined' && typeof globalThis.window.fetch === 'function';
  const fetcher = env.fetch || (inBrowser ? globalThis.window.fetch.bind(globalThis.window) : null);
  if (typeof fetcher !== 'function') return null;
  const url = `${config.catalog}${config.catalog.indexOf('?') >= 0 ? '&' : '?'}action=public.catalog`;
  const attempts = Number(config.attempts || 3);
  const wait = env.wait || ((ms) => new Promise((resolve) => setTimeout(resolve, ms)));
  let lastError = null;
  for (let attempt = 1; attempt <= attempts; attempt += 1) {
    try {
      // الخدمة بتقرا الإجراء من جسم الطلب (doPost) — وGET بيرجع رسالة «اللينك للـAPI بس»،
      // وده كان بيخلي المتجر يعرض نسخة الأصناف المحفوظة بدل الشيت.
      // text/plain مقصود: الطلب يفضل «بسيط» من غير preflight (OPTIONS) الخدمة ما بتردش عليه.
      const response = await fetchWithTimeout(fetcher, url, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({ action: 'public.catalog' }),
      }, config.timeoutMs || NET_TIMEOUT_MS);
      const payload = await response.json();
      if (!payload || payload.ok !== true) {
        throw new SheetError('products', [(payload && payload.error) || 'رد غير مفهوم من كتالوج المتجر']);
      }
      return payload;
    } catch (error) {
      lastError = error;
      if (attempt < attempts) await wait(attempt === 1 ? 400 : 900);
    }
  }
  throw lastError || new Error('تعذر قراءة كتالوج المتجر.');
}

// تحديث في الخلفية: بيمشي بعد الرسم، وبيحدّث الكاش للصفحة اللي بعدها.
function refreshInBackground(config, env) {
  if (state.refreshing) return state.refreshPromise;
  state.refreshing = true;
  state.refreshPromise = (async () => {
    try {
      const payload = await fetchCatalogPayload(config, env);
      if (!payload) return null;
      const data = mapCatalog(payload);
      applySheetData(data);
      writeCache(data);
      state.status = 'live';
      state.message = '';
      state.loadedAt = Date.now();
      return data;
    } catch (error) {
      // التحديث فشل: ساعتها بس بنقول للعميل إن اللي على الشاشة نسخة محفوظة.
      state.status = state.hasData ? 'cached' : 'error';
      state.message = error instanceof SheetError ? error.message : 'تعذر تحديث بيانات المتجر.';
      state.status = 'cached';
      state.message = error instanceof SheetError ? error.message : 'تعذر تحديث بيانات المتجر.';
      showCachedBanner();
      return null;
    } finally {
      state.refreshing = false;
    }
  })();
  return state.refreshPromise;
}

// بعد فشل التحديث في الخلفية: بنحدّث البانر في الصفحة الحالية لو موجودة.
function showCachedBanner() {
  if (typeof globalThis.window === 'undefined' || !globalThis.window.document) return false;
  try {
    return renderDataSourceBanner(globalThis.window.document, globalThis.window.location.href);
  } catch (error) {
    return false;
  }
}

// كتالوج طازة من الخدمة من غير ما نلمس اللي على الشاشة: بيتستخدم قبل تسجيل الطلب
// عشان نتأكد إن السعر والتوفر زي ما العميل شافهم.
// هل فيه مصدر كتالوج مضبوط؟ لو مفيش، مفيش مقارنة أسعار محلية والسيرفر هو اللي بيراجع.
export function catalogConfigured() {
  const config = readDataConfig({});
  return Boolean(config && config.catalog);
}

export async function freshCatalogItems(env = {}) {
  const config = readDataConfig(env.dataConfig || {});
  if (!config.catalog) return null;
  // محاولة واحدة: لو الكتالوج مش متاح دلوقتي بنكمّل، والسيرفر بيراجع السعر بنفسه وقت التسجيل.
  const payload = await fetchCatalogPayload({ ...config, attempts: 1 }, env);
  if (!payload) return null;
  const data = mapCatalog(payload);
  if (!Array.isArray(data.items) || !data.items.length) return null;
  // نفس العروض اللي الواجهة بتحسبها: من غيرها مقارنة السعر بتبقى غلط وقت أي خصم
  // (سعر الصنف المخفّض على الشاشة مقابل سعره الأساسي في الكتالوج) والطلب بيتقفل بلا داعي.
  const offers = Array.isArray(data.offers) ? data.offers : [];
  const categories = Array.isArray(data.categories) ? data.categories : [];
  return applyOffers(data.items, offers, categories);
}

// بعد ما نتأكد إن الأسعار اتغيرت: بنحدّث اللي على الشاشة ونلغي الكاش عشان مفيش صفحة تعرض سعر قديم.
export function applyFreshItems(items) {
  if (!Array.isArray(items) || !items.length) return false;
  replaceContents(ITEMS, items);
  clearCache();
  return true;
}

// وقت آخر حفظ للكتالوج على الجهاز (0 = مفيش نسخة محفوظة).
export function catalogCachedAt() {
  const store = sessionStore();
  if (!store) return 0;
  try {
    const cached = JSON.parse(store.getItem(CACHE_KEY) || 'null');
    return cached && cached.at ? Number(cached.at) || 0 : 0;
  } catch (error) {
    return 0;
  }
}

// تحديث يدوي (زرار «تحديث» أو السحب لتحت): بيجيب آخر كتالوج ويحدّث النسخة المحفوظة.
// من غير نت: مفيش محاولة شبكة، وبيرجع offline عشان الشاشة تقول «بترجع لآخر نسخة محفوظة».
export async function refreshCatalog(env = {}) {
  const config = readDataConfig(env.dataConfig || {});
  const at = catalogCachedAt();
  if (!config.catalog) return { ok: false, reason: 'unconfigured', at };
  const offline = env.online === false
    || (env.online === undefined && globalThis.navigator && globalThis.navigator.onLine === false);
  if (offline) return { ok: false, reason: 'offline', offline: true, at };
  try {
    const payload = await fetchCatalogPayload(config, env);
    if (!payload) return { ok: false, reason: 'unconfigured', at };
    const data = mapCatalog(payload);
    applySheetData(data);
    writeCache(data);
    state.status = 'live';
    state.message = '';
    state.loadedAt = Date.now();
    return { ok: true, at: Date.now() };
  } catch (error) {
    return {
      ok: false,
      reason: 'error',
      at,
      message: error instanceof SheetError ? error.message : 'مش قادر أحدّث دلوقتي.',
    };
  }
}

export function pendingRefresh() {
  return state.refreshPromise || Promise.resolve(null);
}

// قراءة نسخة النشر المحفوظة (نفس أصل الموقع: سريعة جدًا).
async function loadSeed(env) {
  if (env.seed === false) return null;
  const inBrowser = typeof globalThis.window !== 'undefined' && typeof globalThis.window.fetch === 'function';
  if (!inBrowser && !env.fetch) return null;
  const fetcher = env.fetch || globalThis.window.fetch.bind(globalThis.window);
  const url = env.seedUrl || SEED_URL;
  try {
    const response = await fetcher(url, { method: 'GET' });
    if (!response || response.ok === false) return null;
    const payload = await response.json();
    if (!payload || payload.ok !== true) return null;
    return payload;
  } catch (error) {
    return null;
  }
}

async function prepareFromCatalog(config, env) {
  const inBrowser = typeof globalThis.window !== 'undefined' && typeof globalThis.window.fetch === 'function';
  const fetcher = env.fetch || (inBrowser ? globalThis.window.fetch.bind(globalThis.window) : null);
  if (typeof fetcher !== 'function') {
    state.status = 'demo';
    state.message = '';
    return dataSourceState();
  }

  // 1) كاش موجود: الطازة بترسم كأنها حية، والقديمة بترسم مع تنبيه وبتتحدّث في الخلفية،
  // وبنمنع أي طلب شبكة جديد لو آخر تحديث كان من أقل من دقيقة (10 صفحات = طلب واحد).
  const fresh = readCacheEntry(config.cacheMinutes);
  const entry = fresh || readCacheEntry(Infinity);
  if (entry) {
    applySheetData(entry.data, { fresh: false });
    // نسخة قديمة شوية مش مشكلة: بنعرضها كأنها حية وبنحدّث في الخلفية.
    // التحذير بيظهر بس لو التحديث فشل فعلًا (شوف refreshInBackground).
    state.status = 'live';
    state.message = '';
    state.loadedAt = entry.at;
    const age = Date.now() - entry.at;
    if (!env.noRefresh && age > 60 * 1000) refreshInBackground(config, env);
    return dataSourceState();
  }

  // 2) أول فتح من غير كاش: نسخة النشر بترسم فورًا، والخدمة بتحدّث في الخلفية.
  const seed = await loadSeed(env);
  if (seed) {
    try {
      const seeded = mapCatalog(seed);
      if (Array.isArray(seeded.items) && seeded.items.length > 0 && !isDemoPayload(seeded)) {
        applySheetData(seeded, { fresh: false });
        writeCache(seeded);
        // نسخة النشر بترسم أول لحظة، والحالة تفضل «بيتحمّل» لحد ما التحديث يخلص.
        // الشريط مايظهرش غير لو التحديث فشل فعلًا (ساعتها الكلام عن نسخة محفوظة صح).
        state.status = 'loading';
        state.message = 'الأسعار دي من آخر نسخة محفوظة، ومش قادرين نحدّثها دلوقتي.';
        state.loadedAt = Date.now();
        if (!env.noRefresh) refreshInBackground(config, env);
        return dataSourceState();
      }
    } catch (error) { /* نسخة النشر تالفة؟ نكمّل على الشبكة */ }
  }

  // 3) مفيش نسخة نشر: بننتظر الشبكة (بمحاولات) وبعدين نعرض.
  try {
    const payload = await fetchCatalogPayload(config, env);
    const data = mapCatalog(payload);
    applySheetData(data);
    writeCache(data);
    state.status = 'live';
    state.message = '';
    state.loadedAt = Date.now();
    return dataSourceState();
  } catch (error) {
    state.status = 'error';
    state.message = error instanceof SheetError ? error.message : 'تعذر الوصول إلى بيانات المتجر.';
    state.loadedAt = Date.now();
    replaceContents(ITEMS, []);
    replaceContents(CATEGORIES, []);
    return dataSourceState();
  }
}
// لو فيه أصناف معروضة: مفيش أي تحذير على الشاشة. أسوأ حاجة سطر صغير هادي
// بيقول آخر تحديث امتى. التحذير الكبير وزرار إعادة المحاولة بس لما مفيش أصناف خالص.
export function renderDataSourceBanner(doc, retryHref = '') {
  const currentHref = retryHref
    || (doc.defaultView && doc.defaultView.location ? doc.defaultView.location.href : '');
  const main = doc.querySelector('main');
  if (!main) return false;
  const banner = doc.querySelector('#data-source-banner');
  const note = doc.querySelector('#data-source-note');
  const clear = () => {
    if (banner) banner.remove();
    if (note) note.remove();
    return false;
  };
  // أثناء التحميل أو لما البيانات حية: مفيش أي حاجة على الشاشة.
  if (state.loading || state.status === 'live' || state.status === 'demo') return clear();

  if (state.hasData) {
    // فيه أصناف معروضة: أول زائر مايشوفش أي تحذير. سطر هادي بوقت آخر تحديث بس.
    if (banner) banner.remove();
    const at = Number(state.loadedAt || 0);
    if (!at) { if (note) note.remove(); return false; }
    const time = new Date(at).toLocaleTimeString('ar-EG', { hour: '2-digit', minute: '2-digit' });
    const line = note || doc.createElement('p');
    line.id = 'data-source-note';
    line.className = 'data-source-note';
    line.setAttribute('role', 'status');
    line.textContent = `الأسعار آخر تحديث ${time}`;
    if (!note) main.appendChild(line);
    return true;
  }

  // مفيش أي صنف على الشاشة: هنا بس بنقول إن مفيش أصناف، ومعاها إعادة محاولة.
  if (note) note.remove();
  const box = banner || doc.createElement('div');
  box.id = 'data-source-banner';
  box.className = 'banner warn';
  box.setAttribute('role', 'status');
  const waiting = state.status !== 'cached';
  const title = waiting ? 'بنجهّز المتجر…' : 'بيانات محفوظة من آخر تحميل';
  const detail = waiting
    ? 'لحظة واحدة، بنجيب أصناف المتجر.'
    : `مفيش أصناف متاحة. ${String(state.message || '').slice(0, 140)}`;
  const safeDetail = String(detail).replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]));
  box.innerHTML = [
    `<span class="grow"><strong>${title}</strong><br><span class="small muted">${safeDetail}</span></span>`,
    currentHref ? `<a class="btn btn-sm" href="${String(currentHref).replace(/"/g, '&quot;')}">إعادة المحاولة</a>` : '',
  ].join('');
  if (!banner) main.insertBefore(box, main.firstChild);
  return true;
}

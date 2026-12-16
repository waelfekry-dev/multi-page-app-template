// إعدادات هيدر المتجر من الشيت: بنحتفظ بآخر نسخة على الجهاز عشان الهيدر يظهر فورًا،
// وبنحدّثها في الخلفية كل فترة. لو السيرفر ما ردّش، بنكمل بآخر نسخة محفوظة،
// ولو مفيش نسخة خالص بنرجع للتصميم الحالي — الهيدر ما يختفيش ولا يبان فاضي.
import { normalizeHeader, headerPayload } from '../header-config.js';
import { callUsers } from './users-api.js';

export const HEADER_CACHE_KEY = 'demo-app:store-header';
export const HEADER_CACHE_MINUTES = 10;

function store(storage) {
  if (storage) return storage;
  try {
    return globalThis.localStorage || null;
  } catch (error) {
    return null;
  }
}

export function readHeaderCache(storage) {
  const target = store(storage);
  if (!target || typeof target.getItem !== 'function') return null;
  try {
    const raw = target.getItem(HEADER_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || !parsed.values || typeof parsed.values !== 'object') return null;
    return { values: parsed.values, savedAt: Number(parsed.savedAt) || 0 };
  } catch (error) {
    return null;
  }
}

export function writeHeaderCache(storage, values, savedAt = Date.now()) {
  const target = store(storage);
  if (!target || typeof target.setItem !== 'function') return null;
  try {
    target.setItem(HEADER_CACHE_KEY, JSON.stringify({ values: values || {}, savedAt }));
    return savedAt;
  } catch (error) {
    return null;
  }
}

export function clearHeaderCache(storage) {
  const target = store(storage);
  if (!target || typeof target.removeItem !== 'function') return false;
  try {
    target.removeItem(HEADER_CACHE_KEY);
    return true;
  } catch (error) {
    return false;
  }
}

// الإعدادات المستخدمة في الرسم: من الكاش، ولو مفيش كاش بترجع «مقفولة» فيظهر الهيدر الحالي.
export function headerConfig(storage) {
  const cached = readHeaderCache(storage);
  return normalizeHeader(cached ? cached.values : {});
}

export function headerCacheAge(storage, now = Date.now()) {
  const cached = readHeaderCache(storage);
  if (!cached || !cached.savedAt) return Infinity;
  return Math.max(0, now - cached.savedAt);
}

export function headerCacheFresh(storage, now = Date.now(), minutes = HEADER_CACHE_MINUTES) {
  return headerCacheAge(storage, now) < minutes * 60 * 1000;
}

// قراءة الإعدادات من الخدمة (مفتوحة للعميل: نصوص وألوان المتجر، مفيش أي بيانات عملاء).
export async function fetchHeader(options = {}) {
  const result = await callUsers('header.get', {}, options);
  if (!result || result.ok !== true) {
    return { ok: false, error: (result && result.error) || 'مقدرناش نجيب إعدادات الهيدر دلوقتي.' };
  }
  const values = (result.header && typeof result.header === 'object') ? result.header : {};
  return { ok: true, values };
}

// تحديث الكاش: بنسيب النسخة القديمة شغالة لحد ما الجديدة توصل.
// ملاحظة مهمة: ما فيش «فترة سماح» بتمنع السؤال. زمان كان فيه تخطي للشبكة لمدة ١٠ دقايق
// لو الكاش جديد، وده اللي كان بيخلي حفظ الهيدر ما يظهرش على المتجر إلا بعد ١٠ دقايق
// (أو ما يظهرش خالص لو الصفحة اتعملها refresh في الفترة دي). دلوقتي كل نداء بيسأل الخدمة،
// والكاش بقى للعرض الفوري وقت التحميل وللرجوع ليه لو النت قطع.
export async function refreshHeader(options = {}) {
  const storage = store(options.storage);
  const result = await fetchHeader({ ...options, cacheBust: true });
  if (!result.ok) {
    return { ok: false, error: result.error, cached: Boolean(readHeaderCache(storage)), config: headerConfig(storage) };
  }
  writeHeaderCache(storage, result.values);
  return { ok: true, cached: false, config: normalizeHeader(result.values) };
}

// الحفظ من محرر الهيدر: بيتطلب توكن المالك، والخدمة بترفض أي حد تاني.
export async function saveHeader(config, token, options = {}) {
  const payload = headerPayload(config);
  const result = await callUsers('header.save', { token, ...payload }, options);
  if (!result || result.ok !== true) {
    return { ok: false, error: (result && result.error) || 'الحفظ ما تمّش. جرّب تاني.' };
  }
  const values = (result.header && typeof result.header === 'object') ? result.header : payload;
  writeHeaderCache(store(options.storage), values);
  return { ok: true, values, config: normalizeHeader(values) };
}

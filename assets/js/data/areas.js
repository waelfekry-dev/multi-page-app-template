// مناطق التوصيل: مصدر واحد لليستة والسعر المختار.
// الليستة بتيجي من الخدمة (تبويب «مناطق التوصيل» في الشيت)، والسعر بيتحسب منها.
// لحد ما العقد النهائي يوصل، القراءة متسامحة مع أسماء الحقول المتوقعة،
// ولو مفيش مناطق مفعّلة مفيش سعر خالص — «التوصيل يتحدد بالتليفون».
import { currentAccount, ownsData } from './account-scope.js';

export const AREA_KEY = 'demo-app:delivery-area';

const num = (value) => {
  const text = String(value == null ? '' : value).replace(/[^0-9.]/g, '');
  const number = Number(text);
  return text && Number.isFinite(number) ? number : null;
};

const isActive = (row) => {
  const raw = row && (row.active != null ? row.active : row.status);
  if (raw == null || raw === '') return true;
  const text = String(raw).trim().toLowerCase();
  if (['0', 'false', 'off', 'no', 'موقوف', 'متوقف', 'غير مفعّل', 'غير مفعل', 'inactive'].includes(text)) return false;
  return true;
};

// بيرجّع [{ name, price }] للمناطق المفعّلة بس، من غير تكرار، ومرتبة بالاسم.
export function normalizeAreas(raw) {
  const rows = Array.isArray(raw) ? raw : [];
  const out = [];
  const seen = new Set();
  rows.forEach((row) => {
    if (!row || typeof row !== 'object') return;
    if (!isActive(row)) return;
    const name = String(row.area != null ? row.area : (row.name != null ? row.name : '')).trim();
    const price = num(row.price != null ? row.price : row.fee);
    if (!name || price === null || price < 0) return;
    const key = name.toLowerCase();
    if (seen.has(key)) return;
    seen.add(key);
    out.push({ name, price });
  });
  return out.sort((a, b) => a.name.localeCompare(b.name, 'ar'));
}

function storageOf(storage) {
  if (storage) return storage;
  try { return globalThis.localStorage || null; } catch (error) { return null; }
}

export function readChosenArea(storage) {
  const target = storageOf(storage);
  if (!target || typeof target.getItem !== 'function') return null;
  try {
    const parsed = JSON.parse(target.getItem(AREA_KEY) || 'null');
    const name = parsed && String(parsed.name || '').trim();
    if (!name) return null;
    // منطقة اختارها حساب تاني على نفس الجهاز: ما بتتحسبش، والعميل يختار من الأول.
    if (!ownsData(parsed && parsed.account, currentAccount(target))) return null;
    return { name };
  } catch (error) {
    return null;
  }
}

export const AREA_MIN = 2;
export const AREA_MAX = 120;

// منطقة/عنوان مكتوب بإيد العميل: حرفين على الأقل و١٢٠ حرف كتير عليه.
export function areaTextOk(value) {
  const text = String(value == null ? '' : value).trim();
  return text.length >= AREA_MIN && text.length <= AREA_MAX;
}

export function chooseArea(storage, name) {
  const target = storageOf(storage);
  const text = String(name == null ? '' : name).trim().slice(0, AREA_MAX);
  if (!target || typeof target.setItem !== 'function') return null;
  try {
    if (!text) { target.removeItem(AREA_KEY); return null; }
    target.setItem(AREA_KEY, JSON.stringify({ name: text, account: currentAccount(target) }));
    return { name: text };
  } catch (error) {
    return null;
  }
}

// سعر التوصيل من المنطقة المختارة، وبس لو الليستة فيها المنطقة دي فعلًا.
// سعر التوصيل من المنطقة المختارة أو من العنوان المكتوب بإيد العميل.
// - لو النص مطابق لمنطقة محفوظة: سعرها.
// - لو نص حر: السعر الافتراضي (defaultFee) والمالك يقدر يعدّله من لوحته.
export function deliveryFor(areas, storage, defaultFee = null) {
  const list = Array.isArray(areas) ? areas : [];
  const chosen = readChosenArea(storage);
  if (!chosen || !areaTextOk(chosen.name)) return { known: false, price: null, area: null, areas: list, custom: false };
  const match = list.find((row) => row.name.toLowerCase() === chosen.name.toLowerCase());
  if (match) return { known: true, price: match.price, area: match.name, areas: list, custom: false };
  const fee = Number(defaultFee);
  return {
    known: true,
    price: Number.isFinite(fee) && fee > 0 ? fee : null,
    area: chosen.name,
    areas: list,
    custom: true,
  };
}

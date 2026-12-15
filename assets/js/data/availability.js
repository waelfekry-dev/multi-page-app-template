// حالة «غير متوفر حاليًا» لأي صنف.
// كل الفحص في الملف ده: لما وكيل تطبيق المالك يحدد اسم الحقل وقيمه بالظبط،
// التعديل بيحصل هنا بس (isItemUnavailable) ومش بنلمس أي صفحة تانية.

// أسماء الحقول اللي ممكن تطبيق المالك يستخدمها للحالة.
const UNAVAILABLE_KEYS = ['available', 'isAvailable', 'availability', 'unavailable', 'isUnavailable'];

// قيم معناها «مش متوفر» (نص أو رقم أو بوليان).
const UNAVAILABLE_VALUES = new Set([
  'false', '0', 'no', 'off', 'hidden', 'inactive', 'unavailable', 'out', 'out_of_stock', 'outofstock',
  'غير متوفر', 'غير متاح', 'مش متوفر', 'موقوف', 'متوقف', 'مخفي',
]);

// قيم معناها «متوفر» — بتتغلب على أي تفسير تاني.
const AVAILABLE_VALUES = new Set(['true', '1', 'yes', 'on', 'active', 'available', 'in_stock', 'instock', 'متوفر', 'متاح']);

function normalize(value) {
  if (value === null || value === undefined) return '';
  if (typeof value === 'boolean') return value ? 'true' : 'false';
  return String(value).trim().toLowerCase();
}

export function isItemUnavailable(row) {
  if (!row || typeof row !== 'object') return false;
  for (const key of UNAVAILABLE_KEYS) {
    if (!(key in row)) continue;
    const value = normalize(row[key]);
    if (!value) continue;
    if (AVAILABLE_VALUES.has(value)) return false;
    if (UNAVAILABLE_VALUES.has(value)) return true;
  }
  return false;
}

export function unavailableItems(items) {
  return (Array.isArray(items) ? items : []).filter((item) => item && item.unavailable);
}

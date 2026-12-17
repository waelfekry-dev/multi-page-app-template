// نفس الحالة في «طلباتي» وتفاصيل الطلب، مع قبول القيم القديمة من الشيت.
export const ORDER_STEPS = [
  { key: 'new', label: 'تم استلام الطلب', listLabel: 'جديد', cls: 'ok' },
  { key: 'confirmed', label: 'تم تأكيد الطلب', cls: 'ok' },
  { key: 'preparing', label: 'قيد التجهيز', cls: 'ok' },
  { key: 'ready', label: 'الطلب جاهز', cls: 'ok' },
  { key: 'out', label: 'في الطريق', cls: 'ok' },
  { key: 'delivered', label: 'تم التسليم', cls: 'ok' },
];

const CANCELLED = { key: 'cancelled', label: 'تم إلغاء الطلب', cls: 'bad' };
const UNKNOWN = { key: 'unknown', label: 'الحالة غير متاحة', cls: 'warn' };
const BY_KEY = new Map([...ORDER_STEPS, CANCELLED].map((item) => [item.key, item]));
const ALIASES = new Map([
  ['جديد', 'new'], ['تم استلام الطلب', 'new'],
  ['مؤكد', 'confirmed'], ['تم التأكيد', 'confirmed'], ['تم تأكيد الطلب', 'confirmed'],
  ['قيد التجهيز', 'preparing'], ['جاري التجهيز', 'preparing'], ['تحت التجهيز', 'preparing'], ['بيتجهز', 'preparing'],
  ['جاهز', 'ready'], ['تم التجهيز', 'ready'], ['جاهز للاستلام', 'ready'], ['جاهز للاستلم', 'ready'],
  ['delivering', 'out'], ['في الطريق', 'out'], ['خرج للتوصيل', 'out'], ['مع المندوب', 'out'], ['تم التسليم للمندوب', 'out'],
  ['تم التسليم', 'delivered'], ['تم التوصيل', 'delivered'], ['تم التسليم للعميل', 'delivered'],
  ['canceled', 'cancelled'], ['ملغي', 'cancelled'], ['ملغى', 'cancelled'], ['تم الإلغاء', 'cancelled'], ['تم إلغاء الطلب', 'cancelled'],
]);

export function orderStatus(value) {
  const raw = String(value ?? '').trim().toLowerCase();
  return BY_KEY.get(ALIASES.get(raw) || raw || 'new') || UNKNOWN;
}

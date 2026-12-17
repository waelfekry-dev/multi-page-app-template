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
  // الحالة في الشيت ممكن تكون عربي أو إنجليزي، بحروف كبيرة أو صغيرة، أو مرادف
  // من نسخة قديمة من تطبيق المالك. كلها بتتقرا وتتعرض بنفس الاسم العربي.
  ['new', 'new'], ['pending', 'new'], ['received', 'new'], ['created', 'new'],
  ['جديد', 'new'], ['تم استلام الطلب', 'new'], ['تحت المراجعة', 'new'],
  ['مؤكد', 'confirmed'], ['تم التأكيد', 'confirmed'], ['تم تأكيد الطلب', 'confirmed'],
  ['قيد التجهيز', 'preparing'], ['جاري التجهيز', 'preparing'], ['تحت التجهيز', 'preparing'], ['بيتجهز', 'preparing'],
  ['جاهز', 'ready'], ['تم التجهيز', 'ready'], ['جاهز للاستلام', 'ready'], ['جاهز للاستلم', 'ready'],
  ['processing', 'preparing'], ['in progress', 'preparing'], ['in_progress', 'preparing'], ['being prepared', 'preparing'],
  ['delivering', 'out'], ['shipped', 'out'], ['on the way', 'out'], ['on_the_way', 'out'], ['out_for_delivery', 'out'], ['out for delivery', 'out'],
  ['في الطريق', 'out'], ['خرج للتوصيل', 'out'], ['مع المندوب', 'out'], ['تم التسليم للمندوب', 'out'],
  ['delivered', 'delivered'], ['done', 'delivered'], ['completed', 'delivered'], ['complete', 'delivered'],
  ['تم التسليم', 'delivered'], ['تم التوصيل', 'delivered'], ['تم التسليم للعميل', 'delivered'], ['اتسلم', 'delivered'],
  ['canceled', 'cancelled'], ['cancelled', 'cancelled'], ['cancel', 'cancelled'], ['refused', 'cancelled'], ['rejected', 'cancelled'],
  ['ملغي', 'cancelled'], ['ملغى', 'cancelled'], ['تم الإلغاء', 'cancelled'], ['تم إلغاء الطلب', 'cancelled'], ['مرفوض', 'cancelled'],
]);

export function orderStatus(value) {
  const raw = String(value ?? '').trim().toLowerCase();
  return BY_KEY.get(ALIASES.get(raw) || raw || 'new') || UNKNOWN;
}

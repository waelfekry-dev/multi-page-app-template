// حساب العروض في الواجهة بنفس قواعد الخدمة بالحرف، عشان اللي العميل شايفه
// في السلة وصفحة التأكيد هو نفسه اللي بيتسجل في الطلب.
// (المصدر: offerIsActive / offerKind / offerForItem / serverUnitPrice في apps-script/users.gs)

function money(value) {
  const raw = String(value == null ? '' : value).replace(/[^0-9.]/g, '');
  if (!raw) return null;
  const number = Number(raw);
  return Number.isFinite(number) ? number : null;
}

// تاريخ اليوم بتوقيت القاهرة بصيغة YYYY-MM-DD (نفس اللي الخدمة بتحسب بيه).
export function cairoToday(now = new Date()) {
  try {
    return new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Cairo' }).format(now);
  } catch (error) {
    return now.toISOString().slice(0, 10);
  }
}

// الكتالوج بيوصل بشكلين: صفوف الخدمة الخام (type/start/end) وبعد التحويل (kind/starts/ends).
// الدالة دي بتقرا الاتنين، عشان العرض يتحسب بنفس أرقام الخادم في الحالتين.
function firstText(...values) {
  for (const value of values) {
    const text = String(value == null ? '' : value).trim();
    if (text) return text;
  }
  return '';
}

export function offerIsActive(offer, now = new Date()) {
  const status = firstText(offer?.status);
  if (status && !/مفعّل|مفعل|active|yes|^1$|^true$/i.test(status)) return false;
  const today = cairoToday(now);
  const start = firstText(offer?.start, offer?.starts);
  const end = firstText(offer?.end, offer?.ends);
  if (start && start > today) return false;
  if (end && end < today) return false;
  return true;
}

export function offerScope(offer) {
  const scope = String(offer?.scope == null ? '' : offer.scope).trim();
  const target = String(offer?.target == null ? '' : offer.target).trim();
  if (/قسم|category/i.test(scope)) return { kind: 'category', target };
  if (/صنف|item|product/i.test(scope)) return { kind: 'item', target };
  if (/كل المتجر|الكل|all/i.test(scope) || (!scope && !target)) return { kind: 'all', target: '' };
  return { kind: 'target', target: scope };
}

const isAllTarget = (target) => !target || /الكل|كل المتجر|all/i.test(target);

// الكتالوج بيوصل بشكلين: صفوف الخدمة (code) والأصناف المحوّلة في الواجهة (id).
// من غير قراءة الاتنين، العروض المرتبطة بصنف أو قسم ما كانتش بتتطبق خالص.
const idOf = (row) => String(row?.code ?? row?.id ?? '');
const nameOf = (row) => String(row?.name ?? '');

export function offerForItem(item, offers = [], categories = [], now = new Date()) {
  const itemId = idOf(item);
  const itemName = nameOf(item);
  const category = categories.find((row) => idOf(row) === String(item?.category ?? '')) || null;
  const categoryId = category ? idOf(category) : '';
  const categoryName = category ? nameOf(category) : '';
  let best = null;
  let bestRank = 99;
  offers.forEach((offer) => {
    const value = money(offer?.value);
    if (value === null || value <= 0) return;
    if (!offerIsActive(offer, now)) return;
    const scope = offerScope(offer);
    const target = scope.target;
    let matches = false;
    if (scope.kind === 'all') matches = true;
    else if (scope.kind === 'item') matches = isAllTarget(target) || target === itemId || target === itemName;
    else if (scope.kind === 'category') matches = Boolean(category) && (isAllTarget(target) || target === categoryId || target === categoryName);
    else {
      matches = target === itemId || target === itemName
        || (Boolean(category) && (target === categoryId || target === categoryName));
    }
    if (!matches) return;
    const rank = scope.kind === 'item' ? 0 : (scope.kind === 'category' || scope.kind === 'target') ? 1 : 2;
    if (rank < bestRank) { best = offer; bestRank = rank; }
  });
  return best;
}

export function unitPriceWithOffer(item, offers = [], categories = [], now = new Date()) {
  const base = money(item?.price);
  if (base === null || base <= 0) return { price: 0, oldPrice: 0, offer: null };
  const offer = offerForItem(item, offers, categories, now);
  if (!offer) return { price: base, oldPrice: 0, offer: null };
  const value = money(offer.value);
  if (value === null || value <= 0) return { price: base, oldPrice: 0, offer: null };
  const isPercent = /نسب|percent|^%$/i.test(firstText(offer?.type, offer?.kind));
  // القيمة الثابتة = المبلغ اللي بيتخصم من السعر، مش السعر الجديد (نفس قاعدة السيرفر).
  const next = isPercent ? Math.round(base * (1 - value / 100) * 100) / 100 : Math.round((base - value) * 100) / 100;
  if (!Number.isFinite(next) || next < 0 || next >= base) return { price: base, oldPrice: 0, offer: null };
  return { price: next, oldPrice: base, offer };
}

// بيرجّع نفس الأصناف بأسعار بعد العروض + سعر قديم للعرض.
export function applyOffers(items = [], offers = [], categories = [], now = new Date()) {
  return items.map((item) => {
    const priced = unitPriceWithOffer(item, offers, categories, now);
    if (!priced.offer) return item;
    return { ...item, price: priced.price, oldPrice: priced.oldPrice, offer: priced.offer };
  });
}

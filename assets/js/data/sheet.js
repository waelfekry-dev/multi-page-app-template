import { isItemUnavailable } from './availability.js';
// طبقة البيانات: تقرأ أوراق Google Sheets (CSV منشور) وتتحقق من شكلها قبل الاستخدام.
// أي اختلاف في الأعمدة أو نوع القيم يوقف التحميل ويُرجع رسالة واضحة، فلا تدخل بيانات ناقصة للتطبيق.

export const SHEET_SHAPE = {
  categories: ['id', 'name', 'icon', 'color_a', 'color_b'],
  products: ['id', 'name', 'category', 'price', 'old_price', 'rating', 'description', 'unit', 'photo'],
  orders: [
    'id', 'created_at', 'customer_name', 'customer_phone', 'city', 'address', 'payment', 'status',
    'item_id', 'item_name', 'item_price', 'item_qty', 'driver_phone',
  ],
  offers: ['id', 'name', 'kind', 'value', 'scope', 'target', 'starts', 'ends', 'status', 'description', 'photo'],
  ads: ['id', 'text', 'photo', 'link', 'order', 'starts', 'ends', 'status'],
  settings: ['key', 'value'],
};

// أسماء الأعمدة العربية مقبولة كما الإنجليزية: أي عنوان في الصف الأول يطابق أحد الأسماء
// البديلة يُقرأ كالعمود نفسه، فيقدر صاحب المتجر يكتب ويقرأ الورقة بالعربي.
export const HEADER_ALIASES = {
  id: ['id', 'الكود', 'كود', 'المعرف'],
  name: ['name', 'الاسم', 'اسم'],
  icon: ['icon', 'الأيقونة', 'أيقونة'],
  color_a: ['color_a', 'اللون الأول', 'لون أول'],
  color_b: ['color_b', 'اللون الثاني', 'لون ثاني'],
  category: ['category', 'التصنيف', 'القسم'],
  price: ['price', 'السعر'],
  old_price: ['old_price', 'السعر القديم', 'السعر قبل الخصم'],
  rating: ['rating', 'التقييم'],
  description: ['description', 'الوصف'],
  unit: ['unit', 'الوحدة', 'الوحده', 'وحدة', 'وحده'],
  photo: ['photo', 'رابط الصورة', 'الصورة', 'صورة', 'image'],
  created_at: ['created_at', 'التاريخ', 'تاريخ الطلب'],
  customer_name: ['customer_name', 'اسم العميل', 'العميل'],
  customer_phone: ['customer_phone', 'هاتف العميل', 'رقم العميل', 'الهاتف'],
  city: ['city', 'المدينة'],
  address: ['address', 'العنوان'],
  payment: ['payment', 'الدفع', 'طريقة الدفع'],
  status: ['status', 'الحالة'],
  item_id: ['item_id', 'كود الصنف', 'كود العنصر'],
  item_name: ['item_name', 'اسم الصنف', 'اسم العنصر'],
  item_price: ['item_price', 'سعر الصنف', 'سعر الوحدة'],
  item_qty: ['item_qty', 'الكمية'],
  driver_phone: ['driver_phone', 'هاتف المندوب', 'رقم المندوب'],
  target: ['target', 'الهدف'],
  kind: ['kind', 'النوع'],
  value: ['value', 'القيمة'],
  scope: ['scope', 'ينطبق على', 'ينطبق'],
  starts: ['starts', 'يبدأ', 'بداية', 'من'],
  ends: ['ends', 'ينتهي', 'نهاية', 'إلى'],
  text: ['text', 'النص'],
  link: ['link', 'الرابط عند الضغط', 'الرابط'],
  order: ['order', 'الترتيب'],
  key: ['key', 'المفتاح'],
  value: ['value', 'القيمة', 'القيمه'],
};

// الاسم الظاهر في رسائل الخطأ: عربي ومعه اسم العمود الإنجليزي بين قوسين.
export const HEADER_LABELS = {
  id: 'الكود (id)',
  name: 'الاسم (name)',
  icon: 'الأيقونة (icon)',
  color_a: 'اللون الأول (color_a)',
  color_b: 'اللون الثاني (color_b)',
  category: 'التصنيف (category)',
  price: 'السعر (price)',
  old_price: 'السعر القديم (old_price)',
  rating: 'التقييم (rating)',
  description: 'الوصف (description)',
  unit: 'الوحدة (unit)',
  photo: 'رابط الصورة (photo)',
  created_at: 'التاريخ (created_at)',
  customer_name: 'اسم العميل (customer_name)',
  customer_phone: 'هاتف العميل (customer_phone)',
  city: 'المدينة (city)',
  address: 'العنوان (address)',
  payment: 'الدفع (payment)',
  status: 'الحالة (status)',
  item_id: 'كود الصنف (item_id)',
  item_name: 'اسم الصنف (item_name)',
  item_price: 'سعر الصنف (item_price)',
  item_qty: 'الكمية (item_qty)',
  driver_phone: 'هاتف المندوب (driver_phone)',
  target: 'الهدف (target)',
  kind: 'النوع (kind)',
  value: 'القيمة (value)',
  scope: 'ينطبق على (scope)',
  starts: 'يبدأ (starts)',
  ends: 'ينتهي (ends)',
  text: 'النص (text)',
  link: 'الرابط عند الضغط (link)',
  order: 'الترتيب (order)',
  key: 'المفتاح (key)',
  value: 'القيمة (value)',
};

// توحيد شكل العنوان قبل المطابقة: بلا تشكيل ولا تطويل، والألف والياء والتاء المربوطة بشكل واحد.
function normalizeHeader(value) {
  return String(value == null ? '' : value)
    .replace(/[\u064B-\u0652\u0670\u0640]/g, '')
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

const CANONICAL_BY_HEADER = (() => {
  const map = new Map();
  Object.entries(HEADER_ALIASES).forEach(([canonical, names]) => {
    map.set(normalizeHeader(canonical), canonical);
    names.forEach((name) => map.set(normalizeHeader(name), canonical));
  });
  return map;
})();

// يحوّل عنوان عمود (عربي أو إنجليزي) إلى اسمه الداخلي، ويترك غير المعروف كما هو.
export function canonicalHeader(value) {
  return CANONICAL_BY_HEADER.get(normalizeHeader(value)) || String(value == null ? '' : value).trim();
}


// الوحدة: «كيلو» أو «قطعة». أي قيمة فيها «كيلو» تُقرأ كيلو، وغيرها قطعة.
export function unitOf(value) {
  const text = String(value == null ? '' : value).trim();
  return text.includes('كيلو') || /kg/i.test(text) ? 'كيلو' : 'قطعة';
}


// رابط صورة صالح للعرض: يقبل رابط Google Drive العادي ويحوّله لصورة مباشرة، وأي رابط صورة آخر كما هو.
export function photoUrl(value) {
  const raw = String(value == null ? '' : value).trim();
  if (!raw) return '';
  const drive = raw.match(/\/file\/d\/([A-Za-z0-9_-]{10,})/) || raw.match(/[?&]id=([A-Za-z0-9_-]{10,})/);
  if (drive && /drive\.google\.com|docs\.google\.com/.test(raw)) {
    return `https://drive.google.com/thumbnail?id=${drive[1]}&sz=w1000`;
  }
  if (/^https?:\/\//i.test(raw)) return raw;
  return '';
}

export const DELIVERY_FEE = 25;
// أقصى عدد صور للصنف الواحد في المتجر.
export const MAX_ITEM_PHOTOS = 4;

export class SheetError extends Error {
  constructor(kind, problems) {
    super(`ورقة ${kind}: ${problems.join(' · ')}`);
    this.name = 'SheetError';
    this.kind = kind;
    this.problems = problems;
  }
}

// تحليل CSV مع علامات التنصيص والأسطر الجديدة داخل الخلية و BOM.
export function parseCsv(text) {
  const clean = String(text || '').replace(/^\uFEFF/, '');
  const rows = [];
  let row = [];
  let cell = '';
  let quoted = false;
  for (let i = 0; i < clean.length; i += 1) {
    const char = clean[i];
    if (quoted) {
      if (char === '"') {
        if (clean[i + 1] === '"') { cell += '"'; i += 1; } else { quoted = false; }
      } else {
        cell += char;
      }
      continue;
    }
    if (char === '"') { quoted = true; continue; }
    if (char === ',') { row.push(cell); cell = ''; continue; }
    if (char === '\n') { row.push(cell); rows.push(row); row = []; cell = ''; continue; }
    if (char === '\r') continue;
    cell += char;
  }
  if (cell.length > 0 || row.length > 0) { row.push(cell); rows.push(row); }
  return rows.filter((entry) => entry.some((value) => String(value).trim() !== ''));
}

// يحوّل صفوف CSV إلى كائنات بمفاتيح الأعمدة، ويتأكد أن كل الأعمدة المطلوبة موجودة.
export function toObjects(kind, rows) {
  const required = SHEET_SHAPE[kind];
  if (!required) throw new SheetError(kind, ['ورقة غير معروفة']);
  if (!rows || rows.length === 0) throw new SheetError(kind, ['الورقة فارغة']);
  const rawHeader = rows[0].map((value) => String(value == null ? '' : value).trim());
  const header = rawHeader.map(canonicalHeader);
  const label = (column) => HEADER_LABELS[column] || column;
  const missing = required.filter((column) => !header.includes(column));
  if (missing.length > 0) throw new SheetError(kind, [`أعمدة ناقصة: ${missing.map(label).join('، ')}`]);
  const duplicated = required.filter((column) => header.filter((cell) => cell === column).length > 1);
  if (duplicated.length > 0) throw new SheetError(kind, [`أعمدة مكرّرة: ${duplicated.map(label).join('، ')}`]);
  const extraIgnored = rawHeader.filter((cell, index) => cell && !required.includes(header[index]));
  const objects = rows.slice(1).map((values) => {
    const entry = {};
    required.forEach((column) => {
      const index = header.indexOf(column);
      entry[column] = values[index] === undefined ? '' : String(values[index]).trim();
    });
    return entry;
  });
  return { objects, extraIgnored };
}

function toNumber(value, label, kind, problems) {
  if (value === '') return null;
  const number = Number(String(value).replace(',', '.'));
  if (!Number.isFinite(number) || number < 0) problems.push(`${label}: قيمة غير رقمية (${value})`);
  return number;
}

export function mapCategories(objects) {
  const problems = [];
  const seen = new Set();
  const categories = objects.map((row) => {
    if (!row.id) problems.push('صف تصنيف بلا id');
    if (seen.has(row.id)) problems.push(`id تصنيف مكرر: ${row.id}`);
    seen.add(row.id);
    if (!row.name) problems.push(`التصنيف ${row.id}: بلا اسم`);
    return {
      id: row.id,
      name: row.name,
      icon: row.icon || 'box',
      a: row.color_a || '#dfe5ff',
      b: row.color_b || '#c7d2fe',
    };
  });
  if (problems.length > 0) throw new SheetError('categories', problems);
  return categories;
}

export function mapProducts(objects, categories) {
  const problems = [];
  const ids = new Set((categories || []).map((category) => category.id));
  const seen = new Set();
  const items = objects.map((row) => {
    if (!row.id) problems.push('صف عنصر بلا id');
    if (seen.has(row.id)) problems.push(`id عنصر مكرر: ${row.id}`);
    seen.add(row.id);
    if (!row.name) problems.push(`العنصر ${row.id}: بلا اسم`);
    if (!ids.has(row.category)) problems.push(`العنصر ${row.id}: تصنيف غير معروف (${row.category})`);
    const price = toNumber(row.price, `العنصر ${row.id} السعر`, 'products', problems);
    const oldPrice = toNumber(row.old_price, `العنصر ${row.id} السعر القديم`, 'products', problems);
    const rating = toNumber(row.rating, `العنصر ${row.id} التقييم`, 'products', problems);
    if (rating !== null && rating > 5) problems.push(`العنصر ${row.id}: التقييم أكبر من ٥`);
    // صور الصنف: الأساسية الأول، وبعدها الباقي بلا تكرار، وبحد أقصى 4 صور.
    const photos = [];
    [row.photo, ...(row.images || [])].forEach((raw) => {
      const url = photoUrl(raw);
      if (url && !photos.includes(url) && photos.length < MAX_ITEM_PHOTOS) photos.push(url);
    });
    return {
      id: row.id,
      name: row.name,
      category: row.category,
      price: price === null ? null : price,
      ...(oldPrice ? { oldPrice } : {}),
      rating: rating === null ? 0 : rating,
      desc: row.description || '',
      unit: unitOf(row.unit),
      photo: photos[0] || '',
      ...(photos.length > 1 ? { photos } : {}),
      ...(isItemUnavailable(row) ? { unavailable: true } : {}),
    };
  });
  if (problems.length > 0) throw new SheetError('products', problems);
  return items;
}

export function mapOrders(objects) {
  const problems = [];
  const byId = new Map();
  objects.forEach((row) => {
    if (!row.id) { problems.push('صف طلب بلا id'); return; }
    const price = toNumber(row.item_price, `الطلب ${row.id} سعر العنصر`, 'orders', problems);
    const qty = toNumber(row.item_qty, `الطلب ${row.id} الكمية`, 'orders', problems);
    if (!row.item_name) problems.push(`الطلب ${row.id}: بلا اسم عنصر`);
    if (!byId.has(row.id)) {
      byId.set(row.id, {
        id: row.id,
        createdAt: row.created_at || new Date(0).toISOString(),
        items: [],
        address: {
          name: row.customer_name || '',
          phone: row.customer_phone || '',
          city: row.city || '',
          address: row.address || '',
        },
        payment: row.payment || 'cash',
        status: row.status || 'new',
        driverPhone: String(row.driver_phone || '').replace(/[^0-9+]/g, ''),
      });
    }
    const order = byId.get(row.id);
    order.items.push({
      id: row.item_id || '',
      name: row.item_name,
      price: price === null ? 0 : price,
      qty: qty === null || qty === 0 ? 1 : qty,
    });
  });
  if (problems.length > 0) throw new SheetError('orders', problems);
  return Array.from(byId.values()).map((order) => {
    const subtotal = order.items.reduce((sum, item) => sum + item.price * item.qty, 0);
    return { ...order, subtotal, delivery: DELIVERY_FEE, total: subtotal + DELIVERY_FEE };
  });
}

// يقرأ الأوراق الثلاث ويُرجع البيانات جاهزة أو يرمي SheetError.
export async function loadSheetData(fetcher, urls) {
  const read = async (kind, url) => {
    if (!url) return null;
    const response = await fetcher(url, { cache: 'no-store' });
    if (!response || !response.ok) {
      throw new SheetError(kind, [`تعذر الوصول إلى الورقة (${response ? response.status : 'بلا رد'})`]);
    }
    return toObjects(kind, parseCsv(await response.text()));
  };
  const [categoriesSheet, productsSheet, ordersSheet, offersSheet, adsSheet, settingsSheet] = await Promise.all([
    read('categories', urls.categories),
    read('products', urls.products),
    read('orders', urls.orders),
    read('offers', urls.offers).catch(() => null),
    read('ads', urls.ads).catch(() => null),
    read('settings', urls.settings).catch(() => null),
  ]);
  if (!categoriesSheet || !productsSheet) {
    throw new SheetError('products', ['رابط التصنيفات أو العناصر غير مضبوط']);
  }
  const categories = mapCategories(categoriesSheet.objects);
  const items = mapProducts(productsSheet.objects, categories);
  const orders = ordersSheet ? mapOrders(ordersSheet.objects) : [];
  const offers = offersSheet ? mapOffers(offersSheet.objects) : [];
  const ads = adsSheet ? mapAds(adsSheet.objects) : [];
  const settings = settingsSheet ? mapSettings(settingsSheet.objects) : {};
  return {
    categories,
    items: applyOffers(items, offers, categories),
    orders,
    offers,
    ads,
    settings,
    extraColumns: [...categoriesSheet.extraIgnored, ...productsSheet.extraIgnored],
  };
}

// ---------- العروض والإعلانات ----------
// التبويبان اختياريان: لو مش موجودين أو فاضيين التطبيق بيكمل عادي بدون شاشة خطأ.

export function isActiveRow(row, today = new Date()) {
  const status = String(row.status == null ? '' : row.status).trim().toLowerCase();
  if (status && /(موقوف|متوقف|غير مفعّل|غير مفعل|منتهي|ملغي|inactive|stopped|off|disabled)/.test(status)) return false;
  const stamp = today instanceof Date ? today : new Date(today);
  const parse = (value) => {
    const text = String(value == null ? '' : value).trim();
    if (!text) return null;
    const date = new Date(text);
    return Number.isNaN(date.getTime()) ? null : date;
  };
  const start = parse(row.starts);
  const end = parse(row.ends);
  if (start && stamp < start) return false;
  if (end) {
    const endOfDay = new Date(end.getTime());
    if (!/T/.test(String(row.ends))) endOfDay.setHours(23, 59, 59, 999);
    if (stamp > endOfDay) return false;
  }
  return true;
}

export function mapOffers(objects) {
  return (objects || []).map((row) => {
    const rawKind = String(row.kind || '').trim();
    const isPrice = /(سعر|price|مبلغ|ثابت)/i.test(rawKind);
    const value = Number(String(row.value || '').replace(',', '.'));
    return {
      id: row.id || '',
      name: row.name || '',
      kind: isPrice ? 'price' : 'percent',
      value: Number.isFinite(value) ? value : 0,
      scope: String(row.scope || 'كل المتجر').trim(),
      target: String(row.target || '').trim(),
      starts: row.starts || '',
      ends: row.ends || '',
      status: row.status || '',
      desc: row.description || '',
      photo: photoUrl(row.photo),
    };
  }).filter((offer) => offer.id || offer.name);
}

// نصوص الشريط بتيجي من الشيت وفيها رموز (إيموجي وعلامات) مش موجودة في كل الخطوط،
// فبتطلع مربع فاضي على بعض الأجهزة. بنشيل الرموز ونسيب الكلام والترقيم بس.
// الرموز اللي مش موجودة في خطوط الموبايل بتطلع مربع فاضي: إيموجي + علامات + محددات.
const EMOJI_AND_SYMBOLS = /[\u2190-\u2BFF\u2E00-\u2E7F\uFE00-\uFE0F\u200D\u{1F000}-\u{1FAFF}]/gu;
export function plainStripText(value) {
  return String(value == null ? '' : value)
    .replace(EMOJI_AND_SYMBOLS, ' ')
    .replace(/[ \t]{2,}/g, ' ')
    .replace(/ ?\n ?/g, '\n')
    .trim();
}

export function mapAds(objects) {
  return (objects || []).map((row) => ({
    id: row.id || '',
    text: plainStripText(row.text || ''),
    photo: photoUrl(row.photo),
    link: String(row.link || '').trim(),
    order: Number(String(row.order || '').replace(',', '.')) || 0,
    starts: row.starts || '',
    ends: row.ends || '',
    status: row.status || '',
  })).filter((ad) => ad.text || ad.photo).sort((a, b) => a.order - b.order);
}

export function offerScope(offer) {
  const scope = String(offer.scope || '').trim();
  const target = String(offer.target || '').trim();
  if (/قسم|category/i.test(scope)) return { kind: 'category', target };
  if (/صنف|item|product/i.test(scope)) return { kind: 'item', target };
  if (/كل المتجر|الكل|all/i.test(scope) || (!scope && !target)) return { kind: 'all', target: '' };
  return { kind: 'target', target: scope };
}

// مطابقة هدف العرض: بالكود أو بالاسم، مع تطبيع عربي (شيل «ال» والهمزات والتشكيل والمسافات).
// عشان عرض مكتوب فيه «التورت» يلاقي قسم اسمه «التورته والجاتوهات».
export function offerTargetMatches(target, candidate) {
  const norm = (value) => String(value == null ? '' : value)
    .replace(/[\u064B-\u0652\u0670\u0640]/g, '')
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه')
    .replace(/ؤ/g, 'و')
    .replace(/ئ/g, 'ي')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase()
    .replace(/^ال/, '')
    .trim();
  const a = norm(target);
  const b = norm(candidate);
  if (!a || !b) return false;
  if (a === b) return true;
  // الأقصر لازم يبقى ٣ حروف على الأقل عشان ما يحصلش تطابق عشوائي.
  if (a.length >= 3 && b.startsWith(a)) return true;
  if (b.length >= 3 && a.startsWith(b)) return true;
  // كلمة كاملة جوه الاسم: «الكنافه» تلاقي «قسم الكنافة».
  const bare = (word) => word.replace(/^ال/, '');
  const wordsA = a.split(' ').map(bare).filter((word) => word.length >= 3);
  const wordsB = b.split(' ').map(bare).filter((word) => word.length >= 3);
  return wordsA.some((word) => wordsB.includes(word));
}

export function offerForItem(item, offers, categories = [], today = new Date()) {
  const active = (offers || []).filter((offer) => isActiveRow(offer, today) && offer.value > 0);
  const category = (categories || []).find((entry) => entry.id === item.category);
  const isAllTarget = (target) => !target || /الكل|كل المتجر|all/i.test(target);
  const matches = (offer) => {
    const { kind, target } = offerScope(offer);
    if (kind === 'all') return true;
    const hit = (...candidates) => candidates.some((value) => offerTargetMatches(target, value));
    if (kind === 'item') return isAllTarget(target) || hit(item.id, item.name);
    if (kind === 'category') return Boolean(category) && (isAllTarget(target) || hit(category.id, category.name));
    return hit(item.id, item.name) || Boolean(category) && hit(category.id, category.name);
  };
  const rank = (offer) => {
    const kind = offerScope(offer).kind;
    if (kind === 'item') return 0;
    if (kind === 'category' || kind === 'target') return 1;
    return 2;
  };
  return active.filter(matches).sort((a, b) => rank(a) - rank(b))[0] || null;
}

export function applyOffers(items, offers, categories, today = new Date()) {
  return (items || []).map((item) => {
    const offer = offerForItem(item, offers, categories, today);
    if (!offer || item.price === null || item.price === undefined) return item;
    const base = Number(item.price);
    const next = offer.kind === 'percent'
      ? Math.max(0, Math.round(base * (1 - offer.value / 100) * 100) / 100)
      : Math.max(0, offer.value);
    if (!Number.isFinite(next) || next >= base) return item;
    return { ...item, price: next, oldPrice: base, offer: { id: offer.id, name: offer.name, kind: offer.kind, value: offer.value } };
  });
}

// ---------- إعدادات المتجر ----------
export const SETTING_ALIASES = {
  driver_phone: ['driver_phone', 'رقم المندوب', 'هاتف المندوب', 'جوال المندوب', 'مندوب'],
  shop_name: ['shop_name', 'اسم المحل', 'اسم المتجر'],
  shop_desc: ['shop_desc', 'وصف المتجر', 'وصف المحل', 'الجملة تحت الاسم'],
  shop_logo: ['shop_logo', 'لوجو المتجر', 'لوجو المحل', 'شعار المتجر', 'لوجو'],
  order_whatsapp: ['order_whatsapp', 'رقم واتساب الطلبات', 'واتساب الطلبات', 'رقم الواتساب'],
  shop_address: ['shop_address', 'عنوان المحل', 'العنوان'],
  delivery_fee: ['delivery_fee', 'سعر التوصيل', 'قيمة التوصيل', 'التوصيل'],
  facebook: ['facebook', 'فيسبوك', 'فيس بوك'],
  instagram: ['instagram', 'انستجرام', 'إنستجرام'],
  tiktok: ['tiktok', 'تيك توك', 'تيكتوك'],
  shop_phone: ['shop_phone', 'رقم المحل', 'رقم استقبال الطلبات', 'هاتف المحل', 'تليفون المحل'],
  welcome_text: ['welcome_text', 'نص الترحيب', 'رسالة الترحيب', 'نص الشريط', 'الشريط'],
};

export function canonicalSettingKey(value) {
  const raw = String(value == null ? '' : value).trim();
  const lower = raw.toLowerCase();
  for (const [key, aliases] of Object.entries(SETTING_ALIASES)) {
    if (aliases.some((alias) => alias.toLowerCase() === lower || alias === raw)) return key;
  }
  return raw;
}

export function mapSettings(objects) {
  const settings = {};
  (objects || []).forEach((row) => {
    const key = canonicalSettingKey(row.key);
    if (!key) return;
    // بنحفظ حتى القيمة الفاضية: المفتاح الموجود وفاضي = اخفيه، والمفتاح الغايب = القيمة الاحتياطية.
    settings[key] = String(row.value == null ? '' : row.value).trim();
  });
  return settings;
}

export function driverPhoneFrom(settings) {
  const raw = String((settings && settings.driver_phone) || '').replace(/[^0-9+]/g, '');
  return raw.length >= 8 ? raw : '';
}

// ---------- كتالوج المتجر من الـAPI ----------
// الرد: {ok:true, data:{items, categories, offers, ads, settings}} بمفاتيح camelCase.
// بنحوّله لصفوف بنفس أسماء أعمدة الورقة، وبعدها بنستخدم نفس المحوّلات، فالشكل الداخلي ما بيتغيرش.
export function catalogRows(payload) {
  const data = (payload && payload.data) || payload || {};
  const num = (value) => {
    const text = String(value == null ? '' : value).replace(/[^0-9.]/g, '');
    const number = Number(text);
    return text && Number.isFinite(number) ? number : null;
  };
  const categories = (data.categories || []).map((row) => ({
    id: String(row.code == null ? '' : row.code),
    name: String(row.name || ''),
    icon: String(row.icon || ''),
    color_a: String(row.color1 || ''),
    color_b: String(row.color2 || ''),
  }));
  const items = (data.items || []).map((row) => {
    const item = {
      id: String(row.code == null ? '' : row.code),
      name: String(row.name || ''),
      category: String(row.category == null ? '' : row.category),
      description: String(row.description || ''),
      unit: String(row.unit || ''),
      photo: String(row.imageUrl || ''),
      // صور الصنف من خدمة المنتجات: أول صورة هي الأساسية، وباقي الصور تظهر عند فتح الصنف.
      images: Array.isArray(row.images) ? row.images.map((url) => String(url || '')) : [],
      // حالة التوفر من خدمة المنتجات: "1" متوفر، "0" غير متوفر، وفاضي = متوفر.
      available: row.available == null ? '' : String(row.available),
    };
    // الحقول الرقمية الفاضية بتتبعت نص فاضي، عشان محوّل الورقة يعتبرها «مفيش قيمة» مش خطأ.
    const price = num(row.price);
    const oldPrice = num(row.oldPrice);
    const rating = num(row.rating);
    item.price = price === null ? '' : price;
    item.old_price = oldPrice === null ? '' : oldPrice;
    item.rating = rating === null ? '' : rating;
    return item;
  });
  const offers = (data.offers || []).map((row) => ({
    id: String(row.code == null ? '' : row.code),
    name: String(row.name || ''),
    kind: String(row.type || ''),
    value: num(row.value),
    scope: String(row.scope || ''),
    target: String(row.target || ''),
    starts: String(row.start || ''),
    ends: String(row.end || ''),
    status: String(row.status || ''),
    description: String(row.description || ''),
    photo: String(row.imageUrl || ''),
  }));
  const ads = (data.ads || []).map((row) => ({
    id: String(row.code == null ? '' : row.code),
    // نفس التنضيف بتاع مسار الشيت: الرموز بتطلع مربع فاضي على بعض الأجهزة.
    text: plainStripText(row.text || ''),
    photo: String(row.imageUrl || ''),
    link: String(row.link || ''),
    order: num(row.order),
    starts: String(row.start || ''),
    ends: String(row.end || ''),
    status: String(row.status || ''),
  }));
  return {
    categories,
    items,
    offers,
    ads,
    settings: catalogSettings(data.settings),
    // مناطق التوصيل: تتحفظ زي ما هي من الكتالوج، والتطبيع بيحصل في الواجهة.
    areas: Array.isArray(data.areas) ? data.areas : [],
  };
}

// إعدادات الـAPI: بنقبل المفاتيح اللي عليه دلوقتي وأي مفاتيح متجر تانية لو ظهرت بعدين.
export function catalogSettings(raw) {
  const settings = {};
  const source = raw || {};
  const put = (key, value) => {
    const text = String(value == null ? '' : value).trim();
    if (key && text) settings[key] = text;
  };
  put('welcome_text', source.welcomeText);
  put('shop_phone', source.shopPhone);
  put('shop_name', source.storeName || source.shopName || source.name);
  put('shop_desc', source.storeDesc || source.description);
  put('shop_logo', source.logo || source.logoUrl);
  put('shop_address', source.address);
  put('order_whatsapp', source.whatsapp || source.orderWhatsapp);
  put('delivery_fee', source.delivery || source.deliveryFee);
  put('facebook', source.facebook);
  put('instagram', source.instagram);
  put('tiktok', source.tiktok);
  put('instapay_address', source.instapay || source.instaPay);
  put('vodafone_cash_number', source.vodafoneCash || source.vodafone_cash_number);
  return settings;
}

export function mapCatalog(payload) {
  const rows = catalogRows(payload);
  const categories = mapCategories(rows.categories);
  return {
    categories,
    items: mapProducts(rows.items, categories),
    offers: mapOffers(rows.offers),
    ads: mapAds(rows.ads),
    settings: rows.settings,
    // مناطق التوصيل بتيجي من نفس الكتالوج تحت مفتاح areas، ولازم تتعدى للواجهة
    // وإلا قائمة المناطق تفضل فاضية والتوصيل يتحسب من سعر الإعدادات القديم.
    areas: Array.isArray(rows.areas) ? rows.areas : [],
    orders: [],
  };
}

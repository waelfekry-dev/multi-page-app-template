// طبقة البيانات: تقرأ أوراق Google Sheets (CSV منشور) وتتحقق من شكلها قبل الاستخدام.
// أي اختلاف في الأعمدة أو نوع القيم يوقف التحميل ويُرجع رسالة واضحة، فلا تدخل بيانات ناقصة للتطبيق.

export const SHEET_SHAPE = {
  categories: ['id', 'name', 'icon', 'color_a', 'color_b'],
  products: ['id', 'name', 'category', 'price', 'old_price', 'rating', 'description', 'unit', 'photo'],
  orders: [
    'id', 'created_at', 'customer_name', 'customer_phone', 'city', 'address', 'payment', 'status',
    'item_id', 'item_name', 'item_price', 'item_qty',
  ],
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
    return {
      id: row.id,
      name: row.name,
      category: row.category,
      price: price === null ? null : price,
      ...(oldPrice ? { oldPrice } : {}),
      rating: rating === null ? 0 : rating,
      desc: row.description || '',
      unit: unitOf(row.unit),
      photo: photoUrl(row.photo),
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
  const [categoriesSheet, productsSheet, ordersSheet] = await Promise.all([
    read('categories', urls.categories),
    read('products', urls.products),
    read('orders', urls.orders),
  ]);
  if (!categoriesSheet || !productsSheet) {
    throw new SheetError('products', ['رابط التصنيفات أو العناصر غير مضبوط']);
  }
  const categories = mapCategories(categoriesSheet.objects);
  const items = mapProducts(productsSheet.objects, categories);
  const orders = ordersSheet ? mapOrders(ordersSheet.objects) : [];
  return {
    categories,
    items,
    orders,
    extraColumns: [...categoriesSheet.extraIgnored, ...productsSheet.extraIgnored],
  };
}

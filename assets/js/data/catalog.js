// كتالوج المتجر في الذاكرة: الأقسام والأصناف بتيجي من الشيت بس.
// مفيش أي بيانات تجريبية هنا — قبل ما البيانات توصل القوايم فاضية والشاشات بتستنى.
export const CATEGORIES = [];
export const ITEMS = [];

// شكل محايد لصنف من غير قسم معروف (لون/أيقونة افتراضية) بدل ما نستلف قسم تجريبي.
export const NEUTRAL_CATEGORY = { id: '', name: '', icon: 'box', a: '#e6ebf5', b: '#cfd8ea' };

export function findCategory(id) {
  return CATEGORIES.find((category) => category.id === id) || null;
}

export function findItem(id) {
  return ITEMS.find((item) => item.id === id) || null;
}

export function itemsByCategory(categoryId) {
  return ITEMS.filter((item) => item.category === categoryId);
}

// البحث بيتجاهل التشكيل والهمزات والتاء المربوطة والياء، فـ«كنافه» تلاقي «كنافة».
export function normalizeArabic(value) {
  return String(value == null ? '' : value)
    .replace(/[\u064B-\u0652\u0670\u0640]/g, '')
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه')
    .replace(/ؤ/g, 'و')
    .replace(/ئ/g, 'ي')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

export function searchItems(query, items = ITEMS) {
  const text = normalizeArabic(query);
  if (!text) return items.slice();
  return items.filter((item) => normalizeArabic(`${item.name} ${item.desc}`).includes(text));
}

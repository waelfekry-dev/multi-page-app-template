// التأكد من السعر والتوفر قبل تسجيل الطلب: بنجيب كتالوج طازة من الخدمة ونقارنه
// بالأسعار اللي العميل شافها على الشاشة. أي فرق بيظهرله قبل ما الطلب يتسجل.
import { findItem } from '../data/catalog.js';
import { freshCatalogItems } from '../data/live.js';
import { readCart } from '../store.js';
import { price } from '../ui.js';

// فروق الكسور الصغيرة مش تغيير سعر.
export const PRICE_EPSILON = 0.004;

// cart: السلة (id + qty)، fresh: أصناف الكتالوج الجديد.
export function compareCartWithCatalog(cart, fresh) {
  const byId = new Map();
  (fresh || []).forEach((item) => {
    if (item && item.id != null) byId.set(String(item.id), item);
  });
  const changed = [];
  const blocked = [];
  (cart || []).forEach((line) => {
    if (!line || line.id == null) return;
    const before = findItem(line.id);
    const now = byId.get(String(line.id));
    const name = (now && now.name) || (before && before.name) || String(line.id);
    if (!now) { blocked.push({ id: line.id, name, why: 'gone' }); return; }
    if (now.unavailable) { blocked.push({ id: line.id, name, why: 'out' }); return; }
    const oldPrice = Number(before && before.price) || 0;
    const newPrice = Number(now.price) || 0;
    if (Math.abs(oldPrice - newPrice) > PRICE_EPSILON) {
      changed.push({ id: line.id, name, old: oldPrice, new: newPrice });
    }
  });
  return { changed, blocked };
}

// الرسالة اللي بتظهر للعميل: كل تغيير في سطر واضح بالسعر القديم والجديد.
export function priceChangeLines(check) {
  const lines = [];
  ((check && check.changed) || []).forEach((row) => {
    lines.push(`سعر «${row.name}» بقى ${price(row.new)} بدل ${price(row.old)}.`);
  });
  ((check && check.blocked) || []).forEach((row) => {
    lines.push(row.why === 'out' ? `«${row.name}» خلص من المتجر.` : `«${row.name}» بقى مش موجود في المتجر.`);
  });
  return lines;
}

// قراءة حديثة + مقارنة. بيرجّع reason:
// - 'network': الكتالوج ما اتوصلناش أصلاً (نت مقطوع أو مهلة) — مش دليل على حاجة، بنكمّل والتخزين بيمسك.
// - 'catalog': الكتالوج رد لكن بخطأ أو رد غير مفهوم — هنا بنوقف الإرسال لحد ما نتأكد من السعر.
export async function recheckPrices(storage, env = {}) {
  let fresh = null;
  let failure = null;
  try {
    fresh = await freshCatalogItems({ fetch: env.fetchImpl, wait: env.wait });
  } catch (error) {
    failure = error;
  }
  if (!fresh) {
    const kind = failure && failure.name === 'SheetError' ? 'catalog' : 'network';
    return { ok: false, reason: kind, changed: [], blocked: [] };
  }
  return { ok: true, fresh, ...compareCartWithCatalog(readCart(storage), fresh) };
}

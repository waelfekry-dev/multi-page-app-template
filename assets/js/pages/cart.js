import { CATEGORIES, findCategory } from '../data/categories.js';
import { findItem } from '../data/items.js';
import { readCart, removeFromCart, readSession, setLineQty } from '../store.js';
import { boot, escapeHtml, icon, loadDelay, price, qtyLabel, renderBadges, safeImageUrl, showSkeleton, hideSkeleton, thumbStyle, toast, emptyState } from '../ui.js';
import { prepareData, storeInfo } from '../data/live.js';

// الاحتياطي لو «سعر التوصيل» مش متظبط في الإعدادات.
export const DELIVERY = 25;

export function deliveryFee() {
  const fee = Number(storeInfo().delivery);
  return Number.isFinite(fee) && fee > 0 ? fee : null;
}

// أصناف بقت «غير متوفر حاليًا» بعد ما كانت في السلة: مش بتتحسب ومش بتتطلب.
export function unavailableInCart(storage) {
  return readCart(storage).filter((line) => {
    const item = findItem(line.id);
    return Boolean(item && item.unavailable);
  }).map((line) => ({ ...line, item: findItem(line.id) }));
}

export function cartLines(storage) {
  return readCart(storage)
    .map((line) => {
      const item = findItem(line.id);
      if (!item) return null;
      if (item.unavailable) return null;
      const priced = Number(item.price) > 0;
      return { ...line, item, priced, total: priced ? item.price * line.qty : 0 };
    })
    .filter(Boolean);
}

export function totals(storage) {
  const lines = cartLines(storage);
  const subtotal = lines.filter((line) => line.priced).reduce((sum, line) => sum + line.total, 0);
  const unpriced = lines.filter((line) => !line.priced).length;
  const fee = deliveryFee();
  const deliveryKnown = fee !== null;
  const delivery = lines.length && deliveryKnown ? fee : 0;
  return {
    subtotal,
    delivery,
    deliveryKnown,
    unpriced,
    total: subtotal + delivery,
    // الإجمالي بيتكتب رقم بس لو السعر والتوصيل معروفين؛ غير كده «عند التأكيد».
    known: unpriced === 0 && deliveryKnown,
  };
}

export function renderCart(env = {}) {
  const doc = env.document ?? globalThis.document;
  const storage = env.storage ?? globalThis.localStorage;
  const lines = cartLines(storage);
  const list = doc.querySelector('#cart-lines');
  const empty = doc.querySelector('#cart-empty');
  const body = doc.querySelector('#cart-body');
  const cta = doc.querySelector('#checkout-cta');
  const dropped = unavailableInCart(storage);
  // مش مسجل دخول: مفيش إتمام طلب — بنطلب منه يسجل الدخول الأول.
  // وبس لو في السلة أصناف: سلة فاضية + طلب تسجيل دخول = كلام مش في وقته.
  const gate = doc.querySelector('#cart-gate');
  const session = readSession(storage);
  const showGate = !session && lines.length > 0;
  if (gate) {
    gate.hidden = !showGate;
    gate.innerHTML = showGate ? [
      '<div class="summary" style="margin-bottom:12px">',
      '<div class="strong">برجاء تسجيل الدخول لإتمام عملية التوصيل</div>',
      '<p class="muted small" style="margin:6px 0 10px">لازم حساب عشان نعرف نوصل الطلب لمين.</p>',
      '<a class="btn btn-primary btn-block" href="login.html?next=cart.html" data-nav data-page="login">تسجيل الدخول</a>',
      '<a class="btn btn-ghost btn-block" style="margin-top:8px" href="signup.html" data-nav data-page="signup">إنشاء حساب جديد</a>',
      '</div>',
    ].join('') : '';
  }
  list.innerHTML = '';
  // تنبيه لو أصناف في السلة بقت غير متوفر: بنقولها صريح بدل ما تختفي من غير سبب.
  const notice = doc.querySelector('#cart-unavailable');
  if (notice) {
    notice.hidden = dropped.length === 0;
    const droppedNames = escapeHtml(dropped.map((line) => line.item?.name).filter(Boolean).join('، '));
    notice.innerHTML = dropped.length === 0 ? '' : `<div class="summary" style="margin-bottom:12px"><div class="strong">أصناف بقت غير متوفرة</div><p class="muted small" style="margin:6px 0 0">اتشال من سلتك: ${droppedNames}. باقي الأصناف زي ما هي تحت. <a href="unavailable.html" data-nav data-page="unavailable">شوف غير المتوفر</a></p></div>`;
  }

  if (lines.length === 0) {
    if (body) body.hidden = true;
    if (empty) empty.hidden = false;
    empty.innerHTML = '';
    empty.appendChild(emptyState(doc, {
      ico: 'cart',
      title: 'السلة فاضية',
      text: 'أضف عناصر من القائمة لتظهر هنا.',
      actionLabel: 'تصفح العناصر',
      actionHref: 'items.html',
      actionPage: 'items',
    }));
    if (cta) cta.hidden = true;
    renderBadges(doc, storage);
    return 0;
  }

  if (body) body.hidden = false;
  if (empty) empty.hidden = true;
  if (cta) cta.hidden = !session;

  const template = doc.querySelector('#cart-line-template');
  lines.forEach((line) => {
    const category = findCategory(line.item.category) || CATEGORIES[0];
    const row = template.content.firstElementChild.cloneNode(true);
    row.dataset.itemId = line.id;
    const art = row.querySelector('[data-field="art"]');
    art.setAttribute('style', thumbStyle(category));
    art.innerHTML = line.item.photo
      ? `<img class="thumb-img" src="${escapeHtml(safeImageUrl(line.item.photo))}" alt="${escapeHtml(line.item.name)}" referrerpolicy="no-referrer">`
      : icon(category.icon);
    row.querySelector('[data-field="name"]').textContent = line.item.name;
    row.querySelector('[data-field="price"]').textContent = line.priced ? price(line.item.price) : 'السعر عند الطلب';
    row.querySelector('[data-field="qty"]').textContent = qtyLabel(line.qty, line.item.unit);
    row.querySelector('[data-field="total"]').textContent = line.priced ? price(line.total) : 'عند الطلب';
    row.querySelectorAll('[data-action]').forEach((button) => { button.dataset.id = line.id; });
    list.appendChild(row);
  });

  const sums = totals(storage);
  // سطر الخصم: بيظهر لو فيه صنف عليه عرض، عشان العميل يشوف إن السعر اتخصم.
  const discountRow = doc.querySelector('#sum-discount');
  if (discountRow) {
    const saved = lines.reduce((sum, line) => {
      const before = Number(line.item.oldPrice) > 0 ? Number(line.item.oldPrice) : 0;
      if (!before || !line.priced) return sum;
      return sum + Math.max(0, (before - Number(line.item.price)) * line.qty);
    }, 0);
    const rounded = Math.round(saved * 100) / 100;
    discountRow.hidden = !(rounded > 0);
    const valueBox = discountRow.querySelector('span:last-child');
    if (valueBox) valueBox.textContent = `- ${price(rounded)}`;
  }
  // أصناف من غير سعر: «المجموع» ما ينفعش يطلع ٠ ج.م كأنه سعر حقيقي.
  doc.querySelector('#sum-subtotal').textContent = sums.unpriced > 0 ? 'بيتحدد عند التأكيد' : price(sums.subtotal);
  doc.querySelector('#sum-delivery').textContent = sums.deliveryKnown ? price(sums.delivery) : 'بيتحدد عند التأكيد';
  // لو كل الأصناف مسعّرة والتوصيل مش متحدد: بنعرض مجموع الأصناف + «التوصيل» بدل ما نخفي الإجمالي كله.
  doc.querySelector('#sum-total').textContent = sums.known
    ? price(sums.total)
    : (sums.unpriced === 0 ? `${price(sums.subtotal)} + التوصيل` : 'عند التأكيد');
  noteUnpriced(doc, sums.unpriced, '#cart-body .summary');
  renderBadges(doc, storage);
  return lines.length;
}

// أصناف لسه من غير سعر في الشيت: بنقولها صريحة بدل ما نكتب 0.00.
function noteUnpriced(doc, count, anchorSelector) {
  const anchor = doc.querySelector(anchorSelector);
  if (!anchor) return;
  let note = doc.querySelector('#unpriced-note');
  if (!count) {
    if (note) note.remove();
    return;
  }
  if (!note) {
    note = doc.createElement('p');
    note.id = 'unpriced-note';
    note.className = 'muted small';
    anchor.after(note);
  }
  note.textContent = count === 1
    ? 'سعر صنف واحد بيتحدد عند تأكيد الطلب، والتوصيل بيتحسب معاه.'
    : `أسعار ${count} أصناف بتتحدد عند تأكيد الطلب، والتوصيل بيتحسب معاها.`;
}

// خطوة الكمية: نصف كيلو للأصناف بالكيلو، وواحد للقطع.
function stepOf(id) {
  const item = findItem(id);
  return item && item.unit === 'كيلو' ? 0.5 : 1;
}

function round(value) {
  return Math.round(value * 10) / 10;
}

export function incLine(env, id) {
  const storage = env.storage ?? globalThis.localStorage;
  const line = readCart(storage).find((entry) => entry.id === id);
  setLineQty(storage, id, round((line ? line.qty : 0) + stepOf(id)));
  return renderCart(env);
}

export function decLine(env, id) {
  const storage = env.storage ?? globalThis.localStorage;
  const line = readCart(storage).find((entry) => entry.id === id);
  if (!line) return renderCart(env);
  const step = stepOf(id);
  if (round(line.qty - step) <= 0) removeFromCart(storage, id);
  else setLineQty(storage, id, round(line.qty - step));
  return renderCart(env);
}

export function removeLine(env, id) {
  const storage = env.storage ?? globalThis.localStorage;
  removeFromCart(storage, id);
  toast(env.document ?? globalThis.document, 'أُزيل من السلة');
  return renderCart(env);
}

export async function init(env = {}) {
  const doc = env.document ?? globalThis.document;
  const storage = env.storage ?? globalThis.localStorage;
  const load = env.load ?? loadDelay;
  await prepareData(env);
  boot(doc, storage, 'cart');
  const skeleton = doc.querySelector('#cart-skeleton');
  const wrapper = doc.querySelector('#cart-wrap');
  showSkeleton(doc, skeleton, { cards: 1, lines: 2 });
  wrapper.hidden = true;
  await load();
  hideSkeleton(skeleton);
  wrapper.hidden = false;
  doc.addEventListener('click', (event) => {
    const button = event.target.closest('[data-action]');
    if (!button) return;
    const action = button.dataset.action;
    if (action === 'incLine') incLine({ document: doc, storage }, button.dataset.id);
    if (action === 'decLine') decLine({ document: doc, storage }, button.dataset.id);
    if (action === 'removeLine') removeLine({ document: doc, storage }, button.dataset.id);
  });
  return renderCart({ document: doc, storage });
}

if (typeof window !== 'undefined' && window.document && !globalThis.__APP_TEST__ && window.document.body?.dataset?.page === 'cart') init();

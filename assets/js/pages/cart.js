import { CATEGORIES, findCategory } from '../data/categories.js';
import { findItem } from '../data/items.js';
import { clearCart, readCart, removeFromCart, setLineQty } from '../store.js';
import { boot, escapeHtml, icon, loadDelay, price, qtyLabel, renderBadges, showSkeleton, hideSkeleton, thumbStyle, toast, emptyState } from '../ui.js';
import { prepareData } from '../data/live.js';

export const DELIVERY = 25;

export function cartLines(storage) {
  return readCart(storage)
    .map((line) => {
      const item = findItem(line.id);
      return item ? { ...line, item, total: item.price * line.qty } : null;
    })
    .filter(Boolean);
}

export function totals(storage) {
  const subtotal = cartLines(storage).reduce((sum, line) => sum + line.total, 0);
  const delivery = subtotal > 0 ? DELIVERY : 0;
  return { subtotal, delivery, total: subtotal + delivery };
}

export function renderCart(env = {}) {
  const doc = env.document ?? globalThis.document;
  const storage = env.storage ?? globalThis.localStorage;
  const lines = cartLines(storage);
  const list = doc.querySelector('#cart-lines');
  const empty = doc.querySelector('#cart-empty');
  const body = doc.querySelector('#cart-body');
  const cta = doc.querySelector('#checkout-cta');
  list.innerHTML = '';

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
  if (cta) cta.hidden = false;

  const template = doc.querySelector('#cart-line-template');
  lines.forEach((line) => {
    const category = findCategory(line.item.category) || CATEGORIES[0];
    const row = template.content.firstElementChild.cloneNode(true);
    row.dataset.itemId = line.id;
    const art = row.querySelector('[data-field="art"]');
    art.setAttribute('style', thumbStyle(category));
    art.innerHTML = icon(category.icon);
    row.querySelector('[data-field="name"]').textContent = line.item.name;
    row.querySelector('[data-field="price"]').textContent = price(line.item.price);
    row.querySelector('[data-field="qty"]').textContent = qtyLabel(line.qty, line.item.unit);
    row.querySelector('[data-field="total"]').textContent = price(line.total);
    row.querySelectorAll('[data-action]').forEach((button) => { button.dataset.id = line.id; });
    list.appendChild(row);
  });

  const sums = totals(storage);
  doc.querySelector('#sum-subtotal').textContent = price(sums.subtotal);
  doc.querySelector('#sum-delivery').textContent = price(sums.delivery);
  doc.querySelector('#sum-total').textContent = price(sums.total);
  renderBadges(doc, storage);
  return lines.length;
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
  else setLineQty(storage, id, line.qty - 1);
  return renderCart(env);
}

export function removeLine(env, id) {
  const storage = env.storage ?? globalThis.localStorage;
  removeFromCart(storage, id);
  toast(env.document ?? globalThis.document, 'أُزيل من السلة');
  return renderCart(env);
}

export function clearAll(env = {}) {
  const storage = env.storage ?? globalThis.localStorage;
  clearCart(storage);
  toast(env.document ?? globalThis.document, 'تم تفريغ السلة');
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
    if (action === 'clearAll') clearAll({ document: doc, storage });
  });
  return renderCart({ document: doc, storage });
}

if (typeof window !== 'undefined' && window.document && !globalThis.__APP_TEST__) init();

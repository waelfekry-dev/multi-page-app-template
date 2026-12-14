import { DEMO_ITEMS } from '../data/items.js';
import { readCart, removeFromCart, clearCart } from '../store.js';
import { setActiveNav, renderCartBadge, applyTheme, toast, formatPrice } from '../ui.js';

export function cartLines(storage) {
  return readCart(storage)
    .map((line) => {
      const item = DEMO_ITEMS.find((entry) => entry.id === line.id);
      return item ? { ...line, item, total: item.price * line.qty } : null;
    })
    .filter(Boolean);
}

export function cartTotal(storage) {
  return cartLines(storage).reduce((sum, line) => sum + line.total, 0);
}

export function renderCart(doc, storage) {
  const box = doc.querySelector('#cart');
  const lines = cartLines(storage);
  const empty = doc.querySelector('#cart-empty');
  const table = doc.querySelector('#cart-table');
  if (lines.length === 0) {
    box.dataset.state = 'empty';
    if (empty) empty.hidden = false;
    if (table) table.hidden = true;
  } else {
    box.dataset.state = 'filled';
    if (empty) empty.hidden = true;
    if (table) table.hidden = false;
  }
  const body = doc.querySelector('#cart-rows');
  const template = doc.querySelector('#cart-row-template');
  body.innerHTML = '';
  lines.forEach((line) => {
    const row = template.content.firstElementChild.cloneNode(true);
    row.dataset.itemId = line.id;
    row.querySelector('[data-field="name"]').textContent = line.item.name;
    row.querySelector('[data-field="qty"]').textContent = String(line.qty);
    row.querySelector('[data-field="price"]').textContent = formatPrice(line.item.price);
    row.querySelector('[data-field="total"]').textContent = formatPrice(line.total);
    row.querySelector('[data-action="removeLine"]').dataset.id = line.id;
    body.appendChild(row);
  });
  const total = doc.querySelector('#cart-total');
  if (total) total.textContent = formatPrice(cartTotal(storage));
  renderCartBadge(doc, storage);
  return lines.length;
}

export function removeLine(env, id) {
  const doc = env.document ?? globalThis.document;
  const storage = env.storage ?? globalThis.localStorage;
  removeFromCart(storage, id);
  renderCart(doc, storage);
  toast(doc, 'تمت الإزالة من السلة');
  return id;
}

export function clearAll(env = {}) {
  const doc = env.document ?? globalThis.document;
  const storage = env.storage ?? globalThis.localStorage;
  clearCart(storage);
  renderCart(doc, storage);
  toast(doc, 'تم تفريغ السلة');
  return 0;
}

export function checkout(env = {}) {
  const doc = env.document ?? globalThis.document;
  const storage = env.storage ?? globalThis.localStorage;
  if (cartLines(storage).length === 0) {
    toast(doc, 'السلة فاضية');
    return false;
  }
  clearCart(storage);
  renderCart(doc, storage);
  const note = doc.querySelector('#checkout-note');
  if (note) note.hidden = false;
  toast(doc, 'تم تأكيد الطلب (تجريبي)');
  return true;
}

export function init(env = {}) {
  const doc = env.document ?? globalThis.document;
  const storage = env.storage ?? globalThis.localStorage;
  setActiveNav(doc, 'cart');
  applyTheme(doc, storage);
  const lines = renderCart(doc, storage);
  doc.addEventListener('click', (event) => {
    const target = event.target.closest('[data-action]');
    if (!target) return;
    if (target.dataset.action === 'removeLine') removeLine({ document: doc, storage }, target.dataset.id);
    if (target.dataset.action === 'clearAll') clearAll({ document: doc, storage });
    if (target.dataset.action === 'checkout') checkout({ document: doc, storage });
  });
  return lines;
}

if (typeof window !== 'undefined' && window.document && !globalThis.__APP_TEST__) init();

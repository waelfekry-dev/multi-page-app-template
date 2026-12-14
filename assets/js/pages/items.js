import { DEMO_ITEMS } from '../data/items.js';
import { addToCart } from '../store.js';
import { setActiveNav, renderCartBadge, applyTheme, toast, formatPrice } from '../ui.js';

export function itemCard(doc, item) {
  const template = doc.querySelector('#item-card-template');
  const card = template.content.firstElementChild.cloneNode(true);
  card.dataset.itemId = item.id;
  card.querySelector('[data-field="name"]').textContent = item.name;
  card.querySelector('[data-field="category"]').textContent = item.category;
  card.querySelector('[data-field="price"]').textContent = formatPrice(item.price);
  card.querySelector('[data-field="details"]').setAttribute('href', `item.html?id=${item.id}`);
  card.querySelector('[data-action="addToCartFromCard"]').dataset.id = item.id;
  return card;
}

export function renderItems(doc, items) {
  const grid = doc.querySelector('#items');
  grid.innerHTML = '';
  items.forEach((item) => grid.appendChild(itemCard(doc, item)));
  return grid.children.length;
}

export function addToCartFromCard(env, id) {
  const doc = env.document ?? globalThis.document;
  const storage = env.storage ?? globalThis.localStorage;
  // كسر متعمد لإثبات أن الاختبارات تفشل
  // addToCart(storage, id, 1);
  renderCartBadge(doc, storage);
  toast(doc, 'تمت الإضافة إلى السلة');
  return id;
}

export function init(env = {}) {
  const doc = env.document ?? globalThis.document;
  const storage = env.storage ?? globalThis.localStorage;
  setActiveNav(doc, 'items');
  applyTheme(doc, storage);
  renderCartBadge(doc, storage);
  renderItems(doc, DEMO_ITEMS);
  doc.querySelector('#items').addEventListener('click', (event) => {
    const button = event.target.closest('[data-action="addToCartFromCard"]');
    if (!button) return;
    addToCartFromCard({ document: doc, storage }, button.dataset.id);
  });
  return DEMO_ITEMS.length;
}

if (typeof window !== 'undefined' && window.document && !globalThis.__APP_TEST__) init();

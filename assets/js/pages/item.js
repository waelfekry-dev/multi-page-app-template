import { DEMO_ITEMS } from '../data/items.js';
import { addToCart } from '../store.js';
import { setActiveNav, renderCartBadge, applyTheme, toast, formatPrice } from '../ui.js';

export function readId(search) {
  const params = new URLSearchParams(search || '');
  return params.get('id');
}

export function findItem(id) {
  return DEMO_ITEMS.find((item) => item.id === id) || null;
}

export function renderItem(doc, item) {
  const box = doc.querySelector('#item');
  box.innerHTML = '';
  if (!item) {
    box.dataset.state = 'missing';
    const missing = doc.querySelector('#item-missing-template');
    box.appendChild(missing.content.firstElementChild.cloneNode(true));
    return null;
  }
  box.dataset.state = 'found';
  const template = doc.querySelector('#item-detail-template');
  const node = template.content.firstElementChild.cloneNode(true);
  node.querySelector('[data-field="name"]').textContent = item.name;
  node.querySelector('[data-field="category"]').textContent = item.category;
  node.querySelector('[data-field="price"]').textContent = formatPrice(item.price);
  node.querySelector('[data-field="desc"]').textContent = item.desc;
  node.querySelector('[data-action="addToCartFromDetail"]').dataset.id = item.id;
  box.appendChild(node);
  return item;
}

export function addToCartFromDetail(env, id) {
  const doc = env.document ?? globalThis.document;
  const storage = env.storage ?? globalThis.localStorage;
  addToCart(storage, id, 1);
  renderCartBadge(doc, storage);
  toast(doc, 'تمت الإضافة إلى السلة');
  return id;
}

export function init(env = {}) {
  const doc = env.document ?? globalThis.document;
  const storage = env.storage ?? globalThis.localStorage;
  const search = env.search ?? (globalThis.location ? globalThis.location.search : '');
  setActiveNav(doc, 'item');
  applyTheme(doc, storage);
  renderCartBadge(doc, storage);
  const item = renderItem(doc, findItem(readId(search)));
  doc.querySelector('#item').addEventListener('click', (event) => {
    const button = event.target.closest('[data-action="addToCartFromDetail"]');
    if (!button) return;
    addToCartFromDetail({ document: doc, storage }, button.dataset.id);
  });
  return item;
}

if (typeof window !== 'undefined' && window.document && !globalThis.__APP_TEST__) init();

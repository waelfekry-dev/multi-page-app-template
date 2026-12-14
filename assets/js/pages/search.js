import { DEMO_ITEMS } from '../data/items.js';
import { setActiveNav, renderCartBadge, applyTheme, formatPrice } from '../ui.js';

export function filterItems(query, items = DEMO_ITEMS) {
  const text = (query || '').trim().toLowerCase();
  if (!text) return items.slice();
  return items.filter((item) =>
    [item.name, item.category, item.desc].some((field) => field.toLowerCase().includes(text)));
}

export function renderResults(doc, items) {
  const list = doc.querySelector('#results');
  list.innerHTML = '';
  items.forEach((item) => {
    const row = doc.createElement('li');
    row.className = 'result';
    row.dataset.itemId = item.id;
    row.innerHTML = [
      `<a href="item.html?id=${item.id}" data-nav>${item.name}</a>`,
      `<span class="muted">${item.category}</span>`,
      `<span class="price">${formatPrice(item.price)}</span>`,
    ].join(' ');
    list.appendChild(row);
  });
  const counter = doc.querySelector('#results-count');
  if (counter) counter.textContent = String(items.length);
  return items.length;
}

export function runSearch(env = {}) {
  const doc = env.document ?? globalThis.document;
  const input = doc.querySelector('#q');
  return renderResults(doc, filterItems(input ? input.value : ''));
}

export function init(env = {}) {
  const doc = env.document ?? globalThis.document;
  const storage = env.storage ?? globalThis.localStorage;
  setActiveNav(doc, 'search');
  applyTheme(doc, storage);
  renderCartBadge(doc, storage);
  renderResults(doc, DEMO_ITEMS);
  const form = doc.querySelector('#search-form');
  if (form) form.addEventListener('submit', (event) => { event.preventDefault(); runSearch({ document: doc }); });
  doc.addEventListener('click', (event) => {
    if (event.target.closest('[data-action="runSearch"]')) runSearch({ document: doc });
  });
  return DEMO_ITEMS.length;
}

if (typeof window !== 'undefined' && window.document && !globalThis.__APP_TEST__) init();

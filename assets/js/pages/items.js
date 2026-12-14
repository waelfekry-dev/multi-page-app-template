import { CATEGORIES } from '../data/categories.js';
import { ITEMS } from '../data/items.js';
import { boot, emptyState, loadDelay, renderItemGrid, showSkeleton, hideSkeleton, wireCardActions } from '../ui.js';
import { prepareData } from '../data/live.js';

export function renderChips(doc, container, categories, activeId = '') {
  container.innerHTML = '';
  const all = doc.createElement('a');
  all.className = `chip${activeId ? '' : ' is-active'}`;
  all.href = 'items.html';
  all.dataset.nav = '';
  all.dataset.page = 'items';
  all.textContent = 'الكل';
  container.appendChild(all);
  categories.forEach((category) => {
    const chip = doc.createElement('a');
    chip.className = `chip${activeId === category.id ? ' is-active' : ''}`;
    chip.href = `category.html?id=${category.id}`;
    chip.dataset.nav = '';
    chip.dataset.page = 'category';
    chip.textContent = category.name;
    container.appendChild(chip);
  });
  return container.children.length;
}

export async function init(env = {}) {
  const doc = env.document ?? globalThis.document;
  const storage = env.storage ?? globalThis.localStorage;
  const load = env.load ?? loadDelay;
  await prepareData(env);
  boot(doc, storage, 'items');
  renderChips(doc, doc.querySelector('#items-chips'), CATEGORIES);

  const skeleton = doc.querySelector('#items-skeleton');
  const grid = doc.querySelector('#items');
  showSkeleton(doc, skeleton, { cards: 4, lines: 0 });
  grid.hidden = true;
  await load();
  hideSkeleton(skeleton);
  grid.hidden = false;
  const cards = renderItemGrid(doc, grid, ITEMS, CATEGORIES, storage);
  wireCardActions(doc, grid, storage);
  if (cards === 0) {
    grid.appendChild(emptyState(doc, { ico: 'box', title: 'لا توجد عناصر', text: 'البيانات التجريبية فارغة.' }));
  }
  return cards;
}

if (typeof window !== 'undefined' && window.document && !globalThis.__APP_TEST__) init();

import { CATEGORIES } from '../data/categories.js';
import { ITEMS } from '../data/items.js';
import { readFavorites } from '../store.js';
import { boot, emptyState, loadDelay, renderItemGrid, showSkeleton, hideSkeleton, wireCardActions } from '../ui.js';
import { prepareData } from '../data/live.js';

export function renderFavorites(env = {}) {
  const doc = env.document ?? globalThis.document;
  const storage = env.storage ?? globalThis.localStorage;
  const ids = readFavorites(storage);
  const items = ITEMS.filter((item) => ids.includes(item.id));
  const grid = doc.querySelector('#favorites');
  grid.innerHTML = '';
  const cards = renderItemGrid(doc, grid, items, CATEGORIES, storage);
  if (cards === 0) {
    grid.appendChild(emptyState(doc, {
      ico: 'heart',
      title: 'لا شيء في المفضلة',
      text: 'اضغط القلب على أي عنصر ليظهر هنا.',
      actionLabel: 'تصفح العناصر',
      actionHref: 'items.html',
      actionPage: 'items',
    }));
  }
  const counter = doc.querySelector('#favorites-count');
  if (counter) counter.textContent = String(cards);
  return cards;
}

export async function init(env = {}) {
  const doc = env.document ?? globalThis.document;
  const storage = env.storage ?? globalThis.localStorage;
  const load = env.load ?? loadDelay;
  await prepareData(env);
  boot(doc, storage, 'favorites');
  const skeleton = doc.querySelector('#favorites-skeleton');
  const grid = doc.querySelector('#favorites');
  showSkeleton(doc, skeleton, { cards: 2, lines: 0 });
  grid.hidden = true;
  await load();
  hideSkeleton(skeleton);
  grid.hidden = false;
  const count = renderFavorites({ document: doc, storage });
  wireCardActions(doc, grid, storage);
  grid.addEventListener('click', (event) => {
    if (event.target.closest('[data-action="toggleFavoriteFromCard"]')) renderFavorites({ document: doc, storage });
  });
  return count;
}

if (typeof window !== 'undefined' && window.document && !globalThis.__APP_TEST__) init();

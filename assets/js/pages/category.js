import { CATEGORIES, findCategory } from '../data/categories.js';
import { itemsByCategory } from '../data/items.js';
import { boot, emptyState, loadDelay, renderItemGrid, showSkeleton, hideSkeleton, wireCardActions, escapeHtml } from '../ui.js';
import { prepareData } from '../data/live.js';

export function readId(search) {
  return new URLSearchParams(search || '').get('id');
}

export async function init(env = {}) {
  const doc = env.document ?? globalThis.document;
  const storage = env.storage ?? globalThis.localStorage;
  const load = env.load ?? loadDelay;
  const search = env.search ?? (globalThis.location ? globalThis.location.search : '');
  await prepareData(env);
  boot(doc, storage, 'category', { categoryId: readId(search) });

  const skeleton = doc.querySelector('#category-skeleton');
  const grid = doc.querySelector('#category-items');
  const head = doc.querySelector('#category-head');
  showSkeleton(doc, skeleton, { cards: 2, lines: 0 });
  grid.hidden = true;
  await load();
  hideSkeleton(skeleton);

  const category = findCategory(readId(search));
  grid.hidden = false;
  grid.innerHTML = '';
  if (!category) {
    head.innerHTML = '';
    grid.appendChild(emptyState(doc, {
      ico: 'alert',
      title: 'التصنيف غير موجود',
      text: 'الرابط لا يشير إلى تصنيف معروف.',
      actionLabel: 'كل التصنيفات',
      actionHref: 'categories.html',
      actionPage: 'categories',
    }));
    return { category: null, cards: 0 };
  }

  head.innerHTML = `<h2>${escapeHtml(category.name)}</h2><p class="page-intro">${itemsByCategory(category.id).length} ${itemsByCategory(category.id).length === 1 ? 'صنف' : 'أصناف'} في هذا التصنيف.</p>`;
  const cards = renderItemGrid(doc, grid, itemsByCategory(category.id), CATEGORIES, storage);
  wireCardActions(doc, grid, storage);
  return { category: category.id, cards };
}

if (typeof window !== 'undefined' && window.document && !globalThis.__APP_TEST__) init();

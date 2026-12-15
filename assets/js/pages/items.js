import { CATEGORIES } from '../data/categories.js';
import { ITEMS } from '../data/items.js';
import { boot, emptyState, loadDelay, renderItemGrid, showSkeleton, hideSkeleton, wireCardActions } from '../ui.js';
import { prepareData } from '../data/live.js';

export async function init(env = {}) {
  const doc = env.document ?? globalThis.document;
  const storage = env.storage ?? globalThis.localStorage;
  const load = env.load ?? loadDelay;
  await prepareData(env);
  boot(doc, storage, 'items');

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
    grid.appendChild(emptyState(doc, { ico: 'box', title: 'لا توجد عناصر', text: 'لا توجد أصناف لعرضها.' }));
  }
  return cards;
}

if (typeof window !== 'undefined' && window.document && !globalThis.__APP_TEST__) init();

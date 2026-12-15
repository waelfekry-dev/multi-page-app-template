import { CATEGORIES } from '../data/categories.js';
import { ITEMS } from '../data/items.js';
import { unavailableItems } from '../data/availability.js';
import { boot, emptyState, loadDelay, renderItemGrid, showSkeleton, hideSkeleton, wireCardActions } from '../ui.js';
import { prepareData } from '../data/live.js';

// صفحة «غير متوفر حاليًا»: الأصناف اللي المدير وقّفها، عشان العميل يعرف إنها هترجع مش إنها اختفت.
export function renderUnavailable(env = {}) {
  const doc = env.document ?? globalThis.document;
  const storage = env.storage ?? globalThis.localStorage;
  const items = unavailableItems(ITEMS);
  const grid = doc.querySelector('#unavailable');
  grid.innerHTML = '';
  const cards = renderItemGrid(doc, grid, items, CATEGORIES, storage);
  if (cards === 0) {
    grid.appendChild(emptyState(doc, {
      ico: 'check',
      title: 'كل الأصناف متوفرة',
      text: 'مفيش حاجة موقوفة دلوقتي. أي صنف يوقف هيظهر هنا.',
      actionLabel: 'تصفح العناصر',
      actionHref: 'items.html',
      actionPage: 'items',
    }));
  }
  const counter = doc.querySelector('#unavailable-count');
  if (counter) counter.textContent = String(cards);
  return cards;
}

export async function init(env = {}) {
  const doc = env.document ?? globalThis.document;
  const storage = env.storage ?? globalThis.localStorage;
  const load = env.load ?? loadDelay;
  await prepareData(env);
  boot(doc, storage, 'unavailable');
  const skeleton = doc.querySelector('#unavailable-skeleton');
  const grid = doc.querySelector('#unavailable');
  showSkeleton(doc, skeleton, { cards: 2, lines: 0 });
  grid.hidden = true;
  await load();
  hideSkeleton(skeleton);
  grid.hidden = false;
  const count = renderUnavailable({ document: doc, storage });
  wireCardActions(doc, grid, storage);
  return count;
}

if (typeof window !== 'undefined' && window.document && !globalThis.__APP_TEST__ && window.document.body?.dataset?.page === 'unavailable') init();

import { CATEGORIES } from '../data/categories.js';
import { ITEMS, searchItems } from '../data/items.js';
import { boot, emptyState, loadDelay, renderItemGrid, showSkeleton, hideSkeleton, wireCardActions } from '../ui.js';
import { prepareData } from '../data/live.js';

export function runSearch(env = {}) {
  const doc = env.document ?? globalThis.document;
  const storage = env.storage ?? globalThis.localStorage;
  const input = doc.querySelector('#q');
  const query = input ? input.value : '';
  const results = searchItems(query, ITEMS);
  const grid = doc.querySelector('#results');
  grid.innerHTML = '';
  const cards = renderItemGrid(doc, grid, results, CATEGORIES, storage);
  if (cards === 0) {
    grid.appendChild(emptyState(doc, { ico: 'search', title: 'مفيش نتائج بالكود أو الاسم ده', text: 'جرّب كود الصنف أو جزء من اسمه، أو تصفح التصنيفات.' }));
  }
  const counter = doc.querySelector('#results-count');
  if (counter) counter.textContent = String(cards);
  const title = doc.querySelector('#results-title');
  if (title) title.textContent = query.trim() ? `نتائج البحث عن «${query.trim()}»` : 'كل العناصر';
  return cards;
}

export function clearSearch(env = {}) {
  const doc = env.document ?? globalThis.document;
  const input = doc.querySelector('#q');
  if (input) input.value = '';
  return runSearch({ document: doc, storage: env.storage });
}

export async function init(env = {}) {
  const doc = env.document ?? globalThis.document;
  const storage = env.storage ?? globalThis.localStorage;
  const load = env.load ?? loadDelay;
  await prepareData(env);
  boot(doc, storage, 'search');
  const skeleton = doc.querySelector('#search-skeleton');
  const grid = doc.querySelector('#results');
  showSkeleton(doc, skeleton, { cards: 2, lines: 0 });
  grid.hidden = true;
  await load();
  hideSkeleton(skeleton);
  grid.hidden = false;

  const input = doc.querySelector('#q');
  if (input) {
    input.addEventListener('input', () => runSearch({ document: doc, storage }));
    input.addEventListener('search', () => runSearch({ document: doc, storage }));
  }
  const form = doc.querySelector('#search-form');
  if (form) form.addEventListener('submit', (event) => { event.preventDefault(); runSearch({ document: doc, storage }); });
  doc.addEventListener('click', (event) => {
    if (event.target.closest('[data-action="clearSearch"]')) clearSearch({ document: doc, storage });
  });
  wireCardActions(doc, grid, storage);
  return runSearch({ document: doc, storage });
}

if (typeof window !== 'undefined' && window.document && !globalThis.__APP_TEST__) init();

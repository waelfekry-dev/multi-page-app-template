import { CATEGORIES } from '../data/categories.js';
import { itemsByCategory } from '../data/items.js';
import { boot, emptyState, escapeHtml, icon, loadDelay, showSkeleton, hideSkeleton } from '../ui.js';
import { prepareData } from '../data/live.js';

export function renderCategories(doc, container, categories) {
  container.innerHTML = '';
  if (categories.length === 0) {
    container.appendChild(emptyState(doc, { ico: 'grid', title: 'لا توجد تصنيفات', text: 'تظهر التصنيفات هنا بعد ما تتوفر بيانات المتجر.' }));
    return 0;
  }
  categories.forEach((category) => {
    const items = itemsByCategory(category.id);
    const count = items.length;
    const photoItem = items.find((item) => item && item.photo);
    const card = doc.createElement('a');
    card.className = 'card cat-card';
    card.href = `category.html?id=${category.id}`;
    card.dataset.nav = '';
    card.dataset.page = 'category';
    card.innerHTML = [
      `<div class="thumb" style="--a:${category.a};--b:${category.b}">${photoItem
        ? `<img class="thumb-img" src="${escapeHtml(photoItem.photo)}" alt="" loading="lazy" referrerpolicy="no-referrer">`
        : icon(category.icon)}</div>`,
      `<div class="card-body"><h3>${escapeHtml(category.name)}</h3><p class="muted small">${count} ${count === 1 ? 'صنف' : 'أصناف'}</p></div>`,
    ].join('');
    container.appendChild(card);
  });
  return container.children.length;
}

export async function init(env = {}) {
  const doc = env.document ?? globalThis.document;
  const storage = env.storage ?? globalThis.localStorage;
  const load = env.load ?? loadDelay;
  await prepareData(env);
  boot(doc, storage, 'categories');
  const skeleton = doc.querySelector('#categories-skeleton');
  const grid = doc.querySelector('#categories');
  showSkeleton(doc, skeleton, { cards: 2, lines: 0 });
  grid.hidden = true;
  await load();
  hideSkeleton(skeleton);
  grid.hidden = false;
  return renderCategories(doc, grid, CATEGORIES);
}

if (typeof window !== 'undefined' && window.document && !globalThis.__APP_TEST__) init();

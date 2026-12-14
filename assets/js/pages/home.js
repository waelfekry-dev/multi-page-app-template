import { CATEGORIES } from '../data/categories.js';
import { ITEMS } from '../data/items.js';
import { boot, icon, loadDelay, renderItemGrid, showSkeleton, hideSkeleton, wireCardActions } from '../ui.js';
import { prepareData } from '../data/live.js';

export function renderCategoryStrip(doc, container, categories) {
  container.innerHTML = '';
  categories.forEach((category) => {
    const tile = doc.createElement('a');
    tile.className = 'cat-tile';
    tile.href = `category.html?id=${category.id}`;
    tile.dataset.nav = '';
    tile.dataset.page = 'category';
    tile.innerHTML = `<span class="cat-ico" style="background:${category.a}">${icon(category.icon)}</span><span>${category.name}</span>`;
    container.appendChild(tile);
  });
  return container.children.length;
}

export async function init(env = {}) {
  const doc = env.document ?? globalThis.document;
  const storage = env.storage ?? globalThis.localStorage;
  const load = env.load ?? loadDelay;
  await prepareData(env);
  boot(doc, storage, 'home');

  const skeleton = doc.querySelector('#home-skeleton');
  const content = doc.querySelector('#home-content');
  showSkeleton(doc, skeleton, { cards: 2, lines: 1 });
  content.hidden = true;
  await load();

  hideSkeleton(skeleton);
  content.hidden = false;
  const tiles = renderCategoryStrip(doc, doc.querySelector('#home-categories'), CATEGORIES);
  const top = ITEMS.filter((item) => item.rating >= 4.5).slice(0, 4);
  const cards = renderItemGrid(doc, doc.querySelector('#home-items'), top, CATEGORIES, storage);
  wireCardActions(doc, doc.querySelector('#home-items'), storage);
  return { tiles, cards };
}

if (typeof window !== 'undefined' && window.document && !globalThis.__APP_TEST__) init();

import { CATEGORIES } from '../data/categories.js';
import { ITEMS } from '../data/items.js';
import { boot, icon, loadDelay, renderItemGrid, showSkeleton, hideSkeleton, wireCardActions } from '../ui.js';
import { liveAds, liveOffers, prepareData } from '../data/live.js';

// شريط تصنيفات صغير أفقي بيفلتر شبكة المنتجات في نفس الصفحة.
export function renderCategoryFilter(doc, container, categories, active = 'all') {
  if (!container) return 0;
  container.innerHTML = '';
  const chip = (id, label) => {
    const button = doc.createElement('button');
    button.type = 'button';
    button.className = 'catfilter-chip' + (id === active ? ' is-active' : '');
    button.dataset.action = 'filterCategory';
    button.dataset.category = id;
    button.setAttribute('role', 'tab');
    button.setAttribute('aria-selected', String(id === active));
    button.textContent = label;
    container.appendChild(button);
    return button;
  };
  chip('all', 'الكل');
  categories.forEach((category) => chip(category.id, category.name));
  return container.children.length;
}

export function renderAds(doc, container, ads) {
  if (!container) return 0;
  const active = (ads || []).filter((ad) => ad && (ad.text || ad.photo));
  container.innerHTML = '';
  container.hidden = active.length === 0;
  active.forEach((ad) => {
    const card = doc.createElement(ad.link ? 'a' : 'div');
    card.className = 'ad-card';
    if (ad.link) { card.href = ad.link; card.rel = 'noopener'; card.target = '_blank'; }
    card.innerHTML = [
      ad.photo ? `<img class="ad-img" src="${ad.photo}" alt="" loading="lazy">` : '',
      ad.text ? `<span class="ad-text">${ad.text}</span>` : '',
    ].join('');
    container.appendChild(card);
  });
  return active.length;
}

export function renderOffers(doc, container, offers) {
  if (!container) return 0;
  const active = (offers || []).filter((offer) => offer && (offer.name || offer.desc));
  container.innerHTML = '';
  container.hidden = active.length === 0;
  active.forEach((offer) => {
    const chip = doc.createElement('div');
    chip.className = 'offer-chip';
    const badge = offer.kind === 'percent' ? `${offer.value}%` : `${offer.value} ج.م`;
    chip.innerHTML = `<span class="offer-badge">${badge}</span><span class="offer-name">${offer.name || offer.desc}</span>`;
    container.appendChild(chip);
  });
  return active.length;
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
  const filter = doc.querySelector('#home-catfilter');
  const grid = doc.querySelector('#home-items');
  const ads = renderAds(doc, doc.querySelector('#home-ads'), liveAds());
  let active = 'all';
  const draw = () => {
    const list = active === 'all' ? ITEMS : ITEMS.filter((item) => item.category === active);
    const cards = renderItemGrid(doc, grid, list, CATEGORIES, storage);
    renderCategoryFilter(doc, filter, CATEGORIES, active);
    return cards;
  };
  const cards = draw();
  wireCardActions(doc, grid, storage);
  if (filter) {
    filter.addEventListener('click', (event) => {
      const button = event.target.closest('[data-action="filterCategory"]');
      if (!button) return;
      active = button.dataset.category || 'all';
      draw();
      wireCardActions(doc, grid, storage);
    });
  }
  return { cards, chips: filter ? filter.children.length : 0, ads };
}

if (typeof window !== 'undefined' && window.document && !globalThis.__APP_TEST__) init();

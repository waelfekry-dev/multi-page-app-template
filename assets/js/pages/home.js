import { CATEGORIES } from '../data/categories.js';
import { ITEMS } from '../data/items.js';
import { boot, icon, loadDelay, renderItemGrid, showSkeleton, hideSkeleton, wireCardActions } from '../ui.js';
import { liveAds, liveOffers, prepareData } from '../data/live.js';

export function renderCategoryStrip(doc, container, categories) {
  container.innerHTML = '';
  categories.forEach((category) => {
    const tile = doc.createElement('a');
    tile.className = 'cat-tile';
    tile.href = `category.html?id=${category.id}`;
    tile.dataset.nav = '';
    tile.dataset.page = 'category';
    tile.innerHTML = `<span class="cat-ico" style="background:linear-gradient(135deg, ${category.a}, ${category.b || category.a})">${icon(category.icon)}</span><span>${category.name}</span>`;
    container.appendChild(tile);
  });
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
  const tiles = renderCategoryStrip(doc, doc.querySelector('#home-categories'), CATEGORIES);
  const top = ITEMS.filter((item) => item.rating >= 4.5).slice(0, 4);
  const ads = renderAds(doc, doc.querySelector('#home-ads'), liveAds());
  const offers = renderOffers(doc, doc.querySelector('#home-offers'), liveOffers());
  const cards = renderItemGrid(doc, doc.querySelector('#home-items'), top, CATEGORIES, storage);
  wireCardActions(doc, doc.querySelector('#home-items'), storage);
  return { tiles, cards, ads, offers };
}

if (typeof window !== 'undefined' && window.document && !globalThis.__APP_TEST__) init();

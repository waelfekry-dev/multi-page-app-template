import { CATEGORIES, findCategory } from '../data/categories.js';
import { findItem } from '../data/items.js';
import { addToCart, isFavorite, toggleFavorite } from '../store.js';
import { boot, emptyState, escapeHtml, icon, loadDelay, price, renderBadges, showSkeleton, hideSkeleton, stars, thumbStyle, toast } from '../ui.js';
import { prepareData } from '../data/live.js';

export function readId(search) {
  return new URLSearchParams(search || '').get('id');
}

export function renderItem(doc, item, category, storage) {
  const box = doc.querySelector('#item');
  const qty = Number(box.dataset.qty || 1);
  const fav = isFavorite(storage, item.id);
  box.dataset.state = 'found';
  box.innerHTML = [
    `<div class="thumb lg" style="${thumbStyle(category)}">${icon(category.icon)}</div>`,
    '<div class="stack-sm" style="margin-top:14px">',
    `<div class="row-between"><h2>${escapeHtml(item.name)}</h2>${stars(item.rating)}</div>`,
    `<p class="muted small">${escapeHtml(category.name)}</p>`,
    `<div class="row"><span class="price" style="font-size:20px">${price(item.price)}</span>${item.oldPrice ? `<span class="price old">${price(item.oldPrice)}</span>` : ''}</div>`,
    `<p>${escapeHtml(item.desc)}</p>`,
    '</div>',
    '<div class="row-between" style="margin-top:16px">',
    `<div class="qty" role="group" aria-label="الكمية"><button type="button" data-action="decQty" aria-label="تقليل">−</button><span class="val" id="qty-value">${qty}</span><button type="button" data-action="incQty" aria-label="زيادة">+</button></div>`,
    `<button class="btn btn-ghost" type="button" data-action="toggleFavoriteFromDetail" data-id="${item.id}" aria-pressed="${fav}">${fav ? '♥ في المفضلة' : '♡ أضف للمفضلة'}</button>`,
    '</div>',
    '<div class="row" style="margin-top:16px">',
    `<button class="btn btn-primary btn-block" type="button" data-action="addToCartFromDetail" data-id="${item.id}">أضف للسلة</button>`,
    '<a class="btn btn-block" href="cart.html" data-nav data-page="cart">الذهاب للسلة</a>',
    '</div>',
  ].join('');
  return item;
}

export function incQty(env = {}) {
  const doc = env.document ?? globalThis.document;
  const box = doc.querySelector('#item');
  box.dataset.qty = String(Number(box.dataset.qty || 1) + 1);
  doc.querySelector('#qty-value').textContent = box.dataset.qty;
  return Number(box.dataset.qty);
}

export function decQty(env = {}) {
  const doc = env.document ?? globalThis.document;
  const box = doc.querySelector('#item');
  box.dataset.qty = String(Math.max(1, Number(box.dataset.qty || 1) - 1));
  doc.querySelector('#qty-value').textContent = box.dataset.qty;
  return Number(box.dataset.qty);
}

export function addToCartFromDetail(env, id) {
  const doc = env.document ?? globalThis.document;
  const storage = env.storage ?? globalThis.localStorage;
  const qty = Number(doc.querySelector('#item').dataset.qty || 1);
  addToCart(storage, id, qty);
  renderBadges(doc, storage);
  toast(doc, 'تمت الإضافة إلى السلة');
  return { id, qty };
}

export function toggleFavoriteFromDetail(env, id) {
  const doc = env.document ?? globalThis.document;
  const storage = env.storage ?? globalThis.localStorage;
  const list = toggleFavorite(storage, id);
  const on = list.includes(id);
  const button = doc.querySelector('[data-action="toggleFavoriteFromDetail"]');
  if (button) {
    button.textContent = on ? '♥ في المفضلة' : '♡ أضف للمفضلة';
    button.setAttribute('aria-pressed', String(on));
  }
  renderBadges(doc, storage);
  toast(doc, on ? 'أُضيف إلى المفضلة' : 'أُزيل من المفضلة');
  return on;
}

export async function init(env = {}) {
  const doc = env.document ?? globalThis.document;
  const storage = env.storage ?? globalThis.localStorage;
  const load = env.load ?? loadDelay;
  const search = env.search ?? (globalThis.location ? globalThis.location.search : '');
  await prepareData(env);
  boot(doc, storage, 'item');

  const skeleton = doc.querySelector('#item-skeleton');
  const box = doc.querySelector('#item');
  showSkeleton(doc, skeleton, { cards: 1, lines: 2 });
  box.hidden = true;
  await load();
  hideSkeleton(skeleton);
  box.hidden = false;
  box.dataset.qty = '1';

  const item = findItem(readId(search));
  if (!item) {
    box.dataset.state = 'missing';
    box.innerHTML = '';
    box.appendChild(emptyState(doc, {
      ico: 'alert',
      title: 'العنصر غير موجود',
      text: 'رقم العنصر في الرابط غير صحيح.',
      actionLabel: 'تصفح العناصر',
      actionHref: 'items.html',
      actionPage: 'items',
    }));
    return { item: null };
  }

  renderItem(doc, item, findCategory(item.category) || CATEGORIES[0], storage);
  box.addEventListener('click', (event) => {
    const button = event.target.closest('[data-action]');
    if (!button) return;
    const action = button.dataset.action;
    if (action === 'incQty') incQty({ document: doc });
    if (action === 'decQty') decQty({ document: doc });
    if (action === 'addToCartFromDetail') addToCartFromDetail({ document: doc, storage }, button.dataset.id);
    if (action === 'toggleFavoriteFromDetail') toggleFavoriteFromDetail({ document: doc, storage }, button.dataset.id);
  });
  return { item: item.id };
}

if (typeof window !== 'undefined' && window.document && !globalThis.__APP_TEST__) init();

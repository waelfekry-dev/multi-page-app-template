import { CATEGORIES, findCategory } from '../data/categories.js';
import { findItem } from '../data/items.js';
import { addToCart, isFavorite, toggleFavorite } from '../store.js';
import { discountBadge, boot, emptyState, escapeHtml, icon, loadDelay, price, qtyLabel, renderBadges, safeImageUrl, showSkeleton, hideSkeleton, stars, thumbStyle, toast } from '../ui.js';
import { prepareData } from '../data/live.js';
import { openViewer } from '../viewer.js';

export function readId(search) {
  return new URLSearchParams(search || '').get('id');
}

// صور الصنف: الأساسية كبيرة، والباقي صف صور تحت clinك عليها تكبّرها. صنف بصورة واحدة زي الأول بالظبط.
export function itemPhotos(item) {
  const photos = Array.isArray(item.photos) ? item.photos.filter(Boolean) : [];
  if (photos.length > 0) return photos.slice(0, 4);
  return item.photo ? [item.photo] : [];
}

export function galleryMarkup(item, category) {
  const photos = itemPhotos(item);
  if (photos.length === 0) {
    return `<div class="thumb lg" style="${thumbStyle(category)}">${icon(category.icon)}</div>`;
  }
  const main = `<button class="thumb lg thumb-zoom" type="button" style="${thumbStyle(category)}" data-action="openViewer" data-index="0" aria-label="تكبير صورة ${escapeHtml(item.name)}"><img class="thumb-img" id="item-photo" src="${escapeHtml(safeImageUrl(photos[0]))}" alt="${escapeHtml(item.name)}" referrerpolicy="no-referrer" loading="eager"></button>`;
  if (photos.length === 1) return main;
  const thumbs = photos.map((url, index) => (
    `<button class="photo-thumb${index === 0 ? ' is-active' : ''}" type="button" data-action="openViewer" data-index="${index}" data-src="${escapeHtml(safeImageUrl(url))}" aria-label="تكبير صورة ${index + 1}" aria-pressed="${index === 0 ? 'true' : 'false'}">`
    + `<img src="${escapeHtml(safeImageUrl(url))}" alt="" referrerpolicy="no-referrer" loading="lazy" decoding="async"></button>`
  )).join('');
  return `${main}<div class="photo-row" role="group" aria-label="صور الصنف">${thumbs}</div>`;
}

// تبديل الصورة الكبيرة من الصور الصغيرة.
export function showPhoto(env = {}) {
  const doc = env.document ?? globalThis.document;
  const button = env.button || (env.target && env.target.closest('[data-action="showPhoto"]'));
  if (!button) return false;
  const src = button.getAttribute('data-src') || '';
  const main = doc.querySelector('#item-photo');
  if (!src || !main) return false;
  main.src = src;
  doc.querySelectorAll('.photo-thumb').forEach((thumb) => {
    const active = thumb === button;
    thumb.classList.toggle('is-active', active);
    thumb.setAttribute('aria-pressed', active ? 'true' : 'false');
  });
  return true;
}

export function renderItem(doc, item, category, storage) {
  const box = doc.querySelector('#item');
  // الوحدة تحدد خطوة الكمية: الأصناف بالكيلو تبدأ من نص كيلو.
  box.dataset.unit = item.unit === 'كيلو' ? 'كيلو' : 'قطعة';
  const start = box.dataset.unit === 'كيلو' ? 0.5 : 1;
  // كل صنف بيبدأ بكميته الصح: نص كيلو للكيلو وواحد للقطعة (مايفضلش 0.5 من صنف كيلو سابق).
  box.dataset.qty = String(start);
  const qty = Number(box.dataset.qty || start);
  const fav = isFavorite(storage, item.id);
  box.dataset.state = 'found';
  box.innerHTML = [
    galleryMarkup(item, category),
    '<div class="stack-sm" style="margin-top:14px">',
    `<div class="row-between"><h2>${escapeHtml(item.name)}</h2>${stars(item.rating)}</div>`,
    `<p class="muted small">${escapeHtml(category.name)}${item.unit === 'كيلو' ? ' · الوحدة: كيلو' : ''}</p>`,
    `<div class="row"><span class="price" style="font-size:20px">${price(item.price)}</span>${item.oldPrice ? `<span class="price old">${price(item.oldPrice)}</span>` : ''}${discountBadge(item)}</div>`,
    `<p>${escapeHtml(item.desc)}</p>`,
    '</div>',
    '<div class="row-between" style="margin-top:16px">',
    `<div class="qty" role="group" aria-label="الكمية"><button type="button" data-action="decQty" aria-label="تقليل">−</button><span class="val" id="qty-value">${box.dataset.unit === 'كيلو' ? qtyLabel(qty, 'كيلو') : qty}</span><button type="button" data-action="incQty" aria-label="زيادة">+</button></div>`,
    `<button class="btn btn-ghost" type="button" data-action="toggleFavoriteFromDetail" data-id="${escapeHtml(item.id)}" aria-pressed="${fav}">${fav ? '♥ في المفضلة' : '♡ أضف للمفضلة'}</button>`,
    '</div>',
    item.unavailable ? [
      '<div class="summary" id="item-unavailable" style="margin-top:16px">',
      '<div class="strong">غير متوفر حاليًا</div>',
      '<p class="muted small" style="margin:6px 0 0">الصنف ده هيرجع تاني قريب. تقدر تشوف باقي الأصناف غير المتوفرة.</p>',
      '<a class="btn btn-block" style="margin-top:10px" href="unavailable.html" data-nav data-page="unavailable">شوف غير المتوفر</a>',
      '</div>',
    ].join('') : [
      '<div class="row" style="margin-top:16px">',
      `<button class="btn btn-primary btn-block" type="button" data-action="addToCartFromDetail" data-id="${escapeHtml(item.id)}">أضف للسلة</button>`,
      '<a class="btn btn-block" href="cart.html" data-nav data-page="cart">الذهاب للسلة</a>',
      '</div>',
    ].join(''),
  ].join('');
  return item;
}

// خطوة الكمية على صفحة العنصر: نص كيلو للأصناف بالكيلو، وواحد للقطع.
function stepOf(doc) {
  return doc.querySelector('#item').dataset.unit === 'كيلو' ? 0.5 : 1;
}

function round(value) {
  return Math.round(value * 10) / 10;
}

export function incQty(env = {}) {
  const doc = env.document ?? globalThis.document;
  const box = doc.querySelector('#item');
  box.dataset.qty = String(round(Number(box.dataset.qty || 1) + stepOf(doc)));
  doc.querySelector('#qty-value').textContent = qtyLabel(box.dataset.qty, box.dataset.unit);
  return Number(box.dataset.qty);
}

export function decQty(env = {}) {
  const doc = env.document ?? globalThis.document;
  const box = doc.querySelector('#item');
  const step = stepOf(doc);
  box.dataset.qty = String(Math.max(step, round(Number(box.dataset.qty || 1) - step)));
  doc.querySelector('#qty-value').textContent = qtyLabel(box.dataset.qty, box.dataset.unit);
  return Number(box.dataset.qty);
}

export function addToCartFromDetail(env, id) {
  const doc = env.document ?? globalThis.document;
  const storage = env.storage ?? globalThis.localStorage;
  const qty = Number(doc.querySelector('#item').dataset.qty || 1);
  const result = addToCart(storage, id, qty);
  if (result && result.ok === false) { toast(doc, result.error); return result; }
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
    if (action === 'showPhoto') showPhoto({ document: doc, button });
    if (action === 'openViewer') openViewer({ document: doc, window: env.window ?? globalThis.window, photos: itemPhotos(item), index: Number(button.dataset.index || 0), title: item.name });
  });
  return { item: item.id };
}

if (typeof window !== 'undefined' && window.document && !globalThis.__APP_TEST__) init();

import { ITEMS } from '../data/items.js';
import { CATEGORIES, findCategory } from '../data/categories.js';
import { readAvailability, writeAvailability } from '../store.js';
import { boot, guardRole, icon, loadDelay, price, showSkeleton, hideSkeleton, thumbStyle, toast } from '../ui.js';
import { prepareData } from '../data/live.js';

export function renderItems(env = {}) {
  const doc = env.document ?? globalThis.document;
  const storage = env.storage ?? globalThis.localStorage;
  const off = readAvailability(storage);
  const list = doc.querySelector('#owner-items');
  list.innerHTML = '';
  ITEMS.forEach((item) => {
    const category = findCategory(item.category) || CATEGORIES[0];
    const available = !off.includes(item.id);
    const row = doc.createElement('div');
    row.className = 'list-row';
    row.dataset.itemId = item.id;
    row.innerHTML = [
      `<span class="thumb" style="${thumbStyle(category)};width:44px;height:44px;border-radius:12px">${icon(category.icon)}</span>`,
      `<span class="grow"><span class="title">${item.name}</span><span class="muted small" style="display:block">${price(item.price)}</span></span>`,
      `<span class="pill ${available ? 'ok' : ''}">${available ? 'متاح' : 'غير متاح'}</span>`,
      `<button class="btn btn-sm" type="button" data-action="toggleAvailability" data-id="${item.id}">${available ? 'إيقاف' : 'تشغيل'}</button>`,
    ].join('');
    list.appendChild(row);
  });
  const counter = doc.querySelector('#owner-items-count');
  if (counter) counter.textContent = String(ITEMS.length);
  return ITEMS.length;
}

export function toggleAvailability(env, id) {
  const doc = env.document ?? globalThis.document;
  const storage = env.storage ?? globalThis.localStorage;
  const off = readAvailability(storage);
  const next = off.includes(id) ? off.filter((entry) => entry !== id) : [...off, id];
  writeAvailability(storage, next);
  toast(doc, next.includes(id) ? 'العنصر أصبح غير متاح' : 'العنصر أصبح متاحاً');
  return renderItems({ document: doc, storage });
}

export async function init(env = {}) {
  const doc = env.document ?? globalThis.document;
  const storage = env.storage ?? globalThis.localStorage;
  const load = env.load ?? loadDelay;
  await prepareData(env);
  boot(doc, storage, 'owner-items');
  const gate = guardRole(doc, storage, 'owner', 'صاحب المحل');
  if (!gate.allowed) return { allowed: false };
  const skeleton = doc.querySelector('#owner-skeleton');
  showSkeleton(doc, skeleton, { cards: 1, lines: 2 });
  await load();
  hideSkeleton(skeleton);
  doc.addEventListener('click', (event) => {
    const button = event.target.closest('[data-action="toggleAvailability"]');
    if (button) toggleAvailability({ document: doc, storage }, button.dataset.id);
  });
  return { allowed: true, items: renderItems({ document: doc, storage }) };
}

if (typeof window !== 'undefined' && window.document && !globalThis.__APP_TEST__) init();

import { readOrders } from '../store.js';
import { boot, emptyState, escapeHtml, guardRole, icon, loadDelay, price, showSkeleton, hideSkeleton } from '../ui.js';
import { prepareData } from '../data/live.js';

const OPEN = ['new', 'preparing', 'delivering'];

export function renderDeliveries(env = {}) {
  const doc = env.document ?? globalThis.document;
  const storage = env.storage ?? globalThis.localStorage;
  const list = doc.querySelector('#driver-orders');
  const empty = doc.querySelector('#driver-empty');
  const orders = readOrders(storage).filter((order) => OPEN.includes(order.status));
  list.innerHTML = '';
  if (orders.length === 0) {
    list.hidden = true;
    empty.hidden = false;
    empty.innerHTML = '';
    empty.appendChild(emptyState(doc, { ico: 'truck', title: 'لا توصيلات حالياً', text: 'الطلبات المفتوحة ستظهر هنا.' }));
    return 0;
  }
  list.hidden = false;
  empty.hidden = true;
  orders.forEach((order) => {
    const row = doc.createElement('a');
    row.className = 'list-row';
    row.href = `driver-delivery.html?id=${order.id}`;
    row.dataset.nav = '';
    row.dataset.page = 'driver-delivery';
    row.dataset.orderId = order.id;
    row.innerHTML = [
      `<span class="cat-ico">${icon('truck')}</span>`,
      `<span class="grow"><span class="title">${escapeHtml(order.id)}</span><span class="muted small" style="display:block">${escapeHtml(order.address.address)}</span></span>`,
      `<span class="pill">${price(order.total)}</span>`,
    ].join('');
    list.appendChild(row);
  });
  return orders.length;
}

export async function init(env = {}) {
  const doc = env.document ?? globalThis.document;
  const storage = env.storage ?? globalThis.localStorage;
  const load = env.load ?? loadDelay;
  await prepareData(env);
  boot(doc, storage, 'driver-home');
  const gate = guardRole(doc, storage, 'driver', 'المندوب');
  if (!gate.allowed) return { allowed: false };
  const skeleton = doc.querySelector('#driver-skeleton');
  showSkeleton(doc, skeleton, { cards: 1, lines: 2 });
  await load();
  hideSkeleton(skeleton);
  return { allowed: true, deliveries: renderDeliveries({ document: doc, storage }) };
}

if (typeof window !== 'undefined' && window.document && !globalThis.__APP_TEST__) init();

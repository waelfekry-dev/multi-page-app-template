import { readOrders, writeOrders } from '../store.js';
import { boot, emptyState, escapeHtml, guardRole, icon, loadDelay, price, showSkeleton, hideSkeleton, toast } from '../ui.js';
import { prepareData } from '../data/live.js';

const NEXT = { new: 'preparing', preparing: 'delivering', delivering: 'delivered', delivered: 'delivered' };
const LABEL = { new: 'جديد', preparing: 'قيد التجهيز', delivering: 'في الطريق', delivered: 'تم التسليم' };

export function renderOrders(env = {}) {
  const doc = env.document ?? globalThis.document;
  const storage = env.storage ?? globalThis.localStorage;
  const list = doc.querySelector('#owner-orders');
  const empty = doc.querySelector('#owner-empty');
  const orders = readOrders(storage);
  list.innerHTML = '';
  if (orders.length === 0) {
    list.hidden = true;
    empty.hidden = false;
    empty.innerHTML = '';
    empty.appendChild(emptyState(doc, { ico: 'box', title: 'لا توجد طلبات', text: 'ستظهر طلبات العملاء هنا.' }));
    return 0;
  }
  list.hidden = false;
  empty.hidden = true;
  orders.forEach((order) => {
    const row = doc.createElement('div');
    row.className = 'list-row';
    row.dataset.orderId = order.id;
    row.innerHTML = [
      `<span class="cat-ico">${icon('box')}</span>`,
      `<span class="grow"><span class="title">${escapeHtml(order.id)}</span><span class="muted small" style="display:block">${order.items.length} عنصر · ${price(order.total)}</span></span>`,
      `<span class="pill ok">${LABEL[order.status] || 'جديد'}</span>`,
      `<button class="btn btn-sm" type="button" data-action="advanceStatus" data-id="${order.id}">تقديم الحالة</button>`,
    ].join('');
    list.appendChild(row);
  });
  return orders.length;
}

export function advanceStatus(env, id) {
  const doc = env.document ?? globalThis.document;
  const storage = env.storage ?? globalThis.localStorage;
  const orders = readOrders(storage).map((order) => (order.id === id ? { ...order, status: NEXT[order.status] || 'new' } : order));
  writeOrders(storage, orders);
  toast(doc, 'تم تحديث حالة الطلب');
  return renderOrders({ document: doc, storage });
}

export async function init(env = {}) {
  const doc = env.document ?? globalThis.document;
  const storage = env.storage ?? globalThis.localStorage;
  const load = env.load ?? loadDelay;
  await prepareData(env);
  boot(doc, storage, 'owner-orders');
  const gate = guardRole(doc, storage, 'owner', 'صاحب المحل');
  if (!gate.allowed) return { allowed: false };
  const skeleton = doc.querySelector('#owner-skeleton');
  showSkeleton(doc, skeleton, { cards: 1, lines: 2 });
  await load();
  hideSkeleton(skeleton);
  doc.addEventListener('click', (event) => {
    const button = event.target.closest('[data-action="advanceStatus"]');
    if (button) advanceStatus({ document: doc, storage }, button.dataset.id);
  });
  return { allowed: true, orders: renderOrders({ document: doc, storage }) };
}

if (typeof window !== 'undefined' && window.document && !globalThis.__APP_TEST__) init();

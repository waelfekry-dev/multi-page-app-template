import { loadCustomerOrders, readOrders, readSession } from '../store.js';
import { boot, emptyState, escapeHtml, icon, loadDelay, price, showSkeleton, hideSkeleton } from '../ui.js';
import { applySheetData, liveSettings, prepareData } from '../data/live.js';

const STATUS = {
  new: { label: 'جديد', cls: 'ok' },
  preparing: { label: 'قيد التجهيز', cls: 'ok' },
  delivering: { label: 'في الطريق', cls: 'ok' },
  delivered: { label: 'تم التسليم', cls: 'ok' },
};

export function renderOrders(env = {}) {
  const doc = env.document ?? globalThis.document;
  const storage = env.storage ?? globalThis.localStorage;
  const list = doc.querySelector('#orders-list');
  const empty = doc.querySelector('#orders-empty');
  const gate = doc.querySelector('#login-required');
  const session = readSession(storage);

  if (!session) {
    if (gate) gate.hidden = false;
    if (list) list.hidden = true;
    if (empty) empty.hidden = true;
    return { session: null, orders: 0 };
  }
  if (gate) gate.hidden = true;

  const orders = Array.isArray(env.orders) ? env.orders : readOrders(storage);
  list.innerHTML = '';
  list.hidden = false;
  if (orders.length === 0) {
    if (empty) empty.hidden = false;
    empty.innerHTML = '';
    empty.appendChild(emptyState(doc, {
      ico: 'box',
      title: 'لا توجد طلبات بعد',
      text: 'أول طلب هيظهر هنا.',
      actionLabel: 'تصفح العناصر',
      actionHref: 'items.html',
      actionPage: 'items',
    }));
    return { session: session.phone, orders: 0 };
  }
  if (empty) empty.hidden = true;

  orders.forEach((order) => {
    const status = STATUS[order.status] || STATUS.new;
    const row = doc.createElement('a');
    row.className = 'list-row';
    row.href = `order.html?id=${order.id}`;
    row.dataset.nav = '';
    row.dataset.page = 'order';
    row.dataset.orderId = order.id;
    row.innerHTML = [
      `<span class="cat-ico">${icon('box')}</span>`,
      `<span class="grow"><span class="title">${escapeHtml(order.id)}</span><span class="muted small" style="display:block">${order.items.length} عنصر · ${price(order.total)}</span></span>`,
      `<span class="pill ${status.cls}">${status.label}</span>`,
    ].join('');
    list.appendChild(row);
  });
  return { session: session.phone, orders: orders.length };
}

export async function init(env = {}) {
  const doc = env.document ?? globalThis.document;
  const storage = env.storage ?? globalThis.localStorage;
  const load = env.load ?? loadDelay;
  await prepareData(env);
  boot(doc, storage, 'orders');
  const skeleton = doc.querySelector('#orders-skeleton');
  showSkeleton(doc, skeleton, { cards: 1, lines: 2 });
  await load();
  hideSkeleton(skeleton);
  const online = await loadCustomerOrders(storage, { fetchImpl: env.fetchImpl });
  if (online.ok && online.driverPhone) applySheetData({ settings: { ...liveSettings(), driver_phone: online.driverPhone } });
  return renderOrders({ document: doc, storage, orders: online.ok ? online.orders : undefined });
}

if (typeof window !== 'undefined' && window.document && !globalThis.__APP_TEST__) init();

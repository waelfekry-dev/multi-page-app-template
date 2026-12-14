import { findOrder, readOrders, writeOrders } from '../store.js';
import { boot, emptyState, escapeHtml, guardRole, loadDelay, price, showSkeleton, hideSkeleton, toast } from '../ui.js';
import { prepareData } from '../data/live.js';

export function readId(search) {
  return new URLSearchParams(search || '').get('id');
}

export function renderDelivery(env = {}) {
  const doc = env.document ?? globalThis.document;
  const storage = env.storage ?? globalThis.localStorage;
  const search = env.search ?? (globalThis.location ? globalThis.location.search : '');
  const box = doc.querySelector('#delivery');
  const order = findOrder(storage, readId(search));
  box.innerHTML = '';
  if (!order) {
    box.appendChild(emptyState(doc, {
      ico: 'alert', title: 'الطلب غير موجود', text: 'لا يوجد طلب بهذا الرقم.',
      actionLabel: 'كل التوصيلات', actionHref: 'driver-home.html', actionPage: 'driver-home',
    }));
    return null;
  }
  const done = order.status === 'delivered';
  box.innerHTML = [
    `<div class="row-between"><h2>${escapeHtml(order.id)}</h2><span class="pill ${done ? 'ok' : ''}">${done ? 'تم التسليم' : 'قيد التوصيل'}</span></div>`,
    '<div class="summary" style="margin-top:14px">',
    `<div class="line"><span>العميل</span><span>${escapeHtml(order.address.name)}</span></div>`,
    `<div class="line"><span>الهاتف</span><span>${escapeHtml(order.address.phone)}</span></div>`,
    `<div class="line"><span>العنوان</span><span>${escapeHtml(order.address.address)}</span></div>`,
    `<div class="total"><span>المبلغ المطلوب</span><span>${price(order.total)}</span></div>`,
    '</div>',
    done ? '' : `<button class="btn btn-green btn-block" style="margin-top:16px" type="button" data-action="markDelivered" data-id="${order.id}">تم التسليم</button>`,
    '<a class="btn btn-ghost btn-block" style="margin-top:10px" href="driver-home.html" data-nav data-page="driver-home">رجوع للتوصيلات</a>',
  ].join('');
  return order;
}

export function markDelivered(env, id) {
  const doc = env.document ?? globalThis.document;
  const storage = env.storage ?? globalThis.localStorage;
  writeOrders(storage, readOrders(storage).map((order) => (order.id === id ? { ...order, status: 'delivered' } : order)));
  toast(doc, 'تم تسجيل التسليم');
  return renderDelivery({ document: doc, storage, search: `?id=${id}` });
}

export async function init(env = {}) {
  const doc = env.document ?? globalThis.document;
  const storage = env.storage ?? globalThis.localStorage;
  const load = env.load ?? loadDelay;
  await prepareData(env);
  boot(doc, storage, 'driver-delivery');
  const gate = guardRole(doc, storage, 'driver', 'المندوب');
  if (!gate.allowed) return { allowed: false };
  const skeleton = doc.querySelector('#delivery-skeleton');
  showSkeleton(doc, skeleton, { cards: 1, lines: 2 });
  await load();
  hideSkeleton(skeleton);
  doc.addEventListener('click', (event) => {
    const button = event.target.closest('[data-action="markDelivered"]');
    if (button) markDelivered({ document: doc, storage }, button.dataset.id);
  });
  const order = renderDelivery({ document: doc, storage, search: env.search });
  return { allowed: true, order: order ? order.id : null };
}

if (typeof window !== 'undefined' && window.document && !globalThis.__APP_TEST__) init();

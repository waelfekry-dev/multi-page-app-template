import { findOrder, readSession } from '../store.js';
import { boot, emptyState, escapeHtml, icon, loadDelay, price, showSkeleton, hideSkeleton } from '../ui.js';
import { liveDriverPhone, prepareData } from '../data/live.js';
import { PAYMENT_LABELS } from './checkout.js';

const STEPS = [
  { key: 'new', label: 'تم استلام الطلب' },
  { key: 'preparing', label: 'قيد التجهيز' },
  { key: 'delivering', label: 'في الطريق' },
  { key: 'delivered', label: 'تم التسليم' },
];

export function readId(search) {
  return new URLSearchParams(search || '').get('id');
}

export function renderOrder(env = {}) {
  const doc = env.document ?? globalThis.document;
  const storage = env.storage ?? globalThis.localStorage;
  const search = env.search ?? (globalThis.location ? globalThis.location.search : '');
  const box = doc.querySelector('#order');
  const gate = doc.querySelector('#login-required');
  const session = readSession(storage);
  box.innerHTML = '';

  if (!session) {
    if (gate) gate.hidden = false;
    box.hidden = true;
    return null;
  }
  if (gate) gate.hidden = true;
  box.hidden = false;

  const order = findOrder(storage, readId(search));
  if (!order) {
    box.appendChild(emptyState(doc, {
      ico: 'alert',
      title: 'الطلب غير موجود',
      text: 'لا يوجد طلب بهذا الرقم في هذا المتصفح.',
      actionLabel: 'طلباتي',
      actionHref: 'orders.html',
      actionPage: 'orders',
    }));
    return null;
  }

  const activeIndex = Math.max(0, STEPS.findIndex((step) => step.key === order.status));
  box.innerHTML = [
    `<div class="row-between"><h2>${escapeHtml(order.id)}</h2><span class="pill ok">${STEPS[activeIndex].label}</span></div>`,
    '<div class="summary" style="margin-top:14px">',
    ...order.items.map((item) => `<div class="line"><span>${escapeHtml(item.name)} × ${item.qty}</span><span>${price(item.price * item.qty)}</span></div>`),
    `<div class="line"><span>التوصيل</span><span>${price(order.delivery)}</span></div>`,
    `<div class="total"><span>الإجمالي</span><span>${price(order.total)}</span></div>`,
    '</div>',
    '<div class="summary" style="margin-top:14px">',
    `<div class="line"><span>الاسم</span><span>${escapeHtml(order.address.name)}</span></div>`,
    `<div class="line"><span>الهاتف</span><span>${escapeHtml(order.address.phone)}</span></div>`,
    `<div class="line"><span>العنوان</span><span>${escapeHtml(order.address.address)}</span></div>`,
    `<div class="line"><span>الدفع</span><span>${PAYMENT_LABELS[order.payment] || order.payment}</span></div>`,
    '</div>',
    '<div class="timeline" style="margin-top:18px">',
    ...STEPS.map((step, index) => {
      const state = index < activeIndex ? 'done' : index === activeIndex ? 'now' : '';
      return `<div class="step ${state}"><span class="bul"></span><div><div class="strong">${step.label}</div><div class="muted small">${index <= activeIndex ? 'تم' : 'في الانتظار'}</div></div></div>`;
    }),
    '</div>',
    liveDriverPhone() ? [
      '<div class="summary" style="margin-top:14px">',
      '<div class="line"><span>مندوب التوصيل</span><span dir="ltr">' + escapeHtml(liveDriverPhone()) + '</span></div>',
      `<a class="btn btn-primary btn-block" style="margin-top:10px" href="tel:${escapeHtml(liveDriverPhone())}">اتصل بالمندوب</a>`,
      '</div>',
    ].join('') : '',
    '<div class="row" style="margin-top:18px">',
    '<a class="btn btn-block" href="orders.html" data-nav data-page="orders">كل الطلبات</a>',
    '<a class="btn btn-ghost btn-block" href="index.html" data-nav data-page="home">الرئيسية</a>',
    '</div>',
  ].join('');
  return order;
}

export async function init(env = {}) {
  const doc = env.document ?? globalThis.document;
  const storage = env.storage ?? globalThis.localStorage;
  const load = env.load ?? loadDelay;
  await prepareData(env);
  boot(doc, storage, 'order');
  const skeleton = doc.querySelector('#order-skeleton');
  showSkeleton(doc, skeleton, { cards: 1, lines: 2 });
  await load();
  hideSkeleton(skeleton);
  const order = renderOrder({ document: doc, storage, search: env.search });
  return order ? order.id : null;
}

if (typeof window !== 'undefined' && window.document && !globalThis.__APP_TEST__) init();

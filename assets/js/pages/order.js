import { findOrder, loadCustomerOrder, readSession, signOut, writeSessionToken } from '../store.js';
import { boot, emptyState, escapeHtml, icon, loadDelay, price, showSkeleton, hideSkeleton, qtyLabel } from '../ui.js';
import { prepareData } from '../data/live.js';
import { PAYMENT_LABELS } from './checkout.js';

import { ORDER_STEPS, orderStatus } from '../data/order-status.js';

// لينك واتساب للمندوب: 01xxxxxxxxx يتحول لصيغة دولية من غير أي نص جاهز.
export function whatsappHref(phone) {
  const digits = String(phone || '').replace(/[^0-9]/g, '');
  if (!digits) return '';
  const international = digits.startsWith('0') ? `20${digits.slice(1)}` : digits;
  return `https://wa.me/${international}`;
}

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

  // الطلب بييجي من السيرفر (env.order)؛ المحلي احتياطي بس للطلبات القديمة/التجريبية.
  const order = env.order || findOrder(storage, readId(search));
  if (!order) {
    box.appendChild(emptyState(doc, {
      ico: 'alert',
      title: 'الطلب غير موجود',
      text: env.serverSays ? 'الطلب ده مش موجود في حسابك على الخادم.' : 'لا يوجد طلب بهذا الرقم.',
      actionLabel: 'طلباتي',
      actionHref: 'orders.html',
      actionPage: 'orders',
    }));
    return null;
  }

  const courierPhone = String(order.courierPhone || order.driverPhone || '').replace(/[^0-9+]/g, '');
  const status = orderStatus(order.status);
  const activeIndex = ORDER_STEPS.findIndex((step) => step.key === status.key);
  box.innerHTML = [
    `<div class="row-between"><h2>${escapeHtml(order.code || order.id)}</h2><span class="pill ${status.cls}">${status.label}</span></div>`,
    '<div class="summary" style="margin-top:14px">',
    ...order.items.map((item) => `<div class="line"><span>${escapeHtml(item.name)} × ${escapeHtml(qtyLabel(item.qty, item.unit))}</span><span>${Number(item.price) > 0 ? price(item.price * item.qty) : 'عند الطلب'}</span></div>`),
    `<div class="line"><span>التوصيل</span><span>${order.deliveryKnown === false || !(Number(order.delivery) > 0) ? 'بيتحدد عند التأكيد' : price(order.delivery)}</span></div>`,
    `<div class="total"><span>الإجمالي</span><span>${order.total === null || order.total === undefined || order.priceOnConfirm ? 'عند التأكيد' : price(order.total)}</span></div>`,
    '</div>',
    '<div class="summary" style="margin-top:14px">',
    `<div class="line"><span>الاسم</span><span>${escapeHtml(order.address.name)}</span></div>`,
    `<div class="line"><span>الهاتف</span><span>${escapeHtml(order.address.phone)}</span></div>`,
    `<div class="line"><span>العنوان</span><span>${escapeHtml(order.address.address)}</span></div>`,
    `<div class="line"><span>الدفع</span><span>${escapeHtml(PAYMENT_LABELS[order.payment] || order.payment || '')}</span></div>`,
    '</div>',
    ...(activeIndex >= 0 ? [
      '<div class="timeline" style="margin-top:18px">',
      ...ORDER_STEPS.map((step, index) => {
        const state = index < activeIndex ? 'done' : index === activeIndex ? 'now' : '';
        return `<div class="step ${state}"><span class="bul"></span><div><div class="strong">${step.label}</div><div class="muted small">${index <= activeIndex ? 'تم' : 'في الانتظار'}</div></div></div>`;
      }),
      '</div>',
    ] : []),
    courierPhone && status.key !== 'cancelled' ? [
      '<div class="summary courier-block" id="order-courier" style="margin-top:14px">',
      '<div class="strong">مندوب التوصيل</div>',
      order.courierName ? `<div class="line"><span>الاسم</span><span>${escapeHtml(order.courierName)}</span></div>` : '',
      order.courierRoute ? `<div class="line"><span>خط السير</span><span>${escapeHtml(order.courierRoute)}</span></div>` : '',
      `<div class="line"><span>الهاتف</span><span dir="ltr">${escapeHtml(courierPhone)}</span></div>`,
      '<div class="row" style="margin-top:10px">',
      `<a class="btn btn-primary" id="order-call" href="tel:${escapeHtml(courierPhone)}">اتصل بالمندوب</a>`,
      `<a class="btn btn-ghost" id="order-whatsapp" href="${escapeHtml(whatsappHref(courierPhone))}" rel="noopener">واتساب</a>`,
      '</div>',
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
  const id = env.search !== undefined ? readId(env.search) : readId(globalThis.location ? globalThis.location.search : '');
  const remote = env.loadOrder ? await env.loadOrder(id) : (env.token !== undefined ? null : await loadCustomerOrder(storage, id, { fetchImpl: env.fetchImpl }));
  if (remote && remote.sessionExpired) {
    signOut(storage);
    writeSessionToken(storage, '');
    const gate = doc.querySelector('#login-required');
    if (gate) gate.hidden = false;
    const box = doc.querySelector('#order');
    if (box) box.hidden = true;
    return null;
  }
  const order = renderOrder({
    document: doc,
    storage,
    search: env.search,
    order: remote && remote.ok ? remote.order : undefined,
    serverSays: Boolean(remote && (remote.notFound || remote.ok)),
  });
  return order ? order.id : null;
}

if (typeof window !== 'undefined' && window.document && !globalThis.__APP_TEST__
  && window.document.body && window.document.body.dataset.page === 'order') init();

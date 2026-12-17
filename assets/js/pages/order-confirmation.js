import { findOrder } from '../store.js';
import { boot, emptyState, escapeHtml, icon, loadDelay, price, showSkeleton, hideSkeleton, itemsCountLabel } from '../ui.js';
import { prepareData } from '../data/live.js';
import { paymentStatusLabel } from './order.js';
import { PAYMENT_LABELS } from './checkout.js';

export function readOrderId(search) {
  return new URLSearchParams(search || '').get('order');
}

export function renderConfirmation(env = {}) {
  const doc = env.document ?? globalThis.document;
  const storage = env.storage ?? globalThis.localStorage;
  const search = env.search ?? (globalThis.location ? globalThis.location.search : '');
  const box = doc.querySelector('#confirmation');
  const order = findOrder(storage, readOrderId(search));
  box.innerHTML = '';
  if (!order) {
    box.dataset.state = 'missing';
    box.appendChild(emptyState(doc, {
      ico: 'alert',
      title: 'لا يوجد طلب بهذا الرقم',
      text: 'الرابط لا يشير إلى طلب محفوظ في هذا المتصفح.',
      actionLabel: 'تصفح العناصر',
      actionHref: 'items.html',
      actionPage: 'items',
    }));
    return null;
  }
  box.dataset.state = 'done';
  // عدد الأصناف مش مجموع الكميات (نص كيلو صنف واحد).
  const count = order.items.length;
  // الإجمالي من الخادم بس. لو الطلب على منطقة توصيل والإجمالي لسه مش معروف،
  // ممنوع نعرض مجموع الأصناف كأنه الإجمالي — ده بيطلع رقم أقل من الحقيقة.
  const totalKnown = Number(order.total) > 0;
  const subtotalOnly = !totalKnown && Number(order.subtotal) > 0 && !order.area;
  box.innerHTML = [
    '<div class="banner ok">',
    `<span>${icon('check')}</span>`,
    `<div><div class="strong">${order.queued ? 'طلبك اتسجل وهيتنفذ أول ما النت يرجع' : 'تم تسجيل طلبك'}</div><div class="muted small">رقم الطلب ${escapeHtml(order.code || order.id)}</div></div>`,
    '</div>',
    '<div class="summary" style="margin-top:14px">',
    `<div class="line"><span>عدد العناصر</span><span>${itemsCountLabel(count)}</span></div>`,
    `<div class="line"><span>طريقة الدفع</span><span>${escapeHtml(PAYMENT_LABELS[order.payment] || order.payment || '—')}</span></div>`,
    `<div class="line"><span>رقم العملية</span><span>${escapeHtml(order.paymentRef || '—')}</span></div>`,
    `<div class="line"><span>حالة الدفع</span><span>${escapeHtml(paymentStatusLabel(order.paymentStatus, order.payment))}</span></div>`,
    `<div class="line"><span>الاسم</span><span>${escapeHtml(order.address.name)}</span></div>`,
    `<div class="line"><span>العنوان</span><span>${escapeHtml(order.address.address)}</span></div>`,
    // الأرقام من الخادم: الإجمالي لو معروف، وإلا مجموع الأصناف اللي الخادم سجله
    // بدل ما نقول «عند التأكيد» من غير أي رقم.
    `<div class="total"><span>${totalKnown ? 'الإجمالي' : (subtotalOnly ? 'مجموع الأصناف' : 'الإجمالي')}</span><span>${totalKnown ? price(order.total) : (subtotalOnly ? price(order.subtotal) : 'عند التأكيد')}</span></div>`,
    (totalKnown || subtotalOnly ? '' : '<div class="muted small">التوصيل بيتحسب مع المحل — الإجمالي النهائي هيوصلك مع الطلب.</div>'),
    '</div>',
    '<div class="row" style="margin-top:16px">',
    `<a class="btn btn-primary btn-block" href="order.html?id=${order.id}" data-nav data-page="order">تفاصيل الطلب</a>`,
    '<a class="btn btn-block" href="orders.html" data-nav data-page="orders">طلباتي</a>',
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
  boot(doc, storage, 'confirmation');
  const skeleton = doc.querySelector('#confirmation-skeleton');
  const box = doc.querySelector('#confirmation');
  showSkeleton(doc, skeleton, { cards: 1, lines: 1 });
  box.hidden = true;
  await load();
  hideSkeleton(skeleton);
  box.hidden = false;
  const order = renderConfirmation({ document: doc, storage, search: env.search });
  return order ? order.id : null;
}

if (typeof window !== 'undefined' && window.document && !globalThis.__APP_TEST__) init();

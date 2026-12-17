import { findOrder, loadCustomerOrder, readSession, readSessionToken, signOut, updateOrder, writeSessionToken } from '../store.js';
import { deliverOrderRequest } from '../data/users-api.js';
import { boot, emptyState, escapeHtml, icon, loadDelay, price, showSkeleton, hideSkeleton, qtyLabel } from '../ui.js';
import { findItem } from '../data/catalog.js';
import { prepareData } from '../data/live.js';
import { PAYMENT_LABELS } from './checkout.js';

import { ORDER_STEPS, orderStatus } from '../data/order-status.js';

// لينك واتساب للمندوب: 01xxxxxxxxx يتحول لصيغة دولية من غير أي نص جاهز.
// الوحدة من الطلب نفسه، ولو مش متخزنة (طلبات قديمة) بنجيبها من الكتالوج بنفس الكود.
function unitOf(item) {
  const stored = item && item.unit ? String(item.unit) : '';
  if (stored) return stored;
  const fromCatalog = findItem(item && item.id);
  return fromCatalog && fromCatalog.unit ? String(fromCatalog.unit) : '';
}

export function whatsappHref(phone) {
  const digits = String(phone || '').replace(/[^0-9]/g, '');
  if (!digits) return '';
  const international = digits.startsWith('0') ? `20${digits.slice(1)}` : digits;
  return `https://wa.me/${international}`;
}

export function readId(search) {
  return new URLSearchParams(search || '').get('id');
}

// حالة الدفع من الخدمة (unpaid/pending/paid) بالعربي في الواجهة.
export function paymentStatusLabel(status, method) {
  const key = String(status || '').trim().toLowerCase();
  if (key === 'paid') return 'مدفوع';
  if (key === 'pending') return 'بانتظار التأكيد';
  if (key === 'unpaid') return 'غير مدفوع';
  return String(method || 'cod') === 'cod' ? 'غير مدفوع' : 'بانتظار التأكيد';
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
    ...order.items.map((item) => `<div class="line"><span>${escapeHtml(item.name)} × ${escapeHtml(qtyLabel(item.qty, unitOf(item)))}</span><span>${Number(item.price) > 0 ? price(item.price * item.qty) : 'عند الطلب'}</span></div>`),
    `<div class="line"><span>التوصيل</span><span>${order.deliveryKnown === false || !(Number(order.delivery) > 0) ? 'بيتحدد عند التأكيد' : price(order.delivery)}</span></div>`,
    `<div class="total"><span>الإجمالي</span><span>${order.total === null || order.total === undefined || order.priceOnConfirm ? 'عند التأكيد' : price(order.total)}</span></div>`,
    '</div>',
    '<div class="summary" style="margin-top:14px">',
    `<div class="line"><span>الاسم</span><span>${escapeHtml(order.address.name)}</span></div>`,
    `<div class="line"><span>الهاتف</span><span>${escapeHtml(order.address.phone)}</span></div>`,
    `<div class="line"><span>العنوان</span><span>${escapeHtml(order.address.address)}</span></div>`,
    `<div class="line"><span>طريقة الدفع</span><span>${escapeHtml(PAYMENT_LABELS[order.payment] || order.payment || '—')}</span></div>`,
    `<div class="line"><span>رقم العملية</span><span>${escapeHtml(order.paymentRef || '—')}</span></div>`,
    `<div class="line"><span>حالة الدفع</span><span>${escapeHtml(paymentStatusLabel(order.paymentStatus, order.payment))}</span></div>`,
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
    // زرار «تم التسليم»: بيتفتح بس لما المالك يحوّل الطلب «في الطريق».
    status.key === 'cancelled' ? '' : (() => {
      const done = status.key === 'delivered';
      // «في الطريق» مفتاحها out في خطوات التتبع (وبتقبل delivering من الشيت).
      const open = status.key === 'out';
      return [
        '<div class="summary" id="order-deliver-block" style="margin-top:14px">',
        `<button class="btn btn-primary btn-block${open || done ? '' : ' is-locked'}" type="button" id="order-deliver"`,
        ` data-order-id="${escapeHtml(order.id)}"${open ? '' : ' aria-disabled="true" disabled'}>${done ? 'تم التسليم ✓' : 'تم التسليم'}</button>`,
        `<div class="muted small" id="order-deliver-note" style="margin-top:8px">${done
          ? 'سجلت إن الطلب وصل. شكرًا لك.'
          : (open ? 'دوس لما طلبك يوصلك.' : 'هيتفتح لما المحل يحوّل الطلب «في الطريق».')}</div>`,
        '</div>',
      ].join('');
    })(),
    '<div class="row" style="margin-top:18px">',
    '<a class="btn btn-block" href="orders.html" data-nav data-page="orders">كل الطلبات</a>',
    '<a class="btn btn-ghost btn-block" href="index.html" data-nav data-page="home">الرئيسية</a>',
    '</div>',
  ].join('');
  return order;
}

// ضغط «تم التسليم»: بنسجّلها في الخدمة الأول، وبعد ما تتأكد بنقول للعميل.
export async function confirmDelivered(env = {}) {
  const doc = env.document ?? globalThis.document;
  const storage = env.storage ?? globalThis.localStorage;
  const button = doc.querySelector('#order-deliver');
  const note = doc.querySelector('#order-deliver-note');
  if (!button || button.dataset.busy === '1') return { ok: false };
  if (button.getAttribute('aria-disabled') === 'true') return { ok: false, locked: true };
  const id = button.dataset.orderId || '';
  const token = readSessionToken(storage);
  const say = (text) => { if (note) note.textContent = text; };
  if (!token) { say('لازم تسجّل الدخول الأول.'); return { ok: false, auth: true }; }
  button.dataset.busy = '1';
  button.classList.add('is-locked');
  say('بنسجل التسليم…');
  let result = null;
  try {
    const request = env.deliverRequest || deliverOrderRequest;
    result = await request({ token, id }, { fetchImpl: env.fetchImpl });
  } catch (error) {
    result = { ok: false, code: 'network' };
  }
  delete button.dataset.busy;
  if (result && result.ok) {
    try { updateOrder(storage, id, { status: 'delivered' }); } catch (error) { /* التحديث المحلي اختياري */ }
    button.textContent = 'تم التسليم ✓';
    button.classList.add('is-locked');
    button.setAttribute('aria-disabled', 'true');
    button.disabled = true;
    say('سجلت إن الطلب وصل. شكرًا لك.');
    const pill = doc.querySelector('#order .pill');
    if (pill) { pill.className = 'pill ok'; pill.textContent = 'تم التسليم'; }
    // خط الزمن لازم يمشي مع الحالة المسجلة: كل الخطوات «تم» مش «في الانتظار».
    const steps = doc.querySelectorAll('.timeline .step');
    steps.forEach((step) => {
      step.classList.remove('now');
      step.classList.add('done');
      const note = step.querySelector('.muted.small');
      if (note) note.textContent = 'تم';
    });
    return { ok: true, status: 'delivered' };
  }
  if (result && result.code === 'not_on_the_way') {
    say('الطلب لسه ما خرجش للتوصيل. استنى لما المحل يحوّله «في الطريق».');
    return { ok: false, code: 'not_on_the_way' };
  }
  if (result && result.sessionExpired) { say('انتهت جلستك. سجّل الدخول تاني.'); return { ok: false, auth: true }; }
  say('مش قادرين نسجل التسليم دلوقتي — جرّب تاني.');
  button.classList.remove('is-locked');
  return { ok: false, code: (result && result.code) || 'failed' };
}

export async function init(env = {}) {
  const doc = env.document ?? globalThis.document;
  const storage = env.storage ?? globalThis.localStorage;
  const load = env.load ?? loadDelay;
  // الهيكل بيظهر قبل أي تحميل، ويفضل ظاهر لحد ما الطلب نفسه يرسم:
  // قبل كده كان بيتشال قبل ما نسأل الخدمة، فالصفحة كانت تبقى فاضية ٤-٥ ثواني.
  const skeleton = doc.querySelector('#order-skeleton');
  showSkeleton(doc, skeleton, { cards: 1, lines: 2 });
  boot(doc, storage, 'order');
  const id = env.search !== undefined ? readId(env.search) : readId(globalThis.location ? globalThis.location.search : '');
  // الكتالوج والطلب بيتحمّلوا مع بعض بدل ما نستنى واحد ورا التاني.
  const orderRequest = env.loadOrder
    ? env.loadOrder(id)
    : (env.token !== undefined ? Promise.resolve(null) : loadCustomerOrder(storage, id, { fetchImpl: env.fetchImpl }));
  const [, remote] = await Promise.all([prepareData(env).catch(() => {}), orderRequest]);
  await load();
  hideSkeleton(skeleton);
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
  if (order) {
    const button = doc.querySelector('#order-deliver');
    if (button && typeof button.addEventListener === 'function') {
      button.addEventListener('click', () => { confirmDelivered({ document: doc, storage, fetchImpl: env.fetchImpl, deliverRequest: env.deliverRequest }); });
    }
  }
  return order ? order.id : null;
}

if (typeof window !== 'undefined' && window.document && !globalThis.__APP_TEST__
  && window.document.body && window.document.body.dataset.page === 'order') init();

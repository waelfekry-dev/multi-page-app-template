import { loadCustomerOrders, readOrders, readSession, signOut, writeSessionToken } from '../store.js';
import { boot, emptyState, escapeHtml, icon, loadDelay, price, showSkeleton, hideSkeleton, itemsCountLabel } from '../ui.js';
import { applySheetData, liveSettings, prepareData } from '../data/live.js';
import { readStale, writeStale } from '../data/stale.js';
import { currentAccount } from '../data/account-scope.js';
import { renderOutboxList } from './outbox-view.js';

import { orderStatus } from '../data/order-status.js';


// الفلاتر: جديد = لسه ما اتأكدش، شغال = مؤكد/تجهيز/جاهز/في الطريق،
// تم التسليم = delivered، والكل = كل حاجة بما فيها الملغي.
const state = { filter: 'all' };

export function matchesFilter(order, wanted) {
  const key = orderStatus(order && order.status).key;
  if (wanted === 'new') return key === 'new';
  if (wanted === 'delivered') return key === 'delivered';
  if (wanted === 'active') return key !== 'delivered' && key !== 'cancelled';
  return true;
}

export function filterOf(value) {
  const raw = String(value || '').toLowerCase();
  return ['all', 'new', 'active', 'delivered'].includes(raw) ? raw : 'all';
}

// الكود اللي العميل بيشوفه: ROS#0001 لو الخدمة رجّعته، وإلا الكود القديم.
function orderCode(order) {
  return String((order && (order.code || order.id)) || '');
}

export function renderOrders(env = {}) {
  const doc = env.document ?? globalThis.document;
  const storage = env.storage ?? globalThis.localStorage;
  const list = doc.querySelector('#orders-list');
  const empty = doc.querySelector('#orders-empty');
  const gate = doc.querySelector('#login-required');
  const session = readSession(storage);
  const outbox = doc.querySelector('#outbox-list');
  if (outbox) renderOutboxList(doc, storage, outbox, env);

  if (!session) {
    if (gate) gate.hidden = false;
    if (list) list.hidden = true;
    if (empty) empty.hidden = true;
    return { session: null, orders: 0 };
  }
  if (gate) gate.hidden = true;

  // فشل الاتصال بالسيرفر مش معناه «مفيش طلبات»: بنقولها صريحة مع زرار محاولة تاني.
  if (env.failed) {
    if (list) list.hidden = true;
    if (empty) {
      empty.hidden = false;
      empty.innerHTML = '';
      empty.appendChild(emptyState(doc, {
        ico: 'alert',
        title: 'تعذر تحميل طلباتك',
        text: 'مش عارفين نجيب طلباتك من الخادم دلوقتي. جرّب تاني بعد لحظة.',
        actionLabel: 'حاول تاني',
        actionHref: 'orders.html',
        actionPage: 'orders',
      }));
    }
    return { session: session.phone, orders: 0, failed: true };
  }
  const all = Array.isArray(env.orders) ? env.orders : readOrders(storage);
  // فلتر الطلبات: الكل / جديد / شغال / تم التسليم. الافتراضي «الكل» عشان الطلب
  // المسلَّم يبقى ظاهر ومش بيختفي (كان بيختفي خالص من القايمة).
  const filters = doc.querySelector('#orders-filters');
  const wanted = String((env.filter || state.filter || 'all')).toLowerCase();
  state.filter = wanted;
  if (filters) {
    filters.hidden = false;
    Array.from(filters.querySelectorAll('[data-filter]')).forEach((chip) => {
      const on = String(chip.dataset.filter) === wanted;
      chip.classList.toggle('is-active', on);
      chip.setAttribute('aria-selected', on ? 'true' : 'false');
    });
  }
  const orders = all.filter((order) => matchesFilter(order, wanted));
  const deliveredOnly = all.length > 0 && all.every((order) => orderStatus(order && order.status).key === 'delivered');
  list.innerHTML = '';
  list.hidden = false;
  if (orders.length === 0) {
    if (empty) empty.hidden = false;
    empty.innerHTML = '';
    empty.appendChild(emptyState(doc, {
      ico: 'box',
      title: deliveredOnly ? 'مفيش طلبات شغالة' : 'لا توجد طلبات بعد',
      text: deliveredOnly ? 'الطلبات اللي اتسلمت اتشالت من هنا.' : 'أول طلب هيظهر هنا.',
      actionLabel: 'تصفح العناصر',
      actionHref: 'items.html',
      actionPage: 'items',
    }));
    return { session: session.phone, orders: 0 };
  }
  if (empty) empty.hidden = true;

  orders.forEach((order) => {
    const status = orderStatus(order.status);
    const row = doc.createElement('a');
    row.className = 'list-row';
    row.href = `order.html?id=${order.id}`;
    row.dataset.nav = '';
    row.dataset.page = 'order';
    row.dataset.orderId = order.id;
    row.innerHTML = [
      `<span class="cat-ico">${icon('box')}</span>`,
      `<span class="grow"><span class="title">${escapeHtml(orderCode(order))}</span><span class="muted small" style="display:block">${itemsCountLabel(order.items.length)} · ${order.total === null || order.total === undefined || order.priceOnConfirm ? 'السعر عند التأكيد' : price(order.total)}</span></span>`,
      `<span class="pill ${status.cls}">${status.listLabel || status.label}</span>`,
    ].join('');
    list.appendChild(row);
  });
  return { session: session.phone, orders: orders.length };
}

function wireFilters(doc, storage, env) {
  const filters = doc.querySelector('#orders-filters');
  if (!filters) return;
  filters.addEventListener('click', (event) => {
    const chip = event.target && event.target.closest ? event.target.closest('[data-filter]') : null;
    if (!chip) return;
    state.filter = filterOf(chip.dataset.filter);
    renderOrders({ ...env, document: doc, storage, filter: state.filter });
  });
}

export async function init(env = {}) {
  const doc = env.document ?? globalThis.document;
  const storage = env.storage ?? globalThis.localStorage;
  const load = env.load ?? loadDelay;
  await prepareData(env);
  boot(doc, storage, 'orders');
  wireFilters(doc, storage, env);
  const skeleton = doc.querySelector('#orders-skeleton');
  // آخر نسخة محفوظة من طلبات الحساب بتترسم فورًا، والتحديث بييجي في الخلفية.
  const account = currentAccount(storage);
  const cached = readStale('orders', account, storage);
  if (Array.isArray(cached)) {
    hideSkeleton(skeleton);
    renderOrders({ document: doc, storage, orders: cached });
  } else {
    showSkeleton(doc, skeleton, { cards: 1, lines: 2 });
  }
  await load();
  const online = await loadCustomerOrders(storage, { fetchImpl: env.fetchImpl });
  hideSkeleton(skeleton);
  if (online.ok) writeStale('orders', account, storage, online.orders || []);
  // الجلسة انتهت على السيرفر: بنمسح الجلسة المحلية القديمة وبنسيب بوابة الدخول تتكلم،
  // بدل ما نقول للعميل «لا توجد طلبات» وهو فاكر نفسه مسجل.
  if (online.sessionExpired) {
    signOut(storage);
    writeSessionToken(storage, '');
    return renderOrders({ document: doc, storage });
  }
  if (online.ok && online.driverPhone) applySheetData({ settings: { ...liveSettings(), driver_phone: online.driverPhone } });
  const local = readOrders(storage);
  // لو الخدمة فشلت ومعندناش نسخة محلية نعرضها، بنقول للعميل إن فيه مشكلة بدل «لا توجد طلبات».
  // «offline» معناها مفيش جلسة على الخدمة (حساب محلي)، مش عطل: بنعرض اللي على الجهاز.
  const failed = !online.ok && !online.offline && local.length === 0;
  return renderOrders({ document: doc, storage, orders: online.ok ? online.orders : undefined, failed });
}

if (typeof window !== 'undefined' && window.document && !globalThis.__APP_TEST__) init();

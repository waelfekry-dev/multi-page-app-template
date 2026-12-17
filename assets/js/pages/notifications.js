import { NOTIFICATIONS } from '../data/notifications.js';
import { loadCustomerNotifications, markNotificationsRead, readReadNotifications } from '../store.js';
import { boot, emptyState, escapeHtml, icon, loadDelay, renderBadges, showSkeleton, hideSkeleton, toast } from '../ui.js';
import { prepareData } from '../data/live.js';
import { readStale, writeStale } from '../data/stale.js';
import { currentAccount } from '../data/account-scope.js';
import { whatsappHref } from './order.js';

export function renderNotifications(env = {}) {
  const source = Array.isArray(env.notifications) ? env.notifications : NOTIFICATIONS;
  const doc = env.document ?? globalThis.document;
  const storage = env.storage ?? globalThis.localStorage;
  const read = new Set(readReadNotifications(storage));
  const list = doc.querySelector('#notif-list');
  const empty = doc.querySelector('#notif-empty');
  list.innerHTML = '';
  doc.__notifications = source;
  renderBadges(doc, storage);

  if (source.length === 0) {
    list.hidden = true;
    empty.hidden = false;
    empty.innerHTML = '';
    empty.appendChild(emptyState(doc, { ico: 'bell', title: 'لا إشعارات', text: 'ستظهر التنبيهات هنا.' }));
    return 0;
  }
  list.hidden = false;
  empty.hidden = true;
  source.forEach((item) => {
    const row = doc.createElement('div');
    row.className = 'list-row';
    row.dataset.notifId = item.id;
    if (!read.has(item.id)) row.classList.add('unread');
    const courierPhone = String(item.courierPhone || item.driverPhone || '').replace(/[^0-9+]/g, '');
    const courierName = String(item.courierName || '');
    const courierRoute = String(item.courierRoute || '');
    // كل قيمة جاية من السيرفر/الشيت بتتهرّب قبل ما تدخل الصفحة (اسم المندوب وخط السير كمان).
    row.innerHTML = [
      `<span class="cat-ico">${icon(item.type === 'order' ? 'truck' : item.type === 'offer' ? 'heart' : 'info')}</span>`,
      `<span class="grow"><span class="title">${escapeHtml(item.title || '')}</span><span class="muted small" style="display:block">${escapeHtml(item.text || '')}</span>`,
      courierPhone ? `<span class="notif-courier"><span class="muted small" style="display:block">${courierName ? `المندوب: ${escapeHtml(courierName)} — ` : ''}${courierRoute ? `خط السير: ${escapeHtml(courierRoute)} — ` : ''}<span dir="ltr">${escapeHtml(courierPhone)}</span></span><span class="row"><a class="btn btn-sm btn-primary" href="tel:${escapeHtml(courierPhone)}">اتصال</a><a class="btn btn-sm btn-ghost" href="${escapeHtml(whatsappHref(courierPhone))}" rel="noopener">واتساب</a></span></span>` : '',
      '</span>',
      `<span class="muted small">${escapeHtml(item.time || '')}</span>`,
    ].join('');
    list.appendChild(row);
  });
  return source.length;
}

export function markAllRead(env = {}) {
  const doc = env.document ?? globalThis.document;
  const storage = env.storage ?? globalThis.localStorage;
  // اللي على الشاشة فعلاً: إشعارات السيرفر لو موجودة، وإلا الثابتة.
  const source = Array.isArray(doc.__notifications) && doc.__notifications.length ? doc.__notifications : NOTIFICATIONS;
  markNotificationsRead(storage, source.map((item) => item.id));
  toast(doc, 'تم تعليم الكل كمقروء');
  return renderNotifications({ document: doc, storage });
}

export async function init(env = {}) {
  const doc = env.document ?? globalThis.document;
  const storage = env.storage ?? globalThis.localStorage;
  const load = env.load ?? loadDelay;
  doc.__notifications = NOTIFICATIONS;
  await prepareData(env);
  boot(doc, storage, 'notifications');
  const skeleton = doc.querySelector('#notif-skeleton');
  // آخر نسخة محفوظة بتترسم فورًا، والخدمة بتحدّثها بعد كده في الخلفية.
  const account = currentAccount(storage);
  const cached = readStale('notifications', account, storage);
  if (Array.isArray(cached) && cached.length) {
    hideSkeleton(skeleton);
    doc.__notifications = cached;
    renderNotifications({ document: doc, storage, notifications: cached });
  } else {
    showSkeleton(doc, skeleton, { cards: 1, lines: 2 });
  }
  await load();
  const online = await loadCustomerNotifications(storage, { fetchImpl: env.fetchImpl });
  hideSkeleton(skeleton);
  if (online.ok) writeStale('notifications', account, storage, online.notifications || []);
  const state = { document: doc, storage, notifications: online.ok ? online.notifications : undefined };
  // «تعليم الكل كمقروء» بيشتغل على إشعارات السيرفر نفسها مش على القائمة التجريبية.
  doc.__notifications = Array.isArray(state.notifications) && state.notifications.length ? state.notifications : NOTIFICATIONS;
  // لو الخدمة فشلت ومعندناش أي إشعار محلي نعرضه، بنقول «تعذر تحميل الإشعارات» بدل «مفيش إشعارات».
  const localList = readReadNotifications(storage);
  const localCount = Array.isArray(localList) ? localList.length : 0;
  if (!online.ok && !online.offline && localCount === 0 && NOTIFICATIONS.length === 0) {
    const empty = doc.querySelector('#notif-empty');
    const list = doc.querySelector('#notif-list');
    if (list) list.hidden = true;
    if (empty) {
      empty.hidden = false;
      empty.innerHTML = '';
      empty.appendChild(emptyState(doc, {
        ico: 'alert',
        title: 'تعذر تحميل الإشعارات',
        text: 'مش عارفين نجيب إشعاراتك من الخادم دلوقتي. جرّب تاني بعد لحظة.',
        actionLabel: 'حاول تاني',
        actionHref: 'notifications.html',
        actionPage: 'notifications',
      }));
      return { ok: false };
    }
  }
  renderNotifications(state);
  doc.addEventListener('click', (event) => {
    if (event.target.closest('[data-action="markAllRead"]')) markAllRead({ document: doc, storage });
  });
  return renderNotifications(state);
}

if (typeof window !== 'undefined' && window.document && !globalThis.__APP_TEST__) init();

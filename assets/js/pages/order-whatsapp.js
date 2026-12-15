// صفحة «الطلب عبر واتساب»: بتعرض رسالة الطلب جاهزة وبتفتح واتساب المحل بيها.
import { readSession, readDelivery } from '../store.js';
import { boot, emptyState, escapeHtml, loadDelay, showSkeleton, hideSkeleton, renderBadges } from '../ui.js';
import { prepareData } from '../data/live.js';
import { cartLines } from './cart.js';
import { whatsappOrderMessage, whatsappOrderUrl } from './pay-shared.js';
import { readChosenPayment } from './checkout.js';

export function renderOrderWhatsapp(env = {}) {
  const doc = env.document ?? globalThis.document;
  const storage = env.storage ?? globalThis.localStorage;
  const wrap = doc.querySelector('#ow-wrap');
  const gate = doc.querySelector('#ow-gate');
  const body = doc.querySelector('#ow-body');
  const session = readSession(storage);
  const lines = cartLines(storage);

  if (!session || !lines.length) {
    if (body) body.hidden = true;
    if (gate) {
      gate.hidden = false;
      gate.innerHTML = '';
      gate.appendChild(emptyState(doc, session
        ? {
          ico: 'cart',
          title: 'السلة فاضية',
          text: 'أضف عناصر من القائمة الأول.',
          actionLabel: 'تصفح العناصر',
          actionHref: 'items.html',
          actionPage: 'items',
        }
        : {
          ico: 'user',
          title: 'برجاء تسجيل الدخول لإتمام عملية التوصيل',
          text: 'لازم حساب عشان نعرف نوصل الطلب لمين.',
          actionLabel: 'تسجيل الدخول',
          actionHref: 'login.html?next=order-whatsapp.html',
          actionPage: 'login',
        }));
    }
    if (wrap) wrap.hidden = false;
    return { ok: false, reason: session ? 'empty' : 'auth' };
  }

  const delivery = readDelivery(storage);
  const complete = Boolean(delivery.name && delivery.phone && delivery.city && delivery.address);
  if (gate) {
    gate.hidden = complete;
    gate.innerHTML = complete ? '' : '<div class="strong">كمّل عنوانك الأول</div><p class="muted small" style="margin:6px 0 10px">الرسالة لازم يبقى فيها اسمك وعنوانك.</p><a class="btn btn-primary btn-block" href="edit-profile.html" data-nav data-page="edit-profile">تعديل البيانات الشخصية</a>';
  }
  if (body) body.hidden = !complete;
  if (wrap) wrap.hidden = false;

  const method = readChosenPayment(storage);
  const message = whatsappOrderMessage(storage, method);
  const box = doc.querySelector('#ow-message');
  if (box) box.textContent = message;
  const link = doc.querySelector('#ow-send');
  if (link) link.setAttribute('href', whatsappOrderUrl(storage, method));
  renderBadges(doc, storage);
  return { ok: true, lines: lines.length, method, complete, message };
}

export async function init(env = {}) {
  const doc = env.document ?? globalThis.document;
  const storage = env.storage ?? globalThis.localStorage;
  const load = env.load ?? loadDelay;
  await prepareData(env);
  boot(doc, storage, 'order-whatsapp');
  const skeleton = doc.querySelector('#ow-skeleton');
  showSkeleton(doc, skeleton, { cards: 1, lines: 2 });
  await load();
  hideSkeleton(skeleton);
  return renderOrderWhatsapp({ document: doc, storage });
}

if (typeof window !== 'undefined' && window.document && !globalThis.__APP_TEST__ && window.document.body?.dataset?.page === 'order-whatsapp') init();

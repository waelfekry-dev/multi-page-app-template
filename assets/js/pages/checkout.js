import { readSession, readDelivery, writeDelivery } from '../store.js';
import { boot, emptyState, escapeHtml, loadDelay, price, qtyLabel, renderBadges, showSkeleton, hideSkeleton, toast } from '../ui.js';
import { prepareData } from '../data/live.js';
import { cartLines, totals, deliveryFee } from './cart.js';
import { PAY_METHODS, payMethodFrom, whatsappOrderUrl } from './pay-shared.js';

export const PAYMENT_LABELS = { cod: 'الدفع عند الاستلام', vodafone: 'فودافون كاش', instapay: 'انستا باي', card: 'بطاقة', wallet: 'محفظة إلكترونية' };
const PAYMENT_KEY = 'demo-app:payment';
const ADDRESS_OK_KEY = 'demo-app:address-confirmed';

export function readChosenPayment(storage) {
  try {
    const value = String(storage.getItem(PAYMENT_KEY) || '');
    return PAY_METHODS[value] ? value : '';
  } catch { return ''; }
}

export function choosePayment(storage, method) {
  if (!PAY_METHODS[method]) return false;
  storage.setItem(PAYMENT_KEY, method);
  return true;
}

export function isAddressConfirmed(storage) {
  try { return storage.getItem(ADDRESS_OK_KEY) === '1'; } catch { return false; }
}

export function confirmAddress(storage) {
  const delivery = readDelivery(storage);
  if (!delivery.name || !delivery.phone || !delivery.city || !delivery.address) {
    return { ok: false, error: 'كمّل عنوانك الأول من «تعديل البيانات».' };
  }
  storage.setItem(ADDRESS_OK_KEY, '1');
  return { ok: true, delivery };
}

export function renderCheckout(env = {}) {
  const doc = env.document ?? globalThis.document;
  const storage = env.storage ?? globalThis.localStorage;
  const wrap = doc.querySelector('#checkout-wrap');
  const empty = doc.querySelector('#checkout-empty');
  const session = readSession(storage);

  if (!session) {
    if (wrap) wrap.hidden = true;
    if (empty) {
      empty.hidden = false;
      empty.innerHTML = '';
      empty.appendChild(emptyState(doc, {
        ico: 'user',
        title: 'برجاء تسجيل الدخول لإتمام عملية التوصيل',
        text: 'لازم حساب عشان نعرف نوصل الطلب لمين.',
        actionLabel: 'تسجيل الدخول',
        actionHref: 'login.html?next=checkout.html',
        actionPage: 'login',
      }));
    }
    return { lines: 0, session: null };
  }
  const lines = cartLines(storage);
  if (!lines.length) {
    if (wrap) wrap.hidden = true;
    if (empty) {
      empty.hidden = false;
      empty.innerHTML = '';
      empty.appendChild(emptyState(doc, {
        ico: 'cart',
        title: 'السلة فاضية',
        text: 'أضف عناصر من القائمة الأول.',
        actionLabel: 'تصفح العناصر',
        actionHref: 'items.html',
        actionPage: 'items',
      }));
    }
    return { lines: 0, session: session.phone };
  }
  if (empty) empty.hidden = true;
  if (wrap) wrap.hidden = false;

  const itemsBox = doc.querySelector('#checkout-items');
  if (itemsBox) {
    itemsBox.innerHTML = lines.map((line) => `<div class="row-between"><span>${escapeHtml(line.item.name)} × ${line.item.unit === 'كيلو' ? qtyLabel(line.qty, 'كيلو') : line.qty}</span><span>${line.priced ? price(line.total) : 'السعر عند الطلب'}</span></div>`).join('');
  }
  const money = totals(storage);
  const set = (id, value) => { const el = doc.querySelector(id); if (el) el.textContent = value; };
  set('#sum-subtotal', price(money.subtotal));
  set('#sum-delivery', money.deliveryKnown ? price(money.delivery) : 'بيتحدد عند التأكيد');
  set('#sum-total', money.known ? price(money.subtotal + money.delivery) : 'عند التأكيد');

  // العنوان المحفوظ في الحساب بيظهر هنا للتأكيد قبل الطلب.
  const address = readDelivery(storage);
  const addressBox = doc.querySelector('#checkout-address-body');
  if (addressBox) {
    const complete = Boolean(address.name && address.phone && address.city && address.address);
    addressBox.innerHTML = complete
      ? [`<div class="line"><span>الاسم</span><span>${escapeHtml(address.name)}</span></div>`,
        `<div class="line"><span>الهاتف</span><span dir="ltr">${escapeHtml(address.phone)}</span></div>`,
        `<div class="line"><span>العنوان</span><span>${escapeHtml(`${address.city} — ${address.address}`)}</span></div>`,
        isAddressConfirmed(storage) ? '<div class="pill ok" id="address-ok">العنوان مؤكد</div>' : '<div class="pill" id="address-ok">محتاج تأكيد</div>'].join('')
      : '<div class="muted small">مفيش عنوان محفوظ. اضغط «تعديل» واكتب عنوانك.</div>';
  }

  const method = readChosenPayment(storage);
  const label = doc.querySelector('#checkout-payment-label');
  if (label) label.textContent = method ? PAYMENT_LABELS[method] : 'لسه ماختارتش طريقة دفع.';
  const wa = doc.querySelector('#order-whatsapp');
  if (wa) wa.dataset.url = whatsappOrderUrl(storage, method);
  return { lines: lines.length, session: session.phone, method, addressConfirmed: isAddressConfirmed(storage) };
}

// تأكيد العنوان خطوة قبل الطلب.
export function confirmAddressStep(env = {}) {
  const doc = env.document ?? globalThis.document;
  const storage = env.storage ?? globalThis.localStorage;
  const result = confirmAddress(storage);
  toast(doc, result.ok ? 'تم تأكيد العنوان' : result.error);
  renderCheckout({ document: doc, storage });
  return result;
}

// «الطلب على متجر المحل»: لازم عنوان مؤكد وطريقة دفع، وبعدها صفحة الطريقة هي اللي بتتمم الطلب.
export function placeOrder(env = {}) {
  const doc = env.document ?? globalThis.document;
  const storage = env.storage ?? globalThis.localStorage;
  const navigate = env.navigate ?? ((url) => { globalThis.location.assign(url); });
  const method = readChosenPayment(storage);
  if (!method) { toast(doc, 'اختار طريقة الدفع الأول'); navigate('payment-method.html'); return { ok: false, reason: 'payment' }; }
  if (!isAddressConfirmed(storage)) { toast(doc, 'أكد عنوان التوصيل الأول'); return { ok: false, reason: 'address' }; }
  navigate(PAY_METHODS[method].page);
  return { ok: true, method, url: PAY_METHODS[method].page };
}

// «الطلب عبر واتساب»: نفس الشروط، وبيفتح واتساب برسالة الطلب جاهزة.
export function orderWhatsapp(env = {}, button = null) {
  const doc = env.document ?? globalThis.document;
  const storage = env.storage ?? globalThis.localStorage;
  if (!isAddressConfirmed(storage)) { toast(doc, 'أكد عنوان التوصيل الأول'); return { ok: false, reason: 'address' }; }
  const url = (button && button.dataset.url) || whatsappOrderUrl(storage, readChosenPayment(storage));
  const view = doc.defaultView || globalThis;
  if (env.openWindow) env.openWindow(url);
  else if (view.open) view.open(url, '_blank', 'noopener');
  return { ok: true, url };
}

export async function init(env = {}) {
  const doc = env.document ?? globalThis.document;
  const storage = env.storage ?? globalThis.localStorage;
  const load = env.load ?? loadDelay;
  const navigate = env.navigate ?? ((url) => { globalThis.location.assign(url); });
  await prepareData(env);
  boot(doc, storage, 'checkout');
  const skeleton = doc.querySelector('#checkout-skeleton');
  showSkeleton(doc, skeleton, { cards: 1, lines: 2 });
  await load();
  hideSkeleton(skeleton);

  const chosen = payMethodFrom(env.search ?? (globalThis.location ? globalThis.location.search : ''));
  if (chosen) choosePayment(storage, chosen);
  renderBadges(doc, storage);
  const state = renderCheckout({ document: doc, storage });

  doc.addEventListener('click', (event) => {
    const button = event.target.closest('[data-action]');
    if (!button) return;
    const pageEnv = { document: doc, storage, navigate, openWindow: env.openWindow };
    if (button.dataset.action === 'confirmAddress') confirmAddressStep(pageEnv);
    else if (button.dataset.action === 'orderWhatsapp') orderWhatsapp(pageEnv, button);
    else if (button.dataset.action === 'placeOrder') placeOrder(pageEnv);
  });
  return state;
}

if (typeof window !== 'undefined' && window.document && !globalThis.__APP_TEST__ && window.document.body?.dataset?.page === 'checkout') init();

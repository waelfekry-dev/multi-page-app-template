import { EGYPT_PHONE, readSession, readDelivery, writeDelivery } from '../store.js';
import { boot, emptyState, escapeHtml, loadDelay, price, qtyLabel, renderBadges, showSkeleton, hideSkeleton, toast } from '../ui.js';
import { prepareData } from '../data/live.js';
import { cartLines, totals, deliveryFee, summaryText, renderAreaPicker } from './cart.js';
import { PAY_METHODS, PAYMENT_STORAGE_KEY, payMethodFrom, rememberPayment } from './pay-shared.js';

export const PAYMENT_LABELS = { cod: 'الدفع عند الاستلام', vodafone: 'فودافون كاش', instapay: 'انستا باي', card: 'بطاقة', wallet: 'محفظة إلكترونية' };
const PAYMENT_KEY = PAYMENT_STORAGE_KEY;
const ADDRESS_OK_KEY = 'demo-app:address-confirmed';

export function readChosenPayment(storage) {
  try {
    const value = String(storage.getItem(PAYMENT_KEY) || '');
    return PAY_METHODS[value] ? value : '';
  } catch { return ''; }
}

export function choosePayment(storage, method) {
  return rememberPayment(storage, method);
}

// العنوان المكتوب بإيد العميل بيتطبق على طول: مفيش خطوة «تأكيد العنوان».
// الحالة بتبقى مؤكدة أول ما العنوان يبقى كامل (اسم + رقم + مدينة + تفاصيل).
export function isAddressConfirmed(storage) {
  try { if (storage.getItem(ADDRESS_OK_KEY) === '1') return true; } catch (error) { /* تجاهل */ }
  const delivery = readDelivery(storage);
  return Boolean(delivery.name && delivery.phone && delivery.city && delivery.address);
}

export function confirmAddress(storage) {
  const delivery = readDelivery(storage);
  if (!delivery.name || !delivery.phone || !delivery.city || !delivery.address) {
    return { ok: false, error: 'كمّل عنوانك الأول من «تعديل البيانات».' };
  }
  if (!EGYPT_PHONE.test(String(delivery.phone).replace(/[^0-9]/g, ''))) {
    return { ok: false, error: 'رقم التوصيل لازم 11 رقماً ويبدأ بـ 010 أو 011 أو 012 أو 015.' };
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
  renderAreaPicker(doc, storage, () => renderCheckout({ document: doc, storage }));
  const money = totals(storage);
  const texts = summaryText(money);
  const set = (id, value) => { const el = doc.querySelector(id); if (el) el.textContent = value; };
  const discountRow = doc.querySelector('#sum-discount');
  if (discountRow) {
    discountRow.hidden = !(money.discount > 0);
    const label = discountRow.querySelector('span:first-child');
    if (label) label.textContent = money.offerNames.length ? `الخصم (${money.offerNames.join('، ')})` : 'الخصم';
    const valueBox = discountRow.querySelector('span:last-child');
    if (valueBox) valueBox.textContent = texts.discount;
  }
  set('#sum-subtotal', texts.subtotal);
  const subtotalLabel = doc.querySelector('#sum-subtotal')?.parentElement?.querySelector('span:first-child');
  if (subtotalLabel) subtotalLabel.textContent = money.discount > 0 ? 'المجموع قبل الخصم' : 'المجموع';
  set('#sum-delivery', texts.delivery);
  set('#sum-total', texts.total);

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
  return { lines: lines.length, session: session.phone, method, addressConfirmed: isAddressConfirmed(storage) };
}

// تأكيد العنوان خطوة قبل الطلب.
export function confirmAddressStep(env = {}) {
  const doc = env.document ?? globalThis.document;
  const storage = env.storage ?? globalThis.localStorage;
  // مفيش تنقّل ومفيش رجوع للرئيسية: بنأكد على نفس الشاشة والعنوان بيفضل مكانه.
  const result = confirmAddress(storage);
  toast(doc, result.ok ? 'العنوان اتسجل' : result.error);
  renderCheckout({ document: doc, storage });
  return result;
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
  });
  return state;
}

if (typeof window !== 'undefined' && window.document && !globalThis.__APP_TEST__ && window.document.body?.dataset?.page === 'checkout') init();

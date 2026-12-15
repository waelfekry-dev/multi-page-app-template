// صفحة «تأكيد الطلب»: مراجعة الطلب وطريقة الدفع، وبعدها الطلب بيروح لصفحة طريقة الدفع.
import { readSession, readDelivery } from '../store.js';
import { boot, emptyState, escapeHtml, loadDelay, price, qtyLabel, renderBadges, showSkeleton, hideSkeleton, toast } from '../ui.js';
import { prepareData } from '../data/live.js';
import { cartLines, totals } from './cart.js';
import { PAY_METHODS, payMethodFrom } from './pay-shared.js';
import { PAYMENT_LABELS, choosePayment, isAddressConfirmed, readChosenPayment } from './checkout.js';

export function renderPlaceOrder(env = {}) {
  const doc = env.document ?? globalThis.document;
  const storage = env.storage ?? globalThis.localStorage;
  const wrap = doc.querySelector('#po-wrap');
  const gate = doc.querySelector('#po-gate');
  const body = doc.querySelector('#po-body');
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
          actionHref: 'login.html?next=place-order.html',
          actionPage: 'login',
        }));
    }
    if (wrap) wrap.hidden = false;
    return { ok: false, reason: session ? 'empty' : 'auth' };
  }
  if (gate) { gate.hidden = true; gate.innerHTML = ''; }
  if (body) body.hidden = false;
  if (wrap) wrap.hidden = false;

  const itemsBox = doc.querySelector('#po-items');
  if (itemsBox) {
    itemsBox.innerHTML = lines.map((line) => `<div class="line"><span>${escapeHtml(line.item.name)} × ${line.item.unit === 'كيلو' ? qtyLabel(line.qty, 'كيلو') : line.qty}</span><span>${line.priced ? price(line.total) : 'السعر عند الطلب'}</span></div>`).join('');
  }
  const money = totals(storage);
  const set = (id, value) => { const el = doc.querySelector(id); if (el) el.textContent = value; };
  set('#po-delivery', money.deliveryKnown ? price(money.delivery) : 'بيتحدد عند التأكيد');
  set('#po-total', money.known ? price(money.subtotal + money.delivery) : 'عند التأكيد');

  const method = readChosenPayment(storage);
  set('#po-method', method ? PAYMENT_LABELS[method] : 'لسه ماختارتش طريقة دفع');

  const address = readDelivery(storage);
  const addressBox = doc.querySelector('#po-address');
  if (addressBox) {
    const complete = Boolean(address.name && address.phone && address.city && address.address);
    addressBox.innerHTML = complete
      ? [`<div class="line"><span>الاسم</span><span>${escapeHtml(address.name)}</span></div>`,
        `<div class="line"><span>الهاتف</span><span dir="ltr">${escapeHtml(address.phone)}</span></div>`,
        `<div class="line"><span>العنوان</span><span>${escapeHtml(`${address.city} — ${address.address}`)}</span></div>`,
        isAddressConfirmed(storage) ? '<div class="pill ok">العنوان مؤكد</div>' : '<div class="pill">محتاج تأكيد من صفحة إتمام الطلب</div>'].join('')
      : '<div class="muted small">مفيش عنوان محفوظ. ارجع لصفحة إتمام الطلب واكتب عنوانك.</div>';
  }
  renderBadges(doc, storage);
  return { ok: true, lines: lines.length, method, addressConfirmed: isAddressConfirmed(storage) };
}

// تأكيد الطلب: لازم عنوان مؤكد وطريقة دفع، وبعدها صفحة طريقة الدفع هي اللي بتحفظ الطلب.
export function confirmOrder(env = {}) {
  const doc = env.document ?? globalThis.document;
  const storage = env.storage ?? globalThis.localStorage;
  const navigate = env.navigate ?? ((url) => { globalThis.location.assign(url); });
  const method = readChosenPayment(storage);
  if (!method) { toast(doc, 'اختار طريقة الدفع الأول'); navigate('payment-method.html'); return { ok: false, reason: 'payment' }; }
  if (!isAddressConfirmed(storage)) { toast(doc, 'أكد عنوان التوصيل الأول'); navigate('checkout.html'); return { ok: false, reason: 'address' }; }
  navigate(PAY_METHODS[method].page);
  return { ok: true, method, url: PAY_METHODS[method].page };
}

export async function init(env = {}) {
  const doc = env.document ?? globalThis.document;
  const storage = env.storage ?? globalThis.localStorage;
  const load = env.load ?? loadDelay;
  const navigate = env.navigate ?? ((url) => { globalThis.location.assign(url); });
  await prepareData(env);
  boot(doc, storage, 'place-order');
  const skeleton = doc.querySelector('#po-skeleton');
  showSkeleton(doc, skeleton, { cards: 1, lines: 2 });
  await load();
  hideSkeleton(skeleton);
  const chosen = payMethodFrom(env.search ?? (globalThis.location ? globalThis.location.search : ''));
  if (chosen) choosePayment(storage, chosen);
  const state = renderPlaceOrder({ document: doc, storage });
  doc.addEventListener('click', (event) => {
    const button = event.target.closest('[data-action]');
    if (!button) return;
    if (button.dataset.action === 'confirmOrder') confirmOrder({ document: doc, storage, navigate });
  });
  return state;
}

if (typeof window !== 'undefined' && window.document && !globalThis.__APP_TEST__ && window.document.body?.dataset?.page === 'place-order') init();

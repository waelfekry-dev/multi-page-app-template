// صفحة «تأكيد الطلب»: مراجعة الطلب وطريقة الدفع، وبعدها الطلب بيروح لصفحة طريقة الدفع.
import { readSession, readDelivery, readPriceAck, setPriceAck } from '../store.js';
import { boot, emptyState, escapeHtml, loadDelay, price, qtyLabel, renderBadges, showSkeleton, hideSkeleton, toast, toArabicDigits } from '../ui.js';
import { prepareData } from '../data/live.js';
import { cartLines, totals, summaryText } from './cart.js';
import { deliveryAreas } from '../data/live.js';
import { areaTextOk, readChosenArea } from '../data/areas.js';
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
    itemsBox.innerHTML = lines.map((line) => `<div class="line"><span>${escapeHtml(line.item.name)} × ${line.item.unit === 'كيلو' ? qtyLabel(line.qty, 'كيلو') : toArabicDigits(String(line.qty))}</span><span>${line.priced ? price(line.total) : 'السعر عند الطلب'}</span></div>`).join('');
  }
  const money = totals(storage);
  const texts = summaryText(money);
  const set = (id, value) => { const el = doc.querySelector(id); if (el) el.textContent = value; };
  const discountRow = doc.querySelector('#po-discount');
  if (discountRow) {
    discountRow.hidden = !(money.discount > 0);
    const label = discountRow.querySelector('span:first-child');
    if (label) label.textContent = money.offerNames.length ? `الخصم (${money.offerNames.join('، ')})` : 'الخصم';
    const valueBox = discountRow.querySelector('span:last-child');
    if (valueBox) valueBox.textContent = texts.discount;
  }
  set('#po-subtotal', texts.subtotal);
  set('#po-delivery', texts.delivery);
  set('#po-total', texts.total);
  // أصناف من غير سعر: تنبيه واضح + موافقة صريحة قبل الزرار ما يشتغل.
  renderPriceAck(doc, storage, money);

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
  return { ok: true, lines: lines.length, method, addressConfirmed: isAddressConfirmed(storage), unpriced: money.unpriced, priceAck: readPriceAck(storage) };
}

// تنبيه «السعر عند الطلب» + موافقة صريحة: الزرار ما يشتغلش قبل ما العميل يوافق.
export function renderPriceAck(doc, storage, money) {
  const btn = doc.querySelector('[data-action="confirmOrder"]');
  const body = doc.querySelector('#po-body');
  let box = doc.querySelector('#po-price-ack');
  const unpriced = money && money.unpriced ? money.unpriced : 0;
  if (!unpriced) {
    if (box) box.remove();
    if (btn) btn.disabled = false;
    return false;
  }
  if (!box) {
    box = doc.createElement('div');
    box.id = 'po-price-ack';
    box.className = 'summary warn';
    box.setAttribute('role', 'alert');
    box.innerHTML = [
      '<div class="strong" id="po-price-ack-text"></div>',
      '<label class="row" style="align-items:flex-start;gap:8px">',
      '<input id="po-price-ack-box" type="checkbox" style="margin-top:3px">',
      '<span class="small">أوافق إن المحل يحدد سعر الأصناف دي معايا قبل التنفيذ.</span>',
      '</label>',
    ].join('');
    if (btn && btn.parentElement) btn.parentElement.insertBefore(box, btn);
    else if (body) body.appendChild(box);
  }
  const text = box.querySelector('#po-price-ack-text');
  if (text) {
    text.textContent = unpriced === 1
      ? 'صنف واحد في طلبك سعره لسه ما اتحددش، فالمجموع مش نهائي.'
      : `${unpriced} أصناف في طلبك سعرها لسه ما اتحددش، فالمجموع مش نهائي.`;
  }
  const acked = readPriceAck(storage);
  const check = box.querySelector('#po-price-ack-box');
  if (check) check.checked = acked;
  if (btn) btn.disabled = !acked;
  return true;
}

// تأكيد الطلب: لازم عنوان مؤكد وطريقة دفع، وبعدها صفحة طريقة الدفع هي اللي بتحفظ الطلب.
export function confirmOrder(env = {}) {
  const doc = env.document ?? globalThis.document;
  const storage = env.storage ?? globalThis.localStorage;
  const navigate = env.navigate ?? ((url) => { globalThis.location.assign(url); });
  const money = totals(storage);
  if (money.unpriced > 0 && !readPriceAck(storage)) {
    toast(doc, 'فيه أصناف سعرها لسه ما اتحددش. وافق على إن السعر يتحدد مع المحل الأول');
    return { ok: false, reason: 'price' };
  }
  // منطقة/عنوان العميل إجباري قبل الدفع.
  const areaText = readChosenArea(storage);
  if (!areaTextOk(areaText ? areaText.name : '')) {
    toast(doc, 'اكتب منطقتك أو عنوانك الأول (حرفين على الأقل)');
    return { ok: false, reason: 'area' };
  }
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
  doc.addEventListener('change', (event) => {
    if (!event.target || event.target.id !== 'po-price-ack-box') return;
    setPriceAck(storage, Boolean(event.target.checked));
    renderPlaceOrder({ document: doc, storage });
  });
  doc.addEventListener('click', (event) => {
    const button = event.target.closest('[data-action]');
    if (!button) return;
    if (button.dataset.action === 'confirmOrder') confirmOrder({ document: doc, storage, navigate });
  });
  return state;
}

if (typeof window !== 'undefined' && window.document && !globalThis.__APP_TEST__ && window.document.body?.dataset?.page === 'place-order') init();

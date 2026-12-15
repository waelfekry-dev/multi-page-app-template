import { CATEGORIES, findCategory } from '../data/categories.js';
import { addOrder, clearCart, nextOrderId, readSession } from '../store.js';
import { callUsers } from '../data/users-api.js';
import { boot, emptyState, escapeHtml, icon, loadDelay, price, showSkeleton, hideSkeleton, thumbStyle, toast } from '../ui.js';
import { prepareData } from '../data/live.js';
import { cartLines, deliveryFee } from './cart.js';

export const PAYMENT_LABELS = { cod: 'الدفع عند الاستلام', card: 'بطاقة', wallet: 'محفظة إلكترونية' };

export function validate(doc) {
  const errors = {};
  const name = doc.querySelector('#f-name').value.trim();
  const phone = doc.querySelector('#f-phone').value.trim();
  const city = doc.querySelector('#f-city').value;
  const address = doc.querySelector('#f-address').value.trim();
  const payment = doc.querySelector('input[name="payment"]:checked');

  if (name.length < 2) errors.name = 'اكتب الاسم (حرفان على الأقل).';
  if (!/^[0-9+\s-]{8,16}$/.test(phone)) errors.phone = 'رقم الهاتف غير صحيح (8 إلى 16 رقماً).';
  if (!city) errors.city = 'اختر المدينة.';
  if (address.length < 5) errors.address = 'اكتب العنوان بالتفصيل (5 أحرف على الأقل).';
  if (!payment) errors.payment = 'اختر طريقة الدفع.';
  return errors;
}

export function showErrors(doc, errors) {
  ['name', 'phone', 'city', 'address', 'payment'].forEach((key) => {
    const field = doc.querySelector(`[data-field="${key}"]`);
    const box = doc.querySelector(`#err-${key}`);
    if (box) box.textContent = errors[key] || '';
    if (field) field.classList.toggle('invalid', Boolean(errors[key]));
  });
  return Object.keys(errors).length;
}

// إرسال الطلب لخدمة المتجر (Apps Script) عشان يتسجل في تبويب «الطلبات» في الشيت.
export async function sendOrder(order, env = {}) {
  const result = await callUsers('createOrder', {
    id: order.id,
    created_at: order.createdAt,
    customer_name: order.address.name,
    customer_phone: order.address.phone,
    city: order.address.city,
    address: order.address.address,
    notes: order.address.notes || '',
    payment: order.payment,
    account: order.account || '',
    total: String(order.total),
    items: JSON.stringify(order.items || []),
  }, { fetchImpl: env.fetchImpl });
  if (!result || !result.ok) {
    return { ok: false, error: (result && result.error) || 'تعذر إرسال الطلب للمتجر. حاول تاني.' };
  }
  return { ok: true, id: result.id || order.id };
}

export async function placeOrder(env = {}) {
  const doc = env.document ?? globalThis.document;
  const storage = env.storage ?? globalThis.localStorage;
  const navigate = env.navigate ?? ((url) => { globalThis.location.assign(url); });
  const lines = cartLines(storage);

  if (lines.length === 0) {
    toast(doc, 'السلة فاضية');
    return { ok: false, reason: 'empty' };
  }
  const errors = validate(doc);
  if (Object.keys(errors).length) {
    showErrors(doc, errors);
    toast(doc, 'راجع الحقول المطلوبة');
    return { ok: false, reason: 'invalid', errors };
  }
  showErrors(doc, {});

  const session = readSession(storage);
  const subtotal = lines.filter((line) => line.priced).reduce((sum, line) => sum + line.total, 0);
  const order = {
    id: nextOrderId(storage),
    createdAt: new Date().toISOString(),
    items: lines.map((line) => ({ id: line.id, name: line.item.name, price: line.item.price, qty: line.qty })),
    subtotal,
    delivery: deliveryFee(),
    total: subtotal + deliveryFee(),
    address: {
      name: doc.querySelector('#f-name').value.trim(),
      phone: doc.querySelector('#f-phone').value.trim(),
      city: doc.querySelector('#f-city').value,
      address: doc.querySelector('#f-address').value.trim(),
      notes: doc.querySelector('#f-notes').value.trim(),
    },
    payment: doc.querySelector('input[name="payment"]:checked').value,
    account: session ? session.phone : null,
    status: 'new',
  };
  // الطلب لازم يوصل للمتجر الأول؛ لو الإرسال فشل السلة بتفضل زي ما هي وبنقول للعميل.
  const sent = await sendOrder(order, env);
  if (!sent.ok) {
    toast(doc, sent.error);
    return { ok: false, reason: 'not-sent', error: sent.error, order };
  }
  addOrder(storage, order);
  clearCart(storage);
  const url = `order-confirmation.html?order=${order.id}`;
  navigate(url);
  return { ok: true, order, url };
}

export function renderSummary(env = {}) {
  const doc = env.document ?? globalThis.document;
  const storage = env.storage ?? globalThis.localStorage;
  const lines = cartLines(storage);
  const box = doc.querySelector('#checkout-items');
  box.innerHTML = '';
  const template = doc.querySelector('#summary-line-template');
  lines.forEach((line) => {
    const category = findCategory(line.item.category) || CATEGORIES[0];
    const row = template.content.firstElementChild.cloneNode(true);
    row.dataset.itemId = line.id;
    const art = row.querySelector('[data-field="art"]');
    art.setAttribute('style', thumbStyle(category));
    art.innerHTML = line.item.photo
      ? `<img class="thumb-img" src="${escapeHtml(line.item.photo)}" alt="${escapeHtml(line.item.name)}" referrerpolicy="no-referrer">`
      : icon(category.icon);
    row.querySelector('[data-field="name"]').textContent = line.item.name;
    row.querySelector('[data-field="qty"]').textContent = `الكمية: ${line.qty}`;
    row.querySelector('[data-field="total"]').textContent = line.priced ? price(line.total) : 'عند الطلب';
    box.appendChild(row);
  });
  const subtotal = lines.filter((line) => line.priced).reduce((sum, line) => sum + line.total, 0);
  const delivery = lines.length ? deliveryFee() : 0;
  doc.querySelector('#sum-subtotal').textContent = price(subtotal);
  doc.querySelector('#sum-delivery').textContent = price(delivery);
  doc.querySelector('#sum-total').textContent = price(subtotal + delivery);
  return lines.length;
}

export async function init(env = {}) {
  const doc = env.document ?? globalThis.document;
  const storage = env.storage ?? globalThis.localStorage;
  const load = env.load ?? loadDelay;
  await prepareData(env);
  boot(doc, storage, 'checkout');
  const skeleton = doc.querySelector('#checkout-skeleton');
  const wrapper = doc.querySelector('#checkout-wrap');
  showSkeleton(doc, skeleton, { cards: 1, lines: 2 });
  wrapper.hidden = true;
  await load();
  hideSkeleton(skeleton);
  wrapper.hidden = false;

  const lines = renderSummary({ document: doc, storage });
  const empty = doc.querySelector('#checkout-empty');
  if (lines === 0) {
    wrapper.hidden = true;
    empty.hidden = false;
    empty.innerHTML = '';
    empty.appendChild(emptyState(doc, {
      ico: 'cart',
      title: 'السلة فاضية',
      text: 'لا يمكن إتمام طلب بدون عناصر.',
      actionLabel: 'تصفح العناصر',
      actionHref: 'items.html',
      actionPage: 'items',
    }));
    return { lines: 0 };
  }

  const session = readSession(storage);
  if (session) {
    doc.querySelector('#f-phone').value = session.phone;
    doc.querySelector('#f-name').value = session.name;
  }
  doc.addEventListener('click', (event) => {
    if (event.target.closest('[data-action="placeOrder"]')) placeOrder({ document: doc, storage, navigate: env.navigate, fetchImpl: env.fetchImpl });
  });
  return { lines };
}

if (typeof window !== 'undefined' && window.document && !globalThis.__APP_TEST__ && window.document.body?.dataset?.page === 'checkout') init();

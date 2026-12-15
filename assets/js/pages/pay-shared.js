import { readSession, readDelivery, readSessionToken, addOrder, nextOrderId, writeDelivery } from '../store.js';
import { createOrderRequest } from '../data/users-api.js';
import { cartLines, totals, deliveryFee } from './cart.js';
import { escapeHtml, price, qtyLabel, toast } from '../ui.js';
import { storeInfo } from '../data/live.js';

// طرق الدفع المعتمدة في المتجر.
export const PAY_METHODS = {
  vodafone: { label: 'دفع عن طريق فودافون كاش', short: 'فودافون كاش', page: 'vodafone-cash.html', needsReceipt: true, needsNumber: true },
  instapay: { label: 'دفع عن طريق انستا باي', short: 'انستا باي', page: 'instapay.html', needsReceipt: true, needsNumber: true },
  cod: { label: 'الدفع عند الاستلام', short: 'الدفع عند الاستلام', page: 'cod.html', needsReceipt: false, needsNumber: false },
};

export function payMethodFrom(search) {
  const value = new URLSearchParams(search || '').get('method') || '';
  return PAY_METHODS[value] ? value : '';
}

// فاتورة الطلب كنص عربي بسيط (بتتستخدم في الواتساب كمان).
export function invoiceLines(storage) {
  return cartLines(storage).map((line) => ({
    name: line.item.name,
    qty: line.qty,
    unit: line.item.unit === 'كيلو' ? qtyLabel(line.qty, 'كيلو') : String(line.qty),
    total: line.priced ? price(line.total) : 'السعر عند الطلب',
  }));
}

export function orderTotals(storage) {
  const lines = cartLines(storage);
  const t = totals(storage);
  return {
    lines: lines.length,
    subtotal: t.subtotal,
    delivery: t.delivery,
    deliveryKnown: t.deliveryKnown,
    total: t.subtotal + t.delivery,
    unpriced: t.unpriced,
    known: t.known,
  };
}

// رسالة الواتساب بالترتيب المطلوب: مقدمة، الاسم، التليفون، العنوان، ثم الفاتورة.
export function whatsappOrderMessage(storage, method, extra = {}) {
  const session = readSession(storage);
  const delivery = { ...readDelivery(storage), ...extra };
  const items = invoiceLines(storage);
  const money = orderTotals(storage);
  const shop = storeInfo();
  const lines = [];
  lines.push(`طلبية جديدة من ${shop.name || 'متجر المحل'}`);
  lines.push(`الاسم: ${delivery.name || (session ? session.name : '')}`);
  lines.push(`رقم التلفون: ${delivery.phone || (session ? session.phone : '')}`);
  lines.push(`العنوان: ${[delivery.city, delivery.address].filter(Boolean).join(' — ')}`);
  lines.push('');
  lines.push('الفاتورة:');
  items.forEach((line) => {
    lines.push(`• ${line.name} × ${line.unit} — ${line.total}`);
  });
  lines.push(money.known
    ? `الإجمالي: ${price(money.total)} (التوصيل ${price(money.delivery)})`
    : `الإجمالي: عند التأكيد (التوصيل ${money.deliveryKnown ? price(money.delivery) : 'بيتحدد على حسب المكان'})`);
  if (method && PAY_METHODS[method]) lines.push(`طريقة الدفع: ${PAY_METHODS[method].short}`);
  return lines.join('\n');
}

export function whatsappOrderUrl(storage, method, extra = {}) {
  const text = whatsappOrderMessage(storage, method, extra);
  const shop = storeInfo();
  const number = String(shop.whatsapp || '').replace(/[^0-9]/g, '');
  return `https://wa.me/${number}?text=${encodeURIComponent(text)}`;
}

// إنشاء الطلب: بيتسجل مع طريقة الدفع ورقم التحويل وصورة الإيصال.
export function submitOrder(env, method) {
  const doc = env.document ?? globalThis.document;
  const storage = env.storage ?? globalThis.localStorage;
  const navigate = env.navigate ?? ((url) => { globalThis.location.assign(url); });
  const session = readSession(storage);
  if (!session) {
    toast(doc, 'لازم تسجل الدخول الأول');
    return { ok: false, reason: 'auth' };
  }
  if (!PAY_METHODS[method]) {
    toast(doc, 'اختر طريقة الدفع');
    return { ok: false, reason: 'payment' };
  }
  const delivery = readDelivery(storage);
  if (!delivery.city || !delivery.address) {
    toast(doc, 'أكد عنوان التوصيل الأول');
    return { ok: false, reason: 'address' };
  }
  const items = cartLines(storage);
  if (!items.length) {
    toast(doc, 'السلة فاضية');
    return { ok: false, reason: 'empty' };
  }
  const money = orderTotals(storage);
  const receipt = env.receipt || {};
  const order = {
    id: nextOrderId(storage),
    createdAt: new Date().toISOString(),
    items: items.map((line) => ({ id: line.id, name: line.item.name, price: line.item.price, qty: line.qty })),
    subtotal: money.subtotal,
    delivery: money.delivery,
    total: money.known ? money.total : null,
    address: { name: delivery.name, phone: delivery.phone, city: delivery.city, address: delivery.address, notes: '' },
    payment: method,
    paymentLabel: PAY_METHODS[method].label,
    transferNumber: receipt.number || '',
    receiptPhoto: receipt.photo || '',
    receiptName: receipt.name || '',
    status: 'new',
    account: session.phone,
  };
  addOrder(storage, order);
  // بنبعت الطلب للخدمة كمان عشان المدير يشوفه في الشيت ومعاه طريقة الدفع والإيصال.
  const token = readSessionToken(storage);
  if (token && !env.skipRemote) {
    const payload = {
      id: order.id,
      token,
      created_at: order.createdAt,
      customer_name: order.address.name,
      customer_phone: order.address.phone,
      city: order.address.city,
      address: order.address.address,
      payment: order.payment,
      transfer_number: order.transferNumber || '',
      receipt_name: order.receiptName || '',
      receipt_data: order.receiptPhoto || '',
      items: JSON.stringify(order.items),
    };
    try {
      const sent = createOrderRequest(payload, { fetchImpl: env.fetchImpl });
      if (sent && typeof sent.catch === 'function') sent.catch(() => {});
    } catch (error) { /* الطلب محفوظ على الجهاز حتى لو الشبكة وقعت */ }
  }
  if (env.clearCart !== false) {
    storage.setItem('demo-app:cart', JSON.stringify([]));
  }
  toast(doc, 'تم إرسال طلبك');
  if (env.onDone) env.onDone(order);
  else navigate(`order-confirmation.html?order=${encodeURIComponent(order.id)}`);
  return { ok: true, order };
}

// رسم صفحة دفع واحدة: الفاتورة + العنوان + حقول الطريقة + الزرارين.
export function renderPayPage(env = {}) {
  const doc = env.document ?? globalThis.document;
  const storage = env.storage ?? globalThis.localStorage;
  const method = env.method;
  const info = PAY_METHODS[method];
  const box = doc.querySelector('#pay');
  const gate = doc.querySelector('#pay-gate');
  const session = readSession(storage);
  if (!box) return null;
  if (!session) {
    box.hidden = true;
    if (gate) gate.hidden = false;
    return null;
  }
  if (gate) gate.hidden = true;
  box.hidden = false;
  const delivery = readDelivery(storage);
  const items = invoiceLines(storage);
  const money = orderTotals(storage);
  box.innerHTML = [
    `<div class="summary"><div class="strong">${escapeHtml(info.label)}</div>`,
    items.map((line) => `<div class="line"><span>${escapeHtml(line.name)} × ${escapeHtml(line.unit)}</span><span>${escapeHtml(line.total)}</span></div>`).join(''),
    `<div class="line"><span>التوصيل</span><span>${money.deliveryKnown ? price(money.delivery) : 'بيتحدد عند التأكيد'}</span></div>`,
    `<div class="total"><span>الإجمالي</span><span>${money.known ? price(money.total) : 'عند التأكيد'}</span></div></div>`,
    '<div class="summary" style="margin-top:12px"><div class="strong">عنوان التوصيل</div>',
    `<div class="line"><span>الاسم</span><span>${escapeHtml(delivery.name)}</span></div>`,
    `<div class="line"><span>الهاتف</span><span dir="ltr">${escapeHtml(delivery.phone)}</span></div>`,
    `<div class="line"><span>العنوان</span><span>${escapeHtml([delivery.city, delivery.address].filter(Boolean).join(' — '))}</span></div>`,
    '<a class="btn btn-ghost btn-block" style="margin-top:10px" href="edit-profile.html" data-nav data-page="edit-profile">تعديل العنوان</a></div>',
    info.needsNumber ? `<div class="field" style="margin-top:12px"><label for="pay-number">${method === 'vodafone' ? 'رقم فودافون كاش اللي حوّلت منه' : 'رقم انستا باي اللي حوّلت منه'}</label><input id="pay-number" class="input" type="tel" inputmode="tel" dir="ltr" placeholder="01xxxxxxxxx"></div>` : '',
    info.needsReceipt ? [
      '<div class="field">',
      '<span class="label">صورة التحويل</span>',
      '<input id="pay-receipt" class="file-input" type="file" accept="image/*">',
      '<label class="btn btn-ghost btn-block" for="pay-receipt">ارفع صورة التحويل</label>',
      '<span class="muted small" id="pay-receipt-name">مفيش صورة مختارة</span>',
      '</div>',
    ].join('') : '',
    '<span class="error-text" id="pay-err"></span>',
    '<div class="row" style="margin-top:16px">',
    `<button class="btn btn-primary btn-block" type="button" data-action="confirmPay" data-method="${method}">${method === 'cod' ? 'تأكيد الدفع' : 'تأكيد التحويل وإرسال الطلب'}</button>`,
    '</div>',
    '<div class="row" style="margin-top:10px">',
    `<a class="btn btn-block" id="order-whatsapp" href="${escapeHtml(whatsappOrderUrl(storage, method))}" target="_blank" rel="noopener">الطلب عبر واتساب</a>`,
    '</div>',
  ].join('');
  return { method, items: items.length, total: money.total };
}

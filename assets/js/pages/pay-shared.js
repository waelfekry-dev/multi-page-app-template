import { readSession, readDelivery, readSessionToken, addOrder, nextOrderId, signOut, writeDelivery, writeSessionToken, readPriceAck, readIdempotencyKey, clearIdempotencyKey, orderFingerprint } from '../store.js';
import { createOrderRequest, usersApiEnabled } from '../data/users-api.js';
import { queueOrder } from '../data/outbox.js';
import { cartLines, totals, deliveryFee } from './cart.js';
import { escapeHtml, price, qtyLabel, toast, toArabicDigits } from '../ui.js';
import { applyFreshItems, deliveryAreas, storeInfo, whatsappLink } from '../data/live.js';
import { areaTextOk, deliveryFor, readChosenArea } from '../data/areas.js';
import { orderGetRequest } from '../data/users-api.js';

// مهلة إرسال الطلب: الخدمة أحيانًا بتاخد ١٥-٢٠ ثانية، والمهلة القديمة (١٢ ثانية)
// كانت بتخلي التطبيق يقول «مش متبعت» والطلب يكون اتسجل فعلًا.
export const ORDER_SEND_TIMEOUT_MS = 30000;

// سؤال الخدمة عن طلب بالكود: بيرجّع الطلب لو اتسجل فعلًا، وإلا null.
// الطلب موجود عند الخدمة: بنكمل بيه كأن الإرسال نجح، ومفيش كارت «مش متبعت».
function confirmedFromService(env, order, known) {
  const navigate = env.navigate ?? ((url) => { globalThis.location.assign(url); });
  order.code = known.code || order.code;
  if (known.subtotal != null) order.subtotal = Number(known.subtotal);
  if (known.total != null) order.total = Number(known.total);
  if (known.status) order.status = known.status;
  if (Array.isArray(known.items) && known.items.length) {
    order.items = known.items.map((line) => ({ id: line.id, name: line.name, price: Number(line.price) || 0, qty: Number(line.qty) || 0 }));
  }
  const storage = env.storage ?? globalThis.localStorage;
  try { addOrder(storage, order); } catch (error) { /* الطلب عند الخدمة على أي حال */ }
  if (env.onDone) env.onDone(order);
  else navigate(`order-confirmation.html?order=${encodeURIComponent(order.id)}`);
  return { ok: true, order };
}

export async function lookupSentOrder(env, id) {
  const orderId = String(id || '').trim();
  if (!orderId) return null;
  const token = env.token || readSessionToken(env.storage || globalThis.localStorage);
  if (!token) return null;
  try {
    const request = env.orderGet || orderGetRequest;
    const result = await withTimeout(request({ token, id: orderId }, { fetchImpl: env.fetchImpl }), 15000);
    if (result && result.ok && result.order) return result.order;
  } catch (error) { /* لسه مش معروف: نكمل بالطابور */ }
  return null;
}
import { priceChangeLines, recheckPrices } from './price-check.js';
import { catalogConfigured } from '../data/live.js';

// طرق الدفع المعتمدة في المتجر.
export const PAY_METHODS = {
  vodafone: { label: 'دفع عن طريق فودافون كاش', short: 'فودافون كاش', page: 'vodafone-cash.html', needsReceipt: true, needsNumber: true },
  instapay: { label: 'دفع عن طريق انستا باي', short: 'انستا باي', page: 'instapay.html', needsReceipt: true, needsNumber: true },
  visa: { label: 'دفع بفيزا / كارت', short: 'فيزا', page: 'visa.html', needsReceipt: false, needsNumber: false, needsRef: true },
  cod: { label: 'الدفع عند الاستلام', short: 'الدفع عند الاستلام', page: 'cod.html', needsReceipt: false, needsNumber: false },
};

// مفتاح طريقة الدفع: صفحات الدفع بتكتبه و«إتمام الطلب» بيقراه.
export const PAYMENT_STORAGE_KEY = 'demo-app:payment';

export function rememberPayment(storage, method) {
  if (!PAY_METHODS[method]) return false;
  try { storage.setItem(PAYMENT_STORAGE_KEY, method); return true; } catch (error) { return false; }
}

export function payMethodFrom(search) {
  const value = new URLSearchParams(search || '').get('method') || '';
  return PAY_METHODS[value] ? value : '';
}

// فاتورة الطلب كنص عربي بسيط (بتتستخدم في الواتساب كمان).
export function invoiceLines(storage) {
  return cartLines(storage).map((line) => ({
    name: line.item.name,
    qty: line.qty,
    unit: line.item.unit === 'كيلو' ? qtyLabel(line.qty, 'كيلو') : toArabicDigits(line.qty),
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
  if (method && PAY_METHODS[method]) {
    lines.push(`طريقة الدفع: ${PAY_METHODS[method].short}`);
    const target = transferNumber(method, shop);
    if (target) lines.push(`التحويل على: ${target}`);
  }
  return lines.join('\n');
}

export function whatsappOrderUrl(storage, method, extra = {}) {
  const text = whatsappOrderMessage(storage, method, extra);
  const shop = storeInfo();
  const number = String(shop.whatsapp || '').replace(/[^0-9]/g, '');
  return `https://wa.me/${number}?text=${encodeURIComponent(text)}`;
}

// إنشاء الطلب: بيتسجل مع طريقة الدفع ورقم التحويل وصورة الإيصال (لو موجودة).
function withTimeout(promise, ms) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('timeout')), ms);
    Promise.resolve(promise).then(
      (value) => { clearTimeout(timer); resolve(value); },
      (error) => { clearTimeout(timer); reject(error); },
    );
  });
}

// الطلب الواحد بيتبعت مرة واحدة: ضغطتين على «تأكيد» مش طلبين.
let inFlight = false;

export async function submitOrder(env, method) {
  if (inFlight) return { ok: false, reason: 'pending' };
  inFlight = true;
  try {
    return await submitOrderOnce(env, method);
  } finally {
    inFlight = false;
  }
}

async function submitOrderOnce(env, method) {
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
  // منطقة/عنوان العميل إجباري: مفيش طلب من غير ما يكتب منطقته.
  const areaText = readChosenArea(storage);
  if (!areaTextOk(areaText ? areaText.name : '')) {
    toast(doc, 'اكتب منطقتك أو عنوانك الأول (حرفين على الأقل)');
    return { ok: false, reason: 'area', error: 'اكتب منطقتك أو عنوانك الأول' };
  }
  const money = orderTotals(storage);
  // مفيش طلب بإجمالي ٠ من غير موافقة صريحة إن السعر يتحدد مع المحل.
  if (money.unpriced > 0 && !readPriceAck(storage)) {
    toast(doc, 'فيه أصناف سعرها لسه ما اتحددش. ارجع لصفحة تأكيد الطلب ووافق على تحديد السعر الأول');
    return { ok: false, reason: 'price' };
  }
  const receipt = env.receipt || {};
  const order = {
    id: nextOrderId(storage),
    createdAt: new Date().toISOString(),
    items: items.map((line) => ({ id: line.id, name: line.item.name, price: line.item.price, qty: line.qty, unit: line.item.unit || '' })),
    subtotal: money.subtotal,
    delivery: money.delivery,
    total: money.known ? money.total : null,
    // العنوان زي ما العميل كتبه بالحرف: لو كتب عنوانه في خانة المنطقة، هو نفسه
    // بيتبعت كعنوان التوصيل بدل ما يتصفّر.
    address: {
      name: delivery.name,
      phone: delivery.phone,
      city: delivery.city || (areaText ? areaText.name : ''),
      address: delivery.address || (areaText ? areaText.name : ''),
      notes: '',
    },
    payment: method,
    paymentLabel: PAY_METHODS[method].label,
    transferNumber: receipt.number || '',
    receiptPhoto: receipt.photo || '',
    receiptName: receipt.name || '',
    status: 'new',
    account: session.phone,
    // منطقة التوصيل: الاسم بس. السعر بيتحسب على الخادم من التاب.
    // العنوان/المنطقة زي ما العميل كتبها بالحرف — بتوصل لوحة المالك والشيت.
    area: areaText ? areaText.name : '',
  };

  // بنبعت الطلب للخدمة ونستنى ردها: السلة ما تتفضاش ولا نقول «تم» غير لما الخدمة تقبل.
  const token = readSessionToken(storage);
  const remote = usersApiEnabled() && !env.skipRemote;
  // جلسة ظاهرة من غير توكن = الجلسة خلصت. ممنوع نسجّل طلب محلي ونقول للعميل «تم»
  // والمحل مش شايف حاجة: بنطلب منه يدخل تاني قبل ما يكمّل.
  if (remote && !token) {
    signOut(storage);
    writeSessionToken(storage, '');
    toast(doc, 'انتهت جلستك. سجّل الدخول تاني وابعت الطلب.');
    if (!env.onDone) navigate(`login.html?next=${encodeURIComponent('cart.html')}`);
    return { ok: false, reason: 'auth', sessionExpired: true };
  }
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
      area: order.area || '',
      // مفتاح واحد ثابت لكل محاولة دفع: إعادة الإرسال بعد timeout ما تعملش طلب تاني.
      // المفتاح مربوط برقم الطلب نفسه، مش ببصمة محتواه: لو العميل عدّل العنوان أو المنطقة
      // وأعاد الإرسال، لازم يفضل نفس المفتاح عشان السيرفر ما يسجّلش الطلب مرتين.
      idempotency_key: readIdempotencyKey(storage, String(order.id || orderFingerprint(order))),
    };
    let sent = null;
    // مفيش نت خالص: بنحفظ الطلب في الصندوق الصادر بدل ما نضيّع اللي العميل كتبه.
    const offline = typeof env.online === 'boolean' ? !env.online : Boolean(globalThis.navigator && globalThis.navigator.onLine === false);
    if (offline) {
      order.queued = true;
      const queued = queueOrder(storage, { order, payload });
      if (!queued.ok) {
        toast(doc, queued.error || 'مش قادرين نحفظ الطلب على الجهاز.');
        return { ok: false, reason: 'storage' };
      }
      if (env.clearCart !== false) {
        try { storage.setItem('demo-app:cart', JSON.stringify([])); } catch (error) { /* السلة تتفضى بعدين */ }
      }
      toast(doc, 'طلبك اتسجل وهيتنفذ أول ما النت يرجع.');
      if (env.onDone) env.onDone(order);
      else navigate('orders.html');
      return { ok: true, queued: true, order };
    }
    try {
      // الخدمة أحيانًا بتاخد وقت (تسجيل الطلب + إشعار). مهلة أطول ومحاولة تانية بنفس
      // مفتاح التكرار: المحاولة التانية آمنة لأن الخدمة بترجّع نفس الطلب بدل ما تسجله تاني.
      const timeoutMs = Number(env.timeoutMs) || ORDER_SEND_TIMEOUT_MS;
      sent = await withTimeout(createOrderRequest(payload, { fetchImpl: env.fetchImpl }), timeoutMs);
      if (sent && sent.ok !== true && sent.code === 'network') {
        sent = await withTimeout(createOrderRequest(payload, { fetchImpl: env.fetchImpl }), timeoutMs);
      }
    } catch (error) {
      // الشبكة وقعت في نص الإرسال. قبل ما نقول «مش متبعت»: بنسأل الخدمة إذا كانت
      // استلمت الطلب فعلًا (نفس الكود) — عشان ما نعملش كارت مكرر ولا نكدب على العميل.
      const known = await lookupSentOrder(env, payload.id);
      if (known) return confirmedFromService(env, order, known);
      // الشبكة وقعت في نص الإرسال: بنحفظه في الطابور بدل ما نضيّع الطلب.
      order.queued = true;
      const queued = queueOrder(storage, { order, payload });
      if (queued.ok) {
        if (env.clearCart !== false) {
          try { storage.setItem('demo-app:cart', JSON.stringify([])); } catch (error2) { /* السلة تتفضى بعدين */ }
        }
        toast(doc, 'النت قطع. طلبك اتسجل وهيتنفذ أول ما النت يرجع.');
        if (env.onDone) env.onDone(order);
        else navigate('orders.html');
        return { ok: true, queued: true, order };
      }
      toast(doc, 'الطلب ما اتبعتش. راجع النت واضغط تأكيد تاني.');
      return { ok: false, reason: 'network' };
    }
    if (sent && sent.ok !== true && sent.code === 'area') {
      // الخدمة رفضت المنطقة (فاضية/غلط/موقوفة): بنعرض رسالتها زي ما هي وبنخلي العميل يختار تاني.
      const message = sent.error || 'اختار منطقة توصيل صحيحة';
      toast(doc, message);
      return { ok: false, reason: 'area', error: message };
    }
    if (!sent || sent.ok !== true) {
      // جلسة منتهية على السيرفر: بنمسح الجلسة المحلية ونطلب دخول جديد بدل ما نكدب على العميل.
      if (sent && (sent.sessionExpired || sent.code === 'session')) {
        signOut(storage);
        writeSessionToken(storage, '');
        toast(doc, 'انتهت جلستك. سجّل الدخول تاني وابعت الطلب.');
        if (!env.onDone) navigate(`login.html?next=${encodeURIComponent('cart.html')}`);
        return { ok: false, reason: 'auth', sessionExpired: true };
      }
      // الشبكة قطعت والخدمة ما استلمتش: بنحفظ الطلب في الطابور بدل ما نضيّعه.
      if (sent && sent.code === 'network') {
        // يمكن الخدمة استلمت الطلب وردّها ضاع في الشبكة: بنسأل قبل ما نقول «مش متبعت».
        const known = await lookupSentOrder(env, payload.id);
        if (known) return confirmedFromService(env, order, known);
        order.queued = true;
        const queued = queueOrder(storage, { order, payload });
        if (queued.ok) {
          if (env.clearCart !== false) {
            try { storage.setItem('demo-app:cart', JSON.stringify([])); } catch (error2) { /* السلة تتفضى بعدين */ }
          }
          toast(doc, 'النت ضعيف. طلبك اتسجل وهيتنفذ أول ما النت يرجع.');
          if (env.onDone) env.onDone(order);
          else navigate('orders.html');
          return { ok: true, queued: true, order };
        }
      }
      const message = (sent && sent.error) || 'الخدمة ما استلمتش الطلب. جرّب تاني.';
      toast(doc, message);
      return { ok: false, reason: 'remote', error: message };
    }
    // السيرفر هو مصدر الحقيقة في الأسعار: بنحفظ أصنافه وأسعاره هو، مش نسخة العميل.
    if (Array.isArray(sent.items) && sent.items.length) {
      order.items = sent.items.map((line) => ({
        id: line.id,
        name: line.name,
        price: Number(line.price) || 0,
        qty: Number(line.qty) || 0,
        unit: line.unit || '',
      }));
    }
    // كود الطلب المقروء (ROS#0001) جاي من الخدمة: بنحفظه مع الطلب عشان كل الشاشات تعرضه.
    if (sent.code) order.code = String(sent.code);
    if (sent.subtotal !== undefined && sent.subtotal !== null) order.subtotal = Number(sent.subtotal);
    if (sent.total !== undefined && sent.total !== null) order.total = Number(sent.total);
    // الخدمة ما رجعتش إجمالي والطلب على منطقة توصيل: بنقول «عند التأكيد»
    // بدل ما نعرض مجموع الأصناف كأنه الإجمالي (رقم أقل من الحقيقة).
    if ((sent.total === undefined || sent.total === null) && order.area) {
      order.total = null;
      order.priceOnConfirm = true;
    }
  }

  try {
    addOrder(storage, order);
  } catch (error) {
    toast(doc, 'مساحة التخزين على الجهاز مليانة. امسح ذاكرة التخزين المؤقت وجرّب تاني.');
    return { ok: false, reason: 'storage' };
  }
  if (env.clearCart !== false) {
    try { storage.setItem('demo-app:cart', JSON.stringify([])); } catch (error) { /* السلة تتفضى بعدين */ }
  }
  clearIdempotencyKey(storage);
  toast(doc, 'تم إرسال طلبك');
  if (env.onDone) env.onDone(order);
  else navigate(`order-confirmation.html?order=${encodeURIComponent(order.id)}`);
  return { ok: true, order };
}

// سبب الفشل بيتفضل مكتوب تحت الزرار: التوست بيختفي بعد ثانية، والعميل لازم يشوف السبب.
export function payErrorText(result) {
  if (!result) return '';
  switch (result.reason) {
    case 'auth': return 'انتهت جلستك. سجّل الدخول تاني وابعت الطلب.';
    case 'network': return 'الطلب ما اتبعتش. راجع النت واضغط تأكيد تاني.';
    case 'offline': return 'النت واقف. وصّل النت واضغط تأكيد تاني — طلبك لسه في السلة.';
    case 'remote': return result.error || 'الخدمة ما استلمتش الطلب. جرّب تاني.';
    case 'storage': return 'مساحة التخزين على الجهاز مليانة. امسح الكاش وجرّب تاني.';
    case 'price': return 'فيه أصناف سعرها لسه ما اتحددش. ارجع لصفحة تأكيد الطلب ووافق على تحديد السعر الأول.';
    case 'address': return 'أكد عنوان التوصيل الأول.';
    case 'payment': return 'اختار طريقة الدفع الأول.';
    case 'empty': return 'السلة فاضية.';
    default: return 'الطلب ما اتبعتش. جرّب تاني.';
  }
}

// صندوق تغيّر السعر/التوفر: بيتكتب فوق زرار التأكيد، وبيوضّح كل تغيير بالسعر القديم والجديد.
export function renderPriceChangeBox(doc, check, options = {}) {
  let box = doc.querySelector('#pay-change');
  if (!box) {
    box = doc.createElement('div');
    box.id = 'pay-change';
  }
  box.className = 'summary warn';
  box.setAttribute('role', 'alert');
  const blocked = Boolean(options.blocked);
  const head = blocked
    ? 'الطلب ما اتسجلش: فيه أصناف اتغيرت في المتجر'
    : 'الأسعار اتغيرت قبل تسجيل الطلب';
  const tail = blocked
    ? 'شيل الأصناف دي من السلة أو كلّم المحل، وبعدها ارجع أكد الطلب.'
    : 'الطلب ما اتسجلش. السعر الجديد ظاهر فوق، اضغط التأكيد تاني لو موافق.';
  box.innerHTML = [
    `<div class="strong" id="pay-change-title">${escapeHtml(head)}</div>`,
    priceChangeLines(check).map((line) => `<p class="muted small" id="pay-change-line" style="margin:4px 0">${escapeHtml(line)}</p>`).join(''),
    `<p class="muted small" style="margin:6px 0 0">${escapeHtml(tail)}</p>`,
    blocked ? '<a class="btn btn-ghost btn-block" style="margin-top:8px" href="cart.html" data-nav data-page="cart">افتح السلة</a>' : '',
  ].join('');
  if (!box.parentElement) {
    const err = doc.querySelector('#pay-err');
    const host = err && err.parentElement ? err.parentElement : doc.querySelector('#pay');
    if (host) host.insertBefore(box, err && err.parentElement ? err : null);
  }
  return box;
}

// رسالة واضحة لما السعر ما يتأكدش قبل الإرسال (الكتالوج مش متاح).
export function renderPriceUnknownBox(doc, message) {
  let box = doc.querySelector('#pay-change');
  if (!box) {
    box = doc.createElement('div');
    box.id = 'pay-change';
  }
  box.className = 'summary warn';
  box.setAttribute('role', 'alert');
  box.innerHTML = [
    '<div class="strong" id="pay-change-title">مش قادرين نتأكد من السعر</div>',
    `<p class="muted small" id="pay-change-line" style="margin:4px 0">${escapeHtml(message || '')}</p>`,
  ].join('');
  if (!box.parentElement) {
    const err = doc.querySelector('#pay-err');
    const host = err && err.parentElement ? err.parentElement : doc.querySelector('#pay');
    if (host) host.insertBefore(box, err && err.parentElement ? err : null);
  }
  return box;
}

// الحقول المهمة قبل إعادة رسم الصفحة: رقم المحفظة ورقم التحويل وصورة الإيصال ما يضيعوش.
function snapshotPayFields(doc) {
  const receiptInput = doc.querySelector('#pay-receipt');
  const numberBox = doc.querySelector('#pay-number');
  const transferBox = doc.querySelector('#pay-receipt-number');
  return {
    number: numberBox ? String(numberBox.value || '') : '',
    transfer: transferBox ? String(transferBox.value || '') : '',
    receipt: receiptInput && receiptInput.__receipt ? { ...receiptInput.__receipt } : null,
    receiptName: (doc.querySelector('#pay-receipt-name') || {}).textContent || '',
  };
}

function restorePayFields(doc, snap) {
  if (!snap) return false;
  const numberBox = doc.querySelector('#pay-number');
  if (numberBox && snap.number) numberBox.value = snap.number;
  const transferBox = doc.querySelector('#pay-receipt-number');
  if (transferBox && snap.transfer) transferBox.value = snap.transfer;
  const input = doc.querySelector('#pay-receipt');
  if (input && snap.receipt) {
    input.__receipt = { ...snap.receipt };
    const nameBox = doc.querySelector('#pay-receipt-name');
    if (nameBox && snap.receiptName) nameBox.textContent = snap.receiptName;
    if (snap.receipt.photo) {
      const preview = doc.querySelector('#pay-receipt-preview');
      if (preview) { preview.src = snap.receipt.photo; preview.hidden = false; }
      const stateBox = doc.querySelector('#pay-receipt-state');
      if (stateBox) { stateBox.hidden = false; stateBox.textContent = 'الصورة جاهزة وهتتبعت مع الطلب.'; }
    }
  }
  return true;
}

// زرار «تأكيد الدفع»: نفس المنطق لكل صفحات الدفع (الدفع عند الاستلام، فودافون كاش، انستا باي).
export function wireConfirmPay(env = {}) {
  const doc = env.document ?? globalThis.document;
  const storage = env.storage ?? globalThis.localStorage;
  const navigate = env.navigate ?? ((url) => { globalThis.location.assign(url); });
  const method = env.method;
  const info = PAY_METHODS[method];
  const inner = env.env || {};
  doc.addEventListener('click', async (event) => {
    const button = event.target.closest('[data-action="confirmPay"]');
    if (!button) return;
    const numberInput = doc.querySelector('#pay-number');
    const err = doc.querySelector('#pay-err');
    const number = numberInput ? numberInput.value.trim() : '';
    if (err) err.textContent = '';
    if (info.needsNumber && !/^01[0-9]{9}$/.test(number)) {
      // الرسالة بتظهر تحت خانة رقم المحفظة نفسها، مش في آخر الصفحة.
      const inline = doc.querySelector('#pay-number-err');
      if (inline) inline.textContent = 'اكتب رقم المحفظة اللي حوّلت منه (11 رقم).';
      else if (err) err.textContent = 'اكتب رقم المحفظة اللي حوّلت منه (11 رقم).';
      if (inline && err) err.textContent = '';
      if (numberInput && typeof numberInput.focus === 'function') numberInput.focus();
      return;
    }
    let receipt = {};
    // فيزا/كارت: رقم العملية (المرجع) إجباري، وأي نص من ٤ حروف على الأقل.
    if (info.needsRef) {
      const typed = (doc.querySelector('#pay-receipt-number') || {}).value;
      const ref = String(typed || '').trim();
      if (ref.length < 4) {
        const inline = doc.querySelector('#pay-receipt-number-err') || doc.querySelector('#pay-number-err');
        const text = 'اكتب رقم العملية اللي ظهر لك بعد الدفع (٤ أرقام على الأقل).';
        if (inline) inline.textContent = text; else if (err) err.textContent = text;
        return;
      }
      receipt = { number: ref };
    }
    if (info.needsReceipt) {
      // رقم التحويل إجباري للمحافظ: الصورة اختيارية، لكن من غير رقم عملية مفيش طلب.
      const typed = (doc.querySelector('#pay-receipt-number') || {}).value;
      const transfer = String(typed || '').trim();
      if (transfer.length < 4) {
        if (err) err.textContent = 'اكتب رقم التحويل من المحفظة (رقم العملية).';
        return;
      }
      receipt = { number: transfer };
      // صورة التحويل اختيارية: رفع الصور جوه تطبيق أندرويد مش مضمون، فالطلب بيكمّل برقم التحويل.
      const state = receiptOf(doc);
      if (state && state.status === 'preparing') {
        if (err) err.textContent = 'استنى لحظة، الصورة بتتجهز.';
        return;
      }
      if (state && state.status === 'ready' && state.photo) {
        receipt = { number: transfer, photo: state.photo, name: state.name };
      } else {
        const fromReceipt = (await readReceipt(doc.querySelector('#pay-receipt'))) || {};
        receipt = { number: transfer, photo: fromReceipt.photo, name: fromReceipt.name };
      }
    }
    // أصناف من غير سعر: الرسالة الخاصة بيها أهم من رسالة الكتالوج، وبتظهر الأول.
    const totalsNow = orderTotals(storage);
    if (totalsNow.unpriced > 0 && !readPriceAck(storage)) {
      const unpricedMessage = 'فيه أصناف سعرها لسه ما اتحددش. ارجع لصفحة تأكيد الطلب ووافق على تحديد السعر الأول.';
      if (err) err.textContent = unpricedMessage;
      toast(doc, unpricedMessage);
      return;
    }
    // ٥) التأكد من السعر والتوفر قبل تسجيل الطلب: بنقرا الكتالوج من جديد.
    // لو حاجة اتغيرت بنوقف هنا ونشرح التغيير، ومفيش طلب بيتسجل بسعر قديم.
    const priceCheck = await recheckPrices(storage, { fetchImpl: inner.fetchImpl, wait: inner.wait });
    // الكتالوج ما اتقراش: مفيش إرسال من غير ما نتأكد من السعر، إلا لو المتجر مش مضبوط
    // على كتالوج أصلاً (ساعتها السيرفر هو اللي بيراجع السعر بنفسه).
    if (!priceCheck.ok && catalogConfigured()) {
      // انقطاع أو فشل شبكة: مفيش دليل إن السعر اتغير، وبنكمّل عادي عشان الطلب يتخزن
      // في الصندوق الصادر (الفحص الحقيقي بيحصل وقت الإرسال في sendEntry).
      const offline = inner.online === false
        || (inner.online === undefined && globalThis.navigator && globalThis.navigator.onLine === false)
        || priceCheck.reason === 'network';
      if (!offline) {
        // فيه نت والكتالوج رد بخطأ: «مش عارف» مش «مفيش نت» — بنوقف الإرسال.
        renderPriceUnknownBox(doc, 'مش قادر أتأكد من السعر دلوقتي. جرّب تأكد الطلب تاني بعد لحظة.');
        return;
      }
    }
    if (priceCheck.ok && priceCheck.blocked.length) {
      renderPriceChangeBox(doc, priceCheck, { blocked: true });
      button.disabled = true;
      return;
    }
    if (priceCheck.ok && priceCheck.changed.length) {
      const snap = snapshotPayFields(doc);
      applyFreshItems(priceCheck.fresh);
      renderPayPage({ document: doc, storage, method });
      restorePayFields(doc, snap);
      renderPriceChangeBox(doc, priceCheck, { blocked: false });
      const again = doc.querySelector('[data-action="confirmPay"]');
      if (again) again.textContent = 'أكد الطلب بالسعر الجديد';
      return;
    }
    const label = button.textContent;
    button.disabled = true;
    button.setAttribute('aria-busy', 'true');
    button.textContent = 'جارٍ إرسال الطلب…';
    let result = null;
    // رفع صورة التحويل بياخد وقت: بنقول للعميل إن الشاشة بتشتغل مش معلقة.
    if (receipt.photo) {
      const note = doc.querySelector('#pay-upload-note') || (() => {
        const p = doc.createElement('p');
        p.id = 'pay-upload-note';
        p.className = 'muted small';
        p.style.marginTop = '8px';
        if (button.parentNode) button.parentNode.appendChild(p);
        return p;
      })();
      note.textContent = 'بنرفع صورة التحويل… استنى لحظة، ما تقفلش الصفحة.';
    }
    try {
      result = await submitOrder({
        document: doc,
        storage,
        navigate,
        fetchImpl: inner.fetchImpl,
        timeoutMs: inner.timeoutMs,
        skipRemote: inner.skipRemote,
        online: inner.online,
        receipt: { number: receipt.number || number, photo: receipt.photo, name: receipt.name },
      }, method);
    } finally {
      button.disabled = false;
      button.removeAttribute('aria-busy');
      button.textContent = label;
    }
    // ممنوع نمسح الخطأ بعد الفشل: بنكتب السبب ونسيبه ظاهر.
    if (err && result && result.ok === false) err.textContent = payErrorText(result);
  });
  return true;
}

// ===== صورة التحويل =====
// أقصى مقاس بنبعته: صور الموبايل بتيجي 4000 بكسل وبتخلي الطلب تقيل أو يفشل.
export const RECEIPT_MAX_PX = 1000;
export const RECEIPT_QUALITY = 0.7;
// نفس سقف الخدمة: ١.٥ ميجا للصورة. أي صورة أكبر بتترفض على الجهاز برسالة واضحة
// بدل ما تتبعت وتفشل بعد انتظار طويل على نت ضعيف.
export const RECEIPT_MAX_BYTES = 1500 * 1024;
export const RECEIPT_MAX_FILE_BYTES = 8 * 1024 * 1024;

function tooBig(photo) {
  return String(photo || '').length > RECEIPT_MAX_BYTES;
}

function readAsDataUrl(file, env) {
  return new Promise((resolve) => {
    const Reader = (env && env.FileReader) || globalThis.FileReader;
    if (!Reader) return resolve(null);
    const reader = new Reader();
    reader.onload = () => resolve({ photo: String(reader.result || ''), name: file.name || '' });
    reader.onerror = () => resolve(null);
    reader.readAsDataURL(file);
  });
}

function canvasReady(view) {
  try {
    if (!view || !view.document || typeof view.Image !== 'function') return false;
    if (!view.URL || typeof view.URL.createObjectURL !== 'function') return false;
    const canvas = view.document.createElement('canvas');
    if (typeof canvas.getContext !== 'function') return false;
    return Boolean(canvas.getContext('2d'));
  } catch (error) {
    return false;
  }
}

// تصغير الصورة بـcanvas قبل الرفع. لو المتصفح ما بيدعمش canvas بنقرا الملف زي ما هو.
export function compressImage(file, options = {}) {
  const env = options.env || globalThis;
  const max = options.max || RECEIPT_MAX_PX;
  const quality = options.quality || RECEIPT_QUALITY;
  // ملف ضخم من الأول: بنرفضه قبل ما نقراه في الذاكرة.
  if (file && Number(file.size || 0) > RECEIPT_MAX_FILE_BYTES) {
    return Promise.resolve({ photo: '', name: file.name || '', error: 'الصورة كبيرة جداً (أكبر من ٨ ميجا). صغّرها أو ابعت التحويل على واتساب المحل.' });
  }
  // لو ضغط المتصفح مش متاح، بنقرا الأصل بس بنرفضه لو عدّى سقف الخدمة.
  const fallback = async () => {
    const result = await readAsDataUrl(file, env);
    if (result && tooBig(result.photo)) {
      return { photo: '', name: result.name || '', error: 'الصورة كبيرة جداً. أقصى حجم ١.٥ ميجا. صغّرها أو ابعت التحويل على واتساب المحل.' };
    }
    return result;
  };
  if (!file || !canvasReady(env)) return fallback();
  return new Promise((resolve) => {
    let settled = false;
    const done = (value) => { if (!settled) { settled = true; resolve(value); } };
    let url = '';
    try { url = env.URL.createObjectURL(file); } catch (error) { return fallback().then(done); }
    const image = new env.Image();
    // لو الصورة ما حمّلتش في 8 ثواني بنرفع الأصل بدل ما نعلّق المستخدم.
    const timer = env.setTimeout ? env.setTimeout(() => { if (!settled) fallback().then(done); }, 8000) : null;
    image.onload = () => {
      if (timer) env.clearTimeout(timer);
      try {
        const scale = Math.min(1, max / Math.max(image.width || 1, image.height || 1));
        const canvas = env.document.createElement('canvas');
        canvas.width = Math.max(1, Math.round((image.width || 1) * scale));
        canvas.height = Math.max(1, Math.round((image.height || 1) * scale));
        canvas.getContext('2d').drawImage(image, 0, 0, canvas.width, canvas.height);
        const photo = String(canvas.toDataURL('image/jpeg', quality) || '');
        try { env.URL.revokeObjectURL(url); } catch (error) { /* مش مشكلة */ }
        if (tooBig(photo)) {
          done({ photo: '', name: file.name || '', error: 'الصورة كبيرة جداً. أقصى حجم ١.٥ ميجا. صغّرها أو ابعت التحويل على واتساب المحل.' });
          return;
        }
        done({ photo, name: file.name || '' });
      } catch (error) {
        fallback().then(done);
      }
    };
    image.onerror = () => {
      if (timer) env.clearTimeout(timer);
      fallback().then(done);
    };
    image.src = url;
  });
}

// قراءة صورة الإيصال كـdata URL مصغّرة عشان تتحفظ مع الطلب.
export function readReceipt(input, options = {}) {
  const file = input && input.files && input.files[0];
  if (!file) return Promise.resolve(null);
  return compressImage(file, options);
}

// زرار «ارفع صورة التحويل» بينادي حقل الملف نفسه جوه ضغطة المستخدم:
// في ويب فيو أندرويد الضغط على label مش بيفتح المعرض، إنما input.click() من زرار حقيقي بيفتح.
export function pickReceipt(doc) {
  const input = doc.querySelector('#pay-receipt');
  if (!input) return false;
  try { input.click(); return true; } catch (error) { return false; }
}

// اسم الصورة + معاينتها + حالة واضحة (بتتجهز / جاهزة / فشلت) بعد الاختيار.
export function wireReceipt(doc, env = {}) {
  const input = doc.querySelector('#pay-receipt');
  if (!input) return false;
  const setState = (status, text) => {
    input.__receipt = { status, ...(input.__receipt || {}) };
    const box = doc.querySelector('#pay-receipt-state');
    if (box) {
      box.hidden = !text;
      box.textContent = text || '';
    }
  };
  input.addEventListener('change', async () => {
    const file = input.files && input.files[0];
    const nameBox = doc.querySelector('#pay-receipt-name');
    const preview = doc.querySelector('#pay-receipt-preview');
    if (!file) {
      setState('empty', '');
      if (nameBox) nameBox.textContent = 'مفيش صورة مختارة — تقدر تكمّل من غيرها';
      if (preview) { preview.hidden = true; preview.removeAttribute('src'); }
      return;
    }
    setState('preparing', 'جاري تجهيز الصورة…');
    if (nameBox) nameBox.textContent = `الصورة المختارة: ${file.name}`;
    const result = await compressImage(file, { env: doc.defaultView || globalThis });
    if (!result || !result.photo) {
      setState('failed', (result && result.error) || 'تعذر قراءة الصورة دي. جرّب صورة تانية، أو ابعت التحويل على واتساب المحل.');
      if (preview) { preview.hidden = true; preview.removeAttribute('src'); }
      return;
    }
    input.__receipt = { status: 'ready', photo: result.photo, name: result.name };
    setState('ready', 'الصورة جاهزة وهتتبعت مع الطلب.');
    if (preview) {
      try {
        const view = doc.defaultView || globalThis;
        const url = view.URL && view.URL.createObjectURL ? view.URL.createObjectURL(file) : '';
        if (url) { preview.src = url; preview.hidden = false; }
      } catch (error) { /* المعاينة اختيارية */ }
    }
  });
  doc.addEventListener('click', (event) => {
    const button = event.target.closest('[data-action="pickReceipt"]');
    if (!button) return;
    if (!pickReceipt(doc)) setState('failed', 'متصفح التطبيق مش بيفتح الصور. ابعت صورة التحويل على واتساب المحل، أو كمّل من غيرها.');
  });
  return true;
}

// حالة الصورة الجاهزة (لو المستخدم اختار صورة قبل كده).
export function receiptOf(doc) {
  const input = doc.querySelector('#pay-receipt');
  return input && input.__receipt ? input.__receipt : null;
}

// رقم التحويل اللي العميل بيحوّل عليه: من إعدادات المتجر، ولو مش متسجل بنقولها بلطف.
export function transferNumber(method, info = storeInfo()) {
  const raw = method === 'vodafone' ? info.vodafoneCash : method === 'instapay' ? info.instapay : '';
  return String(raw || '').trim();
}

function digitsOf(value) {
  return String(value || '').replace(/[^0-9+]/g, '');
}

export function transferBlockHtml(method, env = {}) {
  if (method !== 'vodafone' && method !== 'instapay') return '';
  const info = env.info || storeInfo();
  const number = transferNumber(method, info);
  const title = method === 'vodafone' ? 'رقم فودافون كاش للتحويل' : 'عنوان انستا باي للتحويل';
  if (!number) {
    const link = env.whatsappUrl || whatsappLink(info);
    return [
      '<div class="summary pay-to">',
      `<div class="strong">${title}</div>`,
      '<p style="margin:8px 0 10px;font-weight:700;color:#8a4b00">الرقم مش متسجل عند المحل دلوقتي — كلّم المحل وهو يبعتلك الرقم، وتقدر تكمّل الطلب عادي.</p>',
      `<a class="btn btn-primary btn-block" href="${escapeHtml(link)}" rel="noopener">كلّم المحل على واتساب</a>`,
      '</div>',
    ].join('');
  }
  return [
    '<div class="summary pay-to">',
    `<div class="strong">${title}</div>`,
    `<div class="pay-number" id="pay-target" dir="ltr">${escapeHtml(number)}</div>`,
    '<button class="btn btn-ghost btn-block" type="button" data-action="copyNumber">انسخ الرقم</button>',
    '<p class="muted small" id="pay-copy-hint" hidden>اتنسخ. حوّل عليه وارفع صورة التحويل تحت.</p>',
    '</div>',
  ].join('');
}

// نسخ رقم التحويل (نفس فكرة نسخ رسالة الواتساب).
export function copyTargetNumber(env = {}) {
  const doc = env.document ?? globalThis.document;
  const view = doc.defaultView || globalThis;
  const box = doc.querySelector('#pay-target');
  const text = digitsOf(box ? box.textContent : '');
  const hint = doc.querySelector('#pay-copy-hint');
  const done = () => { if (hint) hint.hidden = false; };
  const clipboard = (env.navigator || view.navigator || {}).clipboard;
  if (clipboard && typeof clipboard.writeText === 'function') {
    return clipboard.writeText(text).then(() => { done(); return { ok: true }; }).catch(() => ({ ok: false }));
  }
  try {
    const field = doc.createElement('textarea');
    field.value = text;
    field.style.position = 'fixed';
    field.style.top = '-1000px';
    doc.body.appendChild(field);
    field.select();
    const ok = typeof doc.execCommand === 'function' && doc.execCommand('copy');
    field.remove();
    if (ok) done();
    return { ok: Boolean(ok) };
  } catch (error) {
    return { ok: false };
  }
}

export function wireCopyNumber(doc, env = {}) {
  doc.addEventListener('click', (event) => {
    const button = event.target.closest('[data-action="copyNumber"]');
    if (button) copyTargetNumber({ document: doc, navigator: env.navigator });
  });
}

// رسم صفحة دفع واحدة: الفاتورة + العنوان + حقول الطريقة + الزرارين.
export function renderPayPage(env = {}) {
  const doc = env.document ?? globalThis.document;
  const storage = env.storage ?? globalThis.localStorage;
  const method = env.method;
  const info = PAY_METHODS[method];
  // اختيار العميل لطريقة الدفع بيتحفظ هنا، عشان لما يرجع لصفحة إتمام الطلب يلاقيها.
  if (info) rememberPayment(storage, method);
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
    `<div class="total"><span>الإجمالي</span><span>${money.known ? price(money.total) : 'عند التأكيد'}</span></div>`,
    money.unpriced > 0 ? `<p class="muted small" style="margin:6px 0 0">${money.unpriced === 1 ? 'سعر صنف واحد بيتحدد مع المحل' : `أسعار ${money.unpriced} أصناف بتتحدد مع المحل`}، وهنكلمك قبل التنفيذ.</p>` : '',
    '</div>',
    '<div class="summary" style="margin-top:12px"><div class="strong">عنوان التوصيل</div>',
    `<div class="line"><span>الاسم</span><span>${escapeHtml(delivery.name)}</span></div>`,
    `<div class="line"><span>الهاتف</span><span dir="ltr">${escapeHtml(delivery.phone)}</span></div>`,
    `<div class="line"><span>العنوان</span><span>${escapeHtml([delivery.city, delivery.address].filter(Boolean).join(' — '))}</span></div>`,
    '<a class="btn btn-ghost btn-block" style="margin-top:10px" href="edit-profile.html" data-nav data-page="edit-profile">تعديل العنوان</a></div>',
    transferBlockHtml(method, { info: storeInfo() }),
    info.needsNumber ? `<div class="field" style="margin-top:12px"><label for="pay-number">${method === 'vodafone' ? 'رقم فودافون كاش اللي حوّلت منه' : 'رقم انستا باي اللي حوّلت منه'}</label><input id="pay-number" class="input" type="tel" inputmode="tel" dir="ltr" placeholder="01xxxxxxxxx"><span class="error-text" id="pay-number-err"></span></div>` : '',
    info.needsRef ? `<div class="field" style="margin-top:12px"><label for="pay-receipt-number">رقم العملية (المرجع) اللي ظهر لك بعد الدفع</label><input id="pay-receipt-number" class="input" type="text" dir="ltr" placeholder="مثال: 778899"><span class="error-text" id="pay-receipt-number-err"></span></div>` : '',
    info.needsReceipt ? [
      '<div class="field">',
      '<label class="label" for="pay-receipt-number">رقم التحويل (رقم العملية من المحفظة)</label>',
      '<input id="pay-receipt-number" class="input" type="tel" inputmode="numeric" dir="ltr" placeholder="مثال 123456789">',
      '<span class="label" style="margin-top:10px">صورة التحويل</span>',
      '<input id="pay-receipt" class="file-input" type="file" accept="image/*">',
      '<button class="btn btn-ghost btn-block" type="button" data-action="pickReceipt">ارفع صورة التحويل (اختياري)</button>',
      '<span class="muted small" id="pay-receipt-name">مفيش صورة مختارة — تقدر تكمّل من غيرها</span>',
      '<img id="pay-receipt-preview" class="receipt-preview" alt="صورة التحويل" hidden>',
      '<p class="muted small" id="pay-receipt-state" hidden></p>',
      `<a class="muted small" id="pay-receipt-alt" href="${escapeHtml(whatsappOrderUrl(storage, method))}" rel="noopener" style="display:block;margin-top:6px">الزرار مش بيفتح الصور؟ ابعت صورة التحويل على واتساب المحل</a>`,
      '</div>',
    ].join('') : '',
    '<span class="error-text" id="pay-err"></span>',
    '<div class="row" style="margin-top:16px">',
    `<button class="btn btn-primary btn-block" type="button" data-action="confirmPay" data-method="${method}">${method === 'cod' ? 'تأكيد الدفع' : 'تأكيد التحويل وإرسال الطلب'}</button>`,
    '</div>',
    '<div class="row" style="margin-top:10px">',
    // واتساب من جوه تطبيق أندرويد ما بيفتحش: الصفحة دي بتعرض الرسالة كاملة وبنسخها، وwa.me ثانوي جواها.
    '<a class="btn btn-block" id="order-whatsapp" href="order-whatsapp.html" data-nav data-page="order-whatsapp">الطلب عبر واتساب (انسخ الرسالة)</a>',
    '</div>',
  ].join('');
  return { method, items: items.length, total: money.total };
}

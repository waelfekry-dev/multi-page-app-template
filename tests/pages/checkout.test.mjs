import test from 'node:test';
import assert from 'node:assert/strict';
import { loadPage, click, noLoad, fillCheckout } from '../helpers/dom.mjs';
import { addToCart, readCart, readOrders } from '../../assets/js/store.js';
import { flush } from '../helpers/dom.mjs';
import { init, validate, sendOrder } from '../../assets/js/pages/checkout.js';

// خدمة المتجر وهمية في الاختبارات: بترجّع ok من غير شبكة.
const apiOk = async () => ({ ok: true, json: async () => ({ ok: true, id: 'srv-1' }) });
const apiFail = async () => ({ ok: false, status: 500, json: async () => ({ ok: false, error: 'الخدمة واقعة' }) });

test('الدفع: سلة فاضية تعرض حالة فارغة', async () => {
  const { document, storage } = loadPage('checkout.html');
  const result = await init({ document, storage, load: noLoad });
  assert.equal(result.lines, 0);
  assert.equal(document.querySelector('#checkout-empty').hidden, false);
});

test('الدفع: يعرض ملخص العناصر والإجمالي', async () => {
  const { document, storage } = loadPage('checkout.html');
  addToCart(storage, 'p-01', 2);
  await init({ document, storage, load: noLoad });
  assert.equal(document.querySelectorAll('#checkout-items .cart-line').length, 1);
  assert.equal(document.querySelector('#sum-total').textContent, `${320 * 2 + 25}.00 ج.م`);
});

test('الدفع: يرفض الحقول الناقصة ويشرح السبب', async () => {
  const { dom, document, storage } = loadPage('checkout.html');
  addToCart(storage, 'p-01', 1);
  await init({ document, storage, load: noLoad });

  click(dom, document.querySelector('[data-action="placeOrder"]'));

  assert.equal(readOrders(storage).length, 0);
  assert.match(document.querySelector('#err-name').textContent, /اكتب الاسم/);
  assert.match(document.querySelector('#err-phone').textContent, /رقم الهاتف/);
  assert.equal(document.querySelector('[data-field="name"]').classList.contains('invalid'), true);
});

test('الدفع: يقبل البيانات الصحيحة وينشئ طلباً ويفرّغ السلة', async () => {
  const { dom, document, storage } = loadPage('checkout.html');
  addToCart(storage, 'p-01', 2);
  addToCart(storage, 'p-05', 1);
  const navigations = [];
  await init({ document, storage, load: noLoad, fetchImpl: apiOk, navigate: (url) => navigations.push(url) });

  fillCheckout(document);
  click(dom, document.querySelector('[data-action="placeOrder"]'));
  await flush();
  await flush();

  const orders = readOrders(storage);
  assert.equal(orders.length, 1);
  assert.equal(orders[0].items.length, 2);
  assert.equal(orders[0].payment, 'cod');
  assert.equal(orders[0].total, 320 * 2 + 720 + 25);
  assert.equal(readCart(storage).length, 0);
  assert.deepEqual(navigations, [`order-confirmation.html?order=${orders[0].id}`]);
});

test('الدفع: التحقق المباشر يمرر بيانات صحيحة', async () => {
  const { document, storage } = loadPage('checkout.html');
  addToCart(storage, 'p-01', 1);
  await init({ document, storage, load: noLoad });
  fillCheckout(document);
  assert.deepEqual(validate(document), {});
});

test('الدفع: لو إرسال الطلب للمتجر فشل مفيش طلب بيتسجل والسلة بتفضل', async () => {
  const { dom, document, storage } = loadPage('checkout.html');
  addToCart(storage, 'p-01', 2);
  const navigations = [];
  await init({ document, storage, load: noLoad, fetchImpl: apiFail, navigate: (url) => navigations.push(url) });

  fillCheckout(document);
  click(dom, document.querySelector('[data-action="placeOrder"]'));
  await flush();
  await flush();

  assert.equal(readOrders(storage).length, 0, 'مفيش طلب محفوظ محليًا');
  assert.equal(readCart(storage).length, 1, 'السلة زي ما هي');
  assert.deepEqual(navigations, [], 'مفيش تنقل لصفحة التأكيد');
  assert.match(document.querySelector('#toast').textContent, /مش متاحة|تعذر|الخدمة/);
});

test('الدفع: sendOrder بيبعت الأصناف والبيانات لخدمة المتجر', async () => {
  let captured = null;
  const api = async (url, options) => {
    captured = { url, body: String(options.body || '') };
    return { ok: true, json: async () => ({ ok: true, id: 'srv-9' }) };
  };
  const order = {
    id: 'ORD-1',
    createdAt: '2026-12-14T10:00:00.000Z',
    items: [{ id: 'p-01', name: 'قميص', price: 320, qty: 2 }],
    total: 665,
    payment: 'cod',
    account: '01000000001',
    address: { name: 'وائل', phone: '01000000001', city: 'كفر الشيخ', address: 'شارع ١', notes: '' },
  };
  const result = await sendOrder(order, { fetchImpl: api });
  assert.equal(result.ok, true);
  assert.equal(result.id, 'srv-9');
  assert.match(captured.body, /action=createOrder/);
  assert.match(captured.body, /customer_phone=01000000001/);
  assert.match(captured.body, /%D9%82%D9%85%D9%8A%D8%B5|قميص/);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import { loadPage, click, noLoad, fillCheckout } from '../helpers/dom.mjs';
import { addToCart, readCart, readOrders } from '../../assets/js/store.js';
import { init, validate } from '../../assets/js/pages/checkout.js';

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
  await init({ document, storage, load: noLoad, navigate: (url) => navigations.push(url) });

  fillCheckout(document);
  document.querySelector('input[name="payment"][value="card"]').checked = true;
  click(dom, document.querySelector('[data-action="placeOrder"]'));

  const orders = readOrders(storage);
  assert.equal(orders.length, 1);
  assert.equal(orders[0].items.length, 2);
  assert.equal(orders[0].payment, 'card');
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

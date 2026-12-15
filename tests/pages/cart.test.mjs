import test from 'node:test';
import assert from 'node:assert/strict';
import { loadPage, click, noLoad } from '../helpers/dom.mjs';
import { addToCart, readCart } from '../../assets/js/store.js';
import { init, totals } from '../../assets/js/pages/cart.js';
import { ITEMS } from '../../assets/js/data/items.js';

test('السلة: حالة فارغة عند عدم وجود عناصر', async () => {
  const { document, storage } = loadPage('cart.html');
  const lines = await init({ document, storage, load: noLoad });
  assert.equal(lines, 0);
  assert.equal(document.querySelector('#cart-empty').hidden, false);
  assert.match(document.querySelector('#cart-empty').textContent, /السلة فاضية/);
});

test('السلة: تعرض الأسطر والإجمالي مع التوصيل', async () => {
  const { document, storage } = loadPage('cart.html');
  addToCart(storage, 'p-01', 2);
  addToCart(storage, 'p-02', 1);
  const lines = await init({ document, storage, load: noLoad });

  assert.equal(lines, 2);
  assert.equal(document.querySelectorAll('#cart-lines .cart-line').length, 2);
  assert.equal(totals(storage).subtotal, 320 * 2 + 180);
  assert.equal(document.querySelector('#sum-total').textContent, `${320 * 2 + 180 + 25}.00 ج.م`);
});

test('السلة: زيادة وتقليل الكمية', async () => {
  const { dom, document, storage } = loadPage('cart.html');
  addToCart(storage, 'p-01', 1);
  await init({ document, storage, load: noLoad });

  click(dom, document.querySelector('#cart-lines [data-action="incLine"]'));
  assert.equal(readCart(storage)[0].qty, 2);
  click(dom, document.querySelector('#cart-lines [data-action="decLine"]'));
  assert.equal(readCart(storage)[0].qty, 1);
});

test('السلة: تفريغ السلة', async () => {
  const { dom, document, storage } = loadPage('cart.html');
  addToCart(storage, 'p-04', 1);
  await init({ document, storage, load: noLoad });
  click(dom, document.querySelector('[data-action="clearAll"]'));

  assert.equal(readCart(storage).length, 0);
  assert.equal(document.querySelector('#cart-empty').hidden, false);
});

test('السلة: صنف من غير سعر ما بيتكتبش 0.00 والتوصيل بيظهر', async () => {
  const { document, storage } = loadPage('cart.html');
  ITEMS.push({ id: 'x-noprice', name: 'صنف من غير سعر', category: 'clothes', price: 0, unit: 'كيلو' });
  try {
    addToCart(storage, 'x-noprice', 1);
    await init({ document, storage, load: noLoad });
    assert.match(document.querySelector('#cart-lines [data-field="price"]').textContent, /عند الطلب/);
    assert.equal(document.querySelector('#sum-subtotal').textContent, '0.00 ج.م');
    assert.equal(document.querySelector('#sum-delivery').textContent, '25.00 ج.م');
    assert.equal(document.querySelector('#sum-total').textContent, '25.00 ج.م');
    assert.match(document.querySelector('#unpriced-note').textContent, /بيتحدد عند تأكيد الطلب/);
  } finally {
    ITEMS.pop();
  }
});

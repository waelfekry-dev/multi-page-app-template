import test from 'node:test';
import assert from 'node:assert/strict';
import { loadPage, noLoad, click, serviceReply } from '../helpers/dom.mjs';
import { addToCart, readOrders, signIn, writeDelivery, writeSessionToken } from '../../assets/js/store.js';
import { applySheetData } from '../../assets/js/data/live.js';
import { init } from '../../assets/js/pages/visa.js';
import { chooseArea } from '../../assets/js/data/areas.js';

const CATS = [{ id: 'c-1', name: 'شرقي', icon: 'cake', a: '#fff', b: '#eee' }];

function seed() {
  applySheetData({
    categories: CATS,
    items: [{ id: 'p-1', name: 'تورتة', category: 'c-1', price: 100, photo: '', unit: 'قطعة', rating: 0, desc: '' }],
    offers: [], ads: [], settings: { delivery: 25 }, orders: [],
  });
}

function ready(storage) {
  signIn(storage, { phone: '01027478579', role: 'customer', name: 'وائل' });
  writeDelivery(storage, { name: 'وائل', phone: '01027478579', city: 'ميت الديبة', address: 'بجوار المستشفى' });
  chooseArea(storage, 'ميت الديبة');
  addToCart(storage, 'p-1', 1);
}

test('فيزا: بيعرض الفاتورة وطريقة الدفع وحقل رقم العملية', async () => {
  seed();
  const { document, storage } = loadPage('visa.html');
  ready(storage);
  const state = await init({ document, storage, load: noLoad, navigate: () => {} });
  assert.equal(state.method, 'visa');
  const box = document.querySelector('#pay').textContent;
  assert.match(box, /فيزا/);
  assert.match(box, /تورتة/);
  assert.ok(document.querySelector('#pay-receipt-number'), 'حقل رقم العملية');
});

test('فيزا: مفيش طلب من غير رقم عملية', async () => {
  seed();
  const { dom, document, storage } = loadPage('visa.html');
  ready(storage);
  await init({ document, storage, load: noLoad, navigate: () => {} });
  click(dom, document.querySelector('[data-action="confirmPay"]'));
  await new Promise((r) => setTimeout(r, 20));
  assert.equal(readOrders(storage).length, 0);
});

test('فيزا: الطلب بيكمّل برقم عملية وبيتحفظ مع الطلب', async () => {
  seed();
  const { dom, document, storage } = loadPage('visa.html');
  ready(storage);
  const nav = [];
  writeSessionToken(storage, 'tok-test-0123456789abcdef');
  await init({
    document, storage, load: noLoad, navigate: (u) => nav.push(u),
    fetchImpl: serviceReply({ ok: true, id: 'R-TEST', subtotal: 100, total: 125 }),
  });
  document.querySelector('#pay-receipt-number').value = '778899';
  click(dom, document.querySelector('[data-action="confirmPay"]'));
  await new Promise((r) => setTimeout(r, 120));
  const orders = readOrders(storage);
  assert.equal(orders.length, 1);
  assert.equal(orders[0].payment, 'visa');
  assert.equal(orders[0].transferNumber, '778899');
});

import test from 'node:test';
import assert from 'node:assert/strict';
import { loadPage, noLoad, click } from '../helpers/dom.mjs';
import { addToCart, readSession, signIn, writeDelivery } from '../../assets/js/store.js';
import { applySheetData } from '../../assets/js/data/live.js';
import { init, readChosenPayment, choosePayment, isAddressConfirmed, confirmAddress } from '../../assets/js/pages/checkout.js';

const CATS = [{ id: 'c-1', name: 'شرقي', icon: 'cake', a: '#fff', b: '#eee' }];

function seed() {
  applySheetData({
    categories: CATS,
    items: [{ id: 'p-1', name: 'تورتة', category: 'c-1', price: 100, photo: '', unit: 'قطعة', rating: 0, desc: '' }],
    offers: [], ads: [], settings: { delivery: 25 }, orders: [],
  });
}

test('الشيك أوت: الصفحة بتعرض عناصر الطلب والإجمالي', async () => {
  seed();
  const { document, storage } = loadPage('checkout.html');
  signIn(storage, { phone: '01027478579', role: 'customer', name: 'وائل' });
  writeDelivery(storage, { name: 'وائل', phone: '01027478579', city: 'ميت الديبة', address: 'بجوار المستشفى' });
  addToCart(storage, 'p-1', 2);
  await init({ document, storage, load: noLoad, navigate: () => {} });
  assert.match(document.querySelector('#checkout-items').textContent, /تورتة/);
  assert.equal(document.querySelector('#sum-subtotal').textContent, '200.00 ج.م');
  assert.equal(document.querySelector('#sum-total').textContent, '225.00 ج.م');
});

test('الشيك أوت: اختيار طريقة الدفع بيتحفظ وبيبان', async () => {
  seed();
  const { document, storage } = loadPage('checkout.html');
  signIn(storage, { phone: '01027478579', role: 'customer', name: 'وائل' });
  writeDelivery(storage, { name: 'وائل', phone: '01027478579', city: 'ميت الديبة', address: 'بجوار المستشفى' });
  addToCart(storage, 'p-1', 1);
  await init({ document, storage, load: noLoad, navigate: () => {}, search: '?method=instapay' });
  assert.equal(readChosenPayment(storage), 'instapay');
  assert.match(document.querySelector('#checkout-payment-label').textContent, /انستا باي/);
});

test('الشيك أوت: تأكيد العنوان بيرفض لو العنوان ناقص', () => {
  seed();
  const { storage } = loadPage('checkout.html');
  signIn(storage, { phone: '01027478579', role: 'customer', name: 'وائل' });
  assert.equal(confirmAddress(storage).ok, false);
  assert.equal(isAddressConfirmed(storage), false);
  writeDelivery(storage, { city: 'ميت الديبة', address: 'بجوار المستشفى' });
  assert.equal(confirmAddress(storage).ok, true);
  assert.equal(isAddressConfirmed(storage), true);
});

test('الشيك أوت: «الطلب عبر واتساب» بيفتح رسالة الطلب', async () => {
  seed();
  const { dom, document, storage } = loadPage('checkout.html');
  signIn(storage, { phone: '01027478579', role: 'customer', name: 'وائل' });
  writeDelivery(storage, { name: 'وائل', phone: '01027478579', city: 'ميت الديبة', address: 'بجوار المستشفى' });
  addToCart(storage, 'p-1', 1);
  const opened = [];
  await init({ document, storage, load: noLoad, navigate: () => {}, search: '?method=cod', openWindow: (url) => opened.push(url) });
  click(dom, document.querySelector('[data-action="confirmAddress"]'));
  click(dom, document.querySelector('[data-action="orderWhatsapp"]'));
  assert.equal(opened.length, 1);
  assert.match(opened[0], /^https:\/\/wa\.me\//);
  assert.match(decodeURIComponent(opened[0]), /طلبية جديدة/);
  assert.match(decodeURIComponent(opened[0]), /الاسم: وائل/);
});

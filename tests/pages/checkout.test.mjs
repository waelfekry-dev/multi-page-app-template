import test from 'node:test';
import assert from 'node:assert/strict';
import { loadPage, noLoad, click } from '../helpers/dom.mjs';
import { addToCart, readSession, signIn, writeDelivery } from '../../assets/js/store.js';
import { applySheetData } from '../../assets/js/data/live.js';
import { init, readChosenPayment, choosePayment, isAddressConfirmed, confirmAddress } from '../../assets/js/pages/checkout.js';
import { chooseArea } from '../../assets/js/data/areas.js';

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
  chooseArea(storage, 'ميت الديبة');
  addToCart(storage, 'p-1', 2);
  await init({ document, storage, load: noLoad, navigate: () => {} });
  assert.match(document.querySelector('#checkout-items').textContent, /تورتة/);
  assert.equal(document.querySelector('#sum-subtotal').textContent, '٢٠٠ ج.م');
  assert.equal(document.querySelector('#sum-total').textContent, '٢٢٥ ج.م');
});

test('الشيك أوت: اختيار طريقة الدفع بيتحفظ وبيبان', async () => {
  seed();
  const { document, storage } = loadPage('checkout.html');
  signIn(storage, { phone: '01027478579', role: 'customer', name: 'وائل' });
  writeDelivery(storage, { name: 'وائل', phone: '01027478579', city: 'ميت الديبة', address: 'بجوار المستشفى' });
  chooseArea(storage, 'ميت الديبة');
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
  chooseArea(storage, 'ميت الديبة');
  assert.equal(confirmAddress(storage).ok, true);
  assert.equal(isAddressConfirmed(storage), true);
});

test('الشيك أوت: زراير الطلب بقت صفحات مستقلة بلينك خاص', async () => {
  seed();
  const { document, storage } = loadPage('checkout.html');
  signIn(storage, { phone: '01027478579', role: 'customer', name: 'وائل' });
  writeDelivery(storage, { name: 'وائل', phone: '01027478579', city: 'ميت الديبة', address: 'بجوار المستشفى' });
  chooseArea(storage, 'ميت الديبة');
  addToCart(storage, 'p-1', 1);
  await init({ document, storage, load: noLoad, navigate: () => {}, search: '?method=cod' });
  const hrefs = [...document.querySelectorAll('main a[href]')].map((a) => a.getAttribute('href'));
  assert.ok(hrefs.includes('place-order.html'), 'الطلب على متجر المحل صفحة لوحده');
  assert.ok(hrefs.includes('order-whatsapp.html'), 'الطلب عبر واتساب صفحة لوحده');
});

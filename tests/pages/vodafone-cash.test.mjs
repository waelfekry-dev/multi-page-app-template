import test from 'node:test';
import assert from 'node:assert/strict';
import { loadPage, noLoad, click } from '../helpers/dom.mjs';
import { addToCart, readOrders, signIn, writeDelivery } from '../../assets/js/store.js';
import { applySheetData } from '../../assets/js/data/live.js';
import { init } from '../../assets/js/pages/vodafone-cash.js';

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
  addToCart(storage, 'p-1', 1);
}

test('فودافون كاش: بيعرض الفاتورة والعنوان وحقل الرقم وصورة التحويل', async () => {
  seed();
  const { document, storage } = loadPage('vodafone-cash.html');
  ready(storage);
  const state = await init({ document, storage, load: noLoad, navigate: () => {} });
  assert.equal(state.method, 'vodafone');
  const box = document.querySelector('#pay').textContent;
  assert.match(box, /فودافون كاش/);
  assert.match(box, /تورتة/);
  assert.match(box, /125\.00/);
  assert.match(box, /ميت الديبة/);
  assert.ok(document.querySelector('#pay-number'), 'حقل رقم التحويل');
  assert.ok(document.querySelector('#pay-receipt'), 'حقل صورة التحويل');
  assert.match(document.querySelector('#pay-receipt').closest('.field').textContent, /صورة التحويل/);
});

test('فودافون كاش: مفيش طلب من غير رقم تحويل صح', async () => {
  seed();
  const { dom, document, storage } = loadPage('vodafone-cash.html');
  ready(storage);
  await init({ document, storage, load: noLoad, navigate: () => {} });
  click(dom, document.querySelector('[data-action="confirmPay"]'));
  await new Promise((r) => setTimeout(r, 20));
  assert.match(document.querySelector('#pay-err').textContent, /رقم المحفظة/);
  assert.equal(readOrders(storage).length, 0);
});

test('فودافون كاش: مفيش طلب من غير صورة إيصال', async () => {
  seed();
  const { dom, document, storage } = loadPage('vodafone-cash.html');
  ready(storage);
  await init({ document, storage, load: noLoad, navigate: () => {} });
  document.querySelector('#pay-number').value = '01098765432';
  click(dom, document.querySelector('[data-action="confirmPay"]'));
  await new Promise((r) => setTimeout(r, 20));
  assert.match(document.querySelector('#pay-err').textContent, /فاتورة التحويل/);
  assert.equal(readOrders(storage).length, 0);
});

test('فودافون كاش: مش مسجل دخول = بوابة تسجيل الدخول', async () => {
  seed();
  const { document, storage } = loadPage('vodafone-cash.html');
  addToCart(storage, 'p-1', 1);
  const state = await init({ document, storage, load: noLoad, navigate: () => {} });
  assert.equal(state, null);
  assert.equal(document.querySelector('#pay-gate').hidden, false);
});

test('فودافون كاش: رفع الإيصال زرار عربي والحقل الإنجليزي مخفي', async () => {
  seed();
  const { document, storage } = loadPage('vodafone-cash.html');
  ready(storage);
  await init({ document, storage, load: noLoad, navigate: () => {} });
  const field = document.querySelector('#pay-receipt').closest('.field');
  const button = field.querySelector('label.btn[for="pay-receipt"]');
  assert.ok(button, 'زرار رفع الإيصال موجود');
  assert.match(button.textContent, /ارفع صورة التحويل/);
  assert.match(field.textContent, /مفيش صورة مختارة/);
  // الحقل الأصلي لازم يبقى مخفي عشان مايظهرش "Choose File / No file chosen" بالإنجليزي.
  assert.match(document.querySelector('#pay-receipt').className, /file-input/);
});

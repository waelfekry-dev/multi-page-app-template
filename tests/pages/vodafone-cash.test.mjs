import test from 'node:test';
import assert from 'node:assert/strict';
import { loadPage, noLoad, click, serviceReply } from '../helpers/dom.mjs';
import { addToCart, readOrders, signIn, writeDelivery, writeSessionToken } from '../../assets/js/store.js';
import { applySheetData } from '../../assets/js/data/live.js';
import { init } from '../../assets/js/pages/vodafone-cash.js';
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

test('فودافون كاش: بيعرض الفاتورة والعنوان وحقل الرقم وصورة التحويل', async () => {
  seed();
  const { document, storage } = loadPage('vodafone-cash.html');
  ready(storage);
  const state = await init({ document, storage, load: noLoad, navigate: () => {} });
  assert.equal(state.method, 'vodafone');
  const box = document.querySelector('#pay').textContent;
  assert.match(box, /فودافون كاش/);
  assert.match(box, /تورتة/);
  assert.match(box, /١٢٥/);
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
  assert.match(document.querySelector('#pay-number-err').textContent, /رقم المحفظة/);
  assert.equal(readOrders(storage).length, 0);
});

test('فودافون كاش: الطلب بيكمّل من غير صورة إيصال (الصورة اختيارية)', async () => {
  seed();
  const { dom, document, storage } = loadPage('vodafone-cash.html');
  ready(storage);
  const nav = [];
  writeSessionToken(storage, 'tok-test-0123456789abcdef');
  await init({
    document, storage, load: noLoad, navigate: (u) => nav.push(u),
    fetchImpl: serviceReply({ ok: true, id: 'R-TEST', subtotal: 100, total: 125 }),
  });
  document.querySelector('#pay-number').value = '01098765432';
  // رقم التحويل بقى إجباري للمحافظ، والصورة لسه اختيارية.
  document.querySelector('#pay-receipt-number').value = '123456789';
  click(dom, document.querySelector('[data-action="confirmPay"]'));
  await new Promise((r) => setTimeout(r, 30));
  assert.equal(document.querySelector('#pay-err').textContent.trim(), '', 'مفيش رسالة خطأ عن الصورة');
  assert.equal(readOrders(storage).length, 1, 'الطلب اتسجل');
  assert.match(nav[0] || '', /order-confirmation/);
});

test('فودافون كاش: مش مسجل دخول = بوابة تسجيل الدخول', async () => {
  seed();
  const { document, storage } = loadPage('vodafone-cash.html');
  addToCart(storage, 'p-1', 1);
  const state = await init({ document, storage, load: noLoad, navigate: () => {} });
  assert.equal(state, null);
  assert.equal(document.querySelector('#pay-gate').hidden, false);
});

test('فودافون كاش: رفع الإيصال زرار حقيقي بيفتح حقل الملف نفسه', async () => {
  seed();
  const { dom, document, storage } = loadPage('vodafone-cash.html');
  ready(storage);
  await init({ document, storage, load: noLoad, navigate: () => {} });
  const field = document.querySelector('#pay-receipt').closest('.field');
  const button = field.querySelector('button[data-action="pickReceipt"]');
  assert.ok(button, 'زرار رفع الإيصال زرار حقيقي مش label');
  assert.match(button.textContent, /ارفع صورة التحويل/);
  assert.match(field.textContent, /مفيش صورة مختارة/);
  // الحقل الأصلي لازم يبقى مخفي عشان مايظهرش "Choose File / No file chosen" بالإنجليزي.
  assert.match(document.querySelector('#pay-receipt').className, /file-input/);
  // الضغط بينادي input.click() — ده اللي بيفتح المعرض في ويب فيو أندرويد.
  const input = document.querySelector('#pay-receipt');
  let clicked = 0;
  input.click = () => { clicked += 1; };
  click(dom, button);
  assert.equal(clicked, 1, 'input.click() اتنادى');
});

test('فودافون كاش: اختيار صورة بيعرض اسمها ومعاينتها', async () => {
  seed();
  const { document, storage } = loadPage('vodafone-cash.html');
  ready(storage);
  await init({ document, storage, load: noLoad, navigate: () => {} });
  const input = document.querySelector('#pay-receipt');
  const file = new document.defaultView.File(['x'], 'تحويل.jpg', { type: 'image/jpeg' });
  Object.defineProperty(input, 'files', { value: [file], configurable: true });
  input.dispatchEvent(new document.defaultView.Event('change', { bubbles: true }));
  assert.match(document.querySelector('#pay-receipt-name').textContent, /تحويل\.jpg/);
});

test('فودافون كاش: رقم التحويل بييجي من إعدادات المتجر وينعرض كبير مع زرار نسخ', async () => {
  applySheetData({
    categories: CATS,
    items: [{ id: 'p-1', name: 'تورتة', category: 'c-1', price: 100, photo: '', unit: 'قطعة', rating: 0, desc: '' }],
    offers: [], ads: [], settings: { delivery_fee: 25, vodafone_cash_number: '01098765432' }, orders: [],
  });
  const { dom, document, storage } = loadPage('vodafone-cash.html');
  ready(storage);
  await init({ document, storage, load: noLoad, navigate: () => {} });
  assert.equal(document.querySelector('#pay-target').textContent.trim(), '01098765432');
  assert.ok(document.querySelector('[data-action="copyNumber"]'), 'زرار نسخ الرقم موجود');
  // jsdom ماعندهاش clipboard: بنحاكي أمر النسخ القديم عشان نتأكد إن الزرار بينفّذ.
  document.execCommand = () => true;
  click(dom, document.querySelector('[data-action="copyNumber"]'));
  assert.equal(document.querySelector('#pay-copy-hint').hidden, false, 'رسالة النسخ ظهرت');
});

test('فودافون كاش: من غير رقم مسجل بيقولها بلطف وبيوصل للمحل', async () => {
  applySheetData({
    categories: CATS,
    items: [{ id: 'p-1', name: 'تورتة', category: 'c-1', price: 100, photo: '', unit: 'قطعة', rating: 0, desc: '' }],
    offers: [], ads: [], settings: { delivery_fee: 25 }, orders: [],
  });
  const { document, storage } = loadPage('vodafone-cash.html');
  ready(storage);
  await init({ document, storage, load: noLoad, navigate: () => {} });
  assert.equal(document.querySelector('#pay-target'), null, 'مفيش رقم');
  assert.match(document.querySelector('#pay').textContent, /الرقم مش متسجل عند المحل دلوقتي/);
  assert.match(document.querySelector('#pay').textContent, /كلّم المحل/);
  assert.match(document.querySelector('#pay a[rel="noopener"]').getAttribute('href'), /wa\.me/);
});

test('فودافون كاش: اختيار صورة بيقول «جاهزة» وفيه بديل واتساب لو الزرار مش بيفتح', async () => {
  seed();
  const { document, storage } = loadPage('vodafone-cash.html');
  ready(storage);
  await init({ document, storage, load: noLoad, navigate: () => {} });
  const input = document.querySelector('#pay-receipt');
  const file = new document.defaultView.File(['x'], 'تحويل.jpg', { type: 'image/jpeg' });
  Object.defineProperty(input, 'files', { value: [file], configurable: true });
  input.dispatchEvent(new document.defaultView.Event('change', { bubbles: true }));
  await new Promise((r) => setTimeout(r, 30));
  const state = document.querySelector('#pay-receipt-state');
  assert.equal(state.hidden, false, 'فيه رسالة حالة');
  assert.match(state.textContent, /الصورة جاهزة|جاري تجهيز/);
  const alt = document.querySelector('#pay-receipt-alt');
  assert.ok(alt, 'فيه لينك بديل لواتساب المحل');
  assert.match(alt.getAttribute('href'), /wa\.me/);
});

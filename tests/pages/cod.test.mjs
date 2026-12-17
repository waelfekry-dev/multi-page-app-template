import test from 'node:test';
import assert from 'node:assert/strict';
import { loadPage, noLoad, click, serviceReply } from '../helpers/dom.mjs';
import { addToCart, readOrders, signIn, writeDelivery, writeSessionToken } from '../../assets/js/store.js';
import { applySheetData } from '../../assets/js/data/live.js';
import { init } from '../../assets/js/pages/cod.js';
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

test('الدفع عند الاستلام: بيعرض الفاتورة وزرار تأكيد الدفع بدون إيصال', async () => {
  seed();
  const doneUrls = [];
  const { dom, document, storage } = loadPage('cod.html');
  ready(storage);
  writeSessionToken(storage, 'tok-test-0123456789abcdef');
  const state = await init({
    document, storage, load: noLoad, navigate: (u) => doneUrls.push(u),
    fetchImpl: serviceReply({ ok: true, id: 'R-TEST', subtotal: 100, total: 125 }),
  });
  assert.equal(state.method, 'cod');
  const box = document.querySelector('#pay').textContent;
  assert.match(box, /الدفع عند الاستلام/);
  assert.match(box, /تورتة/);
  assert.match(box, /١٢٥/);
  assert.equal(document.querySelector('#pay-receipt'), null, 'مفيش رفع إيصال في الدفع عند الاستلام');
  click(dom, document.querySelector('[data-action="confirmPay"]'));
  await new Promise((r) => setTimeout(r, 30));
  assert.equal(readOrders(storage).length, 1, 'الطلب اتسجل');
  assert.equal(readOrders(storage)[0].payment, 'cod');
  // بعد الدفع بيظهر تأكيد الطلب برقمه، ومنه يدخل على الطلب أو طلباتي.
  assert.match(doneUrls[0], /^order-confirmation\.html\?order=/, 'بينتهي في تأكيد الطلب');
});

test('الدفع عند الاستلام: صنف من غير سعر ما بيتحولش لطلب من غير موافقة', async () => {
  applySheetData({
    categories: CATS,
    items: [{ id: 'p-1', name: 'تورتة', category: 'c-1', price: null, photo: '', unit: 'قطعة', rating: 0, desc: '' }],
    offers: [], ads: [], settings: { delivery: 25 }, orders: [],
  });
  const doneUrls = [];
  const { dom, document, storage } = loadPage('cod.html');
  ready(storage);
  await init({ document, storage, load: noLoad, navigate: (u) => doneUrls.push(u) });
  click(dom, document.querySelector('[data-action="confirmPay"]'));
  await new Promise((r) => setTimeout(r, 30));
  assert.equal(readOrders(storage).length, 0, 'مفيش طلب بإجمالي ٠ من غير موافقة');
  assert.deepEqual(doneUrls, []);
  assert.match(document.querySelector('#toast').textContent, /سعرها لسه ما اتحددش/);
});

test('الدفع عند الاستلام: سبب الفشل بيفضل مكتوب تحت الزرار', async () => {
  seed();
  const { dom, document, storage } = loadPage('cod.html');
  ready(storage);
  // بنخلي الخدمة ترفض الطلب عشان نشوف الرسالة.
  await init({ document, storage, load: noLoad, navigate: () => {}, fetchImpl: serviceReply({ ok: false, error: 'الخدمة رفضت الطلب' }) });
  storage.setItem('demo-app:token', 't'.repeat(64));
  click(dom, document.querySelector('[data-action="confirmPay"]'));
  await new Promise((r) => setTimeout(r, 60));
  assert.match(document.querySelector('#pay-err').textContent, /الخدمة رفضت الطلب|الطلب/);
  assert.equal(readOrders(storage).length, 0);
});

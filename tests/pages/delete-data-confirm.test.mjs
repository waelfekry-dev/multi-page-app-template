import test from 'node:test';
import assert from 'node:assert/strict';
import { loadPage, click } from '../helpers/dom.mjs';
import { addUser, addToCart, readCart, readSession, signIn } from '../../assets/js/store.js';
import { init } from '../../assets/js/pages/delete-data-confirm.js';

const setup = async () => {
  const page = loadPage('delete-data-confirm.html');
  await addUser(page.storage, { phone: '01000000009', name: 'عميل', password: '12345678' });
  signIn(page.storage, { phone: '01000000009', name: 'عميل' });
  addToCart(page.storage, 'p-01', 1);
  return page;
};

test('تأكيد حذف البيانات: الحذف بيحصل هنا بس وبعد تأكيد', async () => {
  const { dom, document, storage } = await setup();
  await init({ document, storage });
  assert.notEqual(readSession(storage), null, 'مفيش حذف قبل الضغط');
  click(dom, document.querySelector('[data-action="confirmDelete"]'));
  assert.equal(readSession(storage), null);
  assert.deepEqual(readCart(storage), []);
  assert.equal(document.querySelector('#dd-done').hidden, false);
  assert.equal(document.querySelector('#dd-wrap').hidden, true);
});

test('تأكيد حذف البيانات: فيه طريق رجوع للصفحة اللي قبلها', async () => {
  const { document, storage } = await setup();
  await init({ document, storage });
  const cancel = document.querySelector('#dd-wrap a[href="delete-data.html"]');
  assert.ok(cancel, 'زرار الإلغاء بيرجع لصفحة حذف البيانات');
});

test('حذف البيانات: لو فيه طلب جاري بيظهر تحذير وبيطلب تأكيد تاني', async () => {
  const { JSDOM } = await import('jsdom');
  const { readFile } = await import('node:fs/promises');
  const { writeOrders, signIn } = await import('../../assets/js/store.js');
  const html = await readFile(new URL('../../delete-data-confirm.html', import.meta.url), 'utf8');
  const dom = new JSDOM(html, { url: 'https://example.test/delete-data-confirm.html' });
  const doc = dom.window.document;
  const store = new Map();
  const storage = {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(k, String(v)),
    removeItem: (k) => store.delete(k),
  };
  signIn(storage, { phone: '01012345678', role: 'customer', name: 'اختبار' });
  writeOrders(storage, [{ id: 'R-ACTIVE1', status: 'out', total: 100, lines: [] }]);
  const { init } = await import('../../assets/js/pages/delete-data-confirm.js');
  await init({ document: doc, storage });
  const box = doc.querySelector('#dd-active');
  assert.equal(box.hidden, false, 'التحذير ظهر');
  assert.match(doc.querySelector('#dd-active').textContent, /R-ACTIVE1/, 'رقم الطلب مذكور');
  assert.match(doc.querySelector('#dd-active-text').textContent, /عندك طلب واحد لسه شغّال/, 'عربي سليم');
  assert.equal(doc.querySelector('#dd-active-codes').getAttribute('dir'), 'ltr', 'أكواد الطلبات باتجاه لاتيني');
  assert.match(doc.querySelector('#dd-active-text').textContent, /مش بيلغي الطلب/);
  const button = doc.querySelector('[data-action="confirmDelete"]');
  button.click();
  assert.equal(doc.querySelector('#dd-wrap').hidden, false, 'أول دوسة مش بتحذف');
  assert.equal(button.dataset.ack, '1', 'بيطلب تأكيد تاني');
  assert.match(button.textContent, /أنا فاهم/);
  button.click();
  assert.equal(doc.querySelector('#dd-wrap').hidden, true, 'تاني دوسة بتحذف');
  assert.equal(doc.querySelector('#dd-done').hidden, false);
});

test('حذف البيانات: من غير طلبات جارية مفيش تحذير', async () => {
  const { JSDOM } = await import('jsdom');
  const { readFile } = await import('node:fs/promises');
  const html = await readFile(new URL('../../delete-data-confirm.html', import.meta.url), 'utf8');
  const dom = new JSDOM(html, { url: 'https://example.test/delete-data-confirm.html' });
  const store = new Map();
  const storage = {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(k, String(v)),
    removeItem: (k) => store.delete(k),
  };
  const { init } = await import('../../assets/js/pages/delete-data-confirm.js');
  await init({ document: dom.window.document, storage });
  assert.equal(dom.window.document.querySelector('#dd-active').hidden, true);
  const button = dom.window.document.querySelector('[data-action="confirmDelete"]');
  button.click();
  assert.equal(dom.window.document.querySelector('#dd-done').hidden, false, 'دوسة واحدة بتحذف');
});

test('شاشة حذف البيانات: بتقول بالظبط اللي بيتحذف واللي بيفضل', async () => {
  const { JSDOM } = await import('jsdom');
  const { readFile } = await import('node:fs/promises');
  const html = await readFile(new URL('../../delete-data-confirm.html', import.meta.url), 'utf8');
  const dom = new JSDOM(html, { url: 'https://example.test/delete-data-confirm.html' });
  const text = dom.window.document.querySelector('#dd-wrap').textContent;
  assert.match(text, /هيتشال من جهازك/);
  assert.match(text, /السلة/);
  assert.match(text, /بيفضل زي ما هو/);
  assert.match(text, /السيرفر/, 'بيوضّح إن الحساب على السيرفر بيفضل');
  assert.match(text, /طلباتك القديمة/, 'بيوضّح إن الطلبات القديمة بتفضل');
  assert.ok(dom.window.document.querySelector('a[href="feedback.html"]'), 'فيه طريق لطلب حذف الحساب من السيرفر');
});

test('شاشة حذف البيانات: طلبتين بصيغة عربية صح', async () => {
  const { JSDOM } = await import('jsdom');
  const { readFile } = await import('node:fs/promises');
  const { writeOrders } = await import('../../assets/js/store.js');
  const html = await readFile(new URL('../../delete-data-confirm.html', import.meta.url), 'utf8');
  const dom = new JSDOM(html, { url: 'https://example.test/delete-data-confirm.html' });
  const store = new Map();
  const storage = {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(k, String(v)),
    removeItem: (k) => store.delete(k),
  };
  writeOrders(storage, [
    { id: 'R-A', status: 'new', total: 10, lines: [] },
    { id: 'R-B', status: 'confirmed', total: 20, lines: [] },
  ]);
  const { init } = await import('../../assets/js/pages/delete-data-confirm.js');
  await init({ document: dom.window.document, storage });
  const text = dom.window.document.querySelector('#dd-active-text').textContent;
  assert.match(text, /عندك طلبتين لسه شغّالين/);
  assert.match(dom.window.document.querySelector('#dd-active-codes').textContent, /R-A · R-B/);
});

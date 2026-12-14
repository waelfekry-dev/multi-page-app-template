import test from 'node:test';
import assert from 'node:assert/strict';
import { loadPage, click, noLoad, flush } from '../helpers/dom.mjs';
import { addUser, addToCart, readCart, readSession, signIn } from '../../assets/js/store.js';
import { init } from '../../assets/js/pages/delete-data.js';

const setup = () => {
  const page = loadPage('delete-data.html');
  addUser(page.storage, { phone: '01000000009', name: 'عميل', password: '1234' });
  signIn(page.storage, { phone: '01000000009', name: 'عميل' });
  addToCart(page.storage, 'p-01', 1);
  return page;
};

test('حذف البيانات: محتاج تأكيد قبل التنفيذ', async () => {
  const { dom, document, storage } = setup();
  await init({ document, storage, navigate: () => {} });
  click(dom, document.querySelector('[data-action="askDelete"]'));
  await flush();
  assert.equal(document.querySelector('#confirm-delete').hidden, false, 'التأكيد ظهر');
  assert.equal(readSession(storage) === null, false, 'لسه محصلش حذف');
  click(dom, document.querySelector('[data-action="cancelDelete"]'));
  await flush();
  assert.equal(document.querySelector('#confirm-delete').hidden, true, 'التأكيد اتقفل');
});

test('حذف البيانات: التأكيد بيمسح الحساب والجلسة والسلة', async () => {
  const { dom, document, storage } = setup();
  let went = '';
  await init({ document, storage, navigate: (url) => { went = url; } });
  click(dom, document.querySelector('[data-action="askDelete"]'));
  await flush();
  click(dom, document.querySelector('[data-action="confirmDelete"]'));
  await flush();
  assert.equal(readSession(storage), null);
  assert.deepEqual(readCart(storage), []);
  assert.equal(went, 'index.html');
});

test('مسح ذاكرة التخزين المؤقت: بيطلب تأكيد وينفذ', async () => {
  const { dom, document, storage } = setup();
  await init({ document, storage, navigate: () => {} });
  click(dom, document.querySelector('[data-action="askCache"]'));
  await flush();
  assert.equal(document.querySelector('#confirm-cache').hidden, false);
  click(dom, document.querySelector('[data-action="confirmCache"]'));
  await flush();
  assert.match(document.querySelector('#toast').textContent, /ذاكرة التخزين المؤقت/);
  assert.equal(readSession(storage) === null, false, 'مسح الكاش مش بيمسح الحساب');
});

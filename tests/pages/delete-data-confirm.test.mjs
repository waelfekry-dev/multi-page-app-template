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

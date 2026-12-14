import test from 'node:test';
import assert from 'node:assert/strict';
import { loadPage, noLoad } from '../helpers/dom.mjs';
import { addUser, signIn, verifyLogin } from '../../assets/js/store.js';
import { init, savePassword } from '../../assets/js/pages/change-password.js';

const setup = () => {
  const page = loadPage('change-password.html');
  addUser(page.storage, { phone: '01000000009', name: 'عميل', password: '1234' });
  signIn(page.storage, { phone: '01000000009', name: 'عميل' });
  return page;
};

test('تغيير كلمة السر: بيشتغل بالجديدة ويرفض القديمة', async () => {
  const { document, storage } = setup();
  await init({ document, storage, load: noLoad, fetchImpl: null, navigate: () => {} });
  document.querySelector('#f-current').value = '1234';
  document.querySelector('#f-next').value = '7788';
  document.querySelector('#f-confirm').value = '7788';
  const result = await savePassword({ document, storage, fetchImpl: null, navigate: () => {} });
  assert.equal(result.ok, true);
  assert.equal(verifyLogin(storage, '01000000009', '7788').ok, true);
  assert.equal(verifyLogin(storage, '01000000009', '1234').ok, false);
});

test('تغيير كلمة السر: كلمة حالية غلط بتظهر رسالة عربية', async () => {
  const { document, storage } = setup();
  await init({ document, storage, load: noLoad, fetchImpl: null, navigate: () => {} });
  document.querySelector('#f-current').value = '0000';
  document.querySelector('#f-next').value = '7788';
  document.querySelector('#f-confirm').value = '7788';
  const result = await savePassword({ document, storage, fetchImpl: null, navigate: () => {} });
  assert.equal(result.ok, false);
  assert.match(document.querySelector('#err-next').textContent, /الحالية غير صحيحة/);
  assert.equal(verifyLogin(storage, '01000000009', '1234').ok, true);
});

test('تغيير كلمة السر: التأكيد الغلط بيتمنع', async () => {
  const { document, storage } = setup();
  await init({ document, storage, load: noLoad, fetchImpl: null, navigate: () => {} });
  document.querySelector('#f-current').value = '1234';
  document.querySelector('#f-next').value = '7788';
  document.querySelector('#f-confirm').value = '7799';
  const result = await savePassword({ document, storage, fetchImpl: null, navigate: () => {} });
  assert.equal(result.ok, false);
  assert.match(document.querySelector('#err-next').textContent, /التأكيد/);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import { loadPage, noLoad } from '../helpers/dom.mjs';
import { addUser, signIn, verifyLogin } from '../../assets/js/store.js';
import { init, savePassword } from '../../assets/js/pages/change-password.js';

const setup = async () => {
  const page = loadPage('change-password.html');
  await addUser(page.storage, { phone: '01000000009', name: 'عميل', password: '12345678' });
  signIn(page.storage, { phone: '01000000009', name: 'عميل' });
  return page;
};

test('تغيير كلمة السر: بيشتغل بالجديدة ويرفض القديمة', async () => {
  const { document, storage } = await setup();
  await init({ document, storage, load: noLoad, fetchImpl: null, navigate: () => {} });
  document.querySelector('#f-current').value = '12345678';
  document.querySelector('#f-next').value = '77887788';
  document.querySelector('#f-confirm').value = '77887788';
  const result = await savePassword({ document, storage, fetchImpl: null, navigate: () => {} });
  assert.equal(result.ok, true);
  assert.equal((await verifyLogin(storage, '01000000009', '77887788')).ok, true);
  assert.equal((await verifyLogin(storage, '01000000009', '12345678')).ok, false);
});

test('تغيير كلمة السر: كلمة حالية غلط بتظهر رسالة عربية', async () => {
  const { document, storage } = await setup();
  await init({ document, storage, load: noLoad, fetchImpl: null, navigate: () => {} });
  document.querySelector('#f-current').value = '0000';
  document.querySelector('#f-next').value = '77887788';
  document.querySelector('#f-confirm').value = '77887788';
  const result = await savePassword({ document, storage, fetchImpl: null, navigate: () => {} });
  assert.equal(result.ok, false);
  assert.match(document.querySelector('#err-next').textContent, /الحالية غير صحيحة/);
  assert.equal((await verifyLogin(storage, '01000000009', '12345678')).ok, true);
});

test('تغيير كلمة السر: التأكيد الغلط بيتمنع', async () => {
  const { document, storage } = await setup();
  await init({ document, storage, load: noLoad, fetchImpl: null, navigate: () => {} });
  document.querySelector('#f-current').value = '12345678';
  document.querySelector('#f-next').value = '77887788';
  document.querySelector('#f-confirm').value = '77889999';
  const result = await savePassword({ document, storage, fetchImpl: null, navigate: () => {} });
  assert.equal(result.ok, false);
  assert.match(document.querySelector('#err-next').textContent, /التأكيد/);
});

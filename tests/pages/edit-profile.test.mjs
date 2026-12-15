import test from 'node:test';
import assert from 'node:assert/strict';
import { loadPage, noLoad } from '../helpers/dom.mjs';
import { addUser, readSession, signIn, verifyLogin } from '../../assets/js/store.js';
import { init, saveProfile } from '../../assets/js/pages/edit-profile.js';

const setup = async () => {
  const page = loadPage('edit-profile.html');
  await addUser(page.storage, { phone: '01000000009', name: 'قديم', password: '12345678' });
  signIn(page.storage, { phone: '01000000009', name: 'قديم' });
  return page;
};

test('تعديل البيانات: بيعرض الاسم والرقم الحاليين', async () => {
  const { document, storage } = await setup();
  await init({ document, storage, load: noLoad, navigate: () => {} });
  assert.equal(document.querySelector('#f-name').value, 'قديم');
  assert.equal(document.querySelector('#f-phone').value, '01000000009');
});

test('تعديل البيانات: بيحفظ الاسم والرقم الجديد ويفضل بنفس كلمة السر', async () => {
  const { document, storage } = await setup();
  await init({ document, storage, load: noLoad, navigate: () => {} });
  document.querySelector('#f-name').value = 'وائل';
  document.querySelector('#f-phone').value = '01000000007';
  const result = saveProfile({ document, storage, navigate: () => {} });
  assert.equal(result.ok, true);
  assert.equal(readSession(storage).phone, '01000000007');
  assert.equal(readSession(storage).name, 'وائل');
  assert.equal((await verifyLogin(storage, '01000000007', '12345678')).ok, true);
});

test('تعديل البيانات: بيرفض رقم غلط وبيظهر رسالة عربية', async () => {
  const { document, storage } = await setup();
  await init({ document, storage, load: noLoad, navigate: () => {} });
  document.querySelector('#f-phone').value = '123';
  const result = saveProfile({ document, storage, navigate: () => {} });
  assert.equal(result.ok, false);
  assert.match(document.querySelector('#err-phone').textContent, /غير صحيح/);
  assert.equal(readSession(storage).phone, '01000000009');
});

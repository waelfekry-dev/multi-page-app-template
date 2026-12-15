import test from 'node:test';
import assert from 'node:assert/strict';
import { loadPage, click, noLoad, flush } from '../helpers/dom.mjs';
import { readUsers, readSession, verifyLogin } from '../../assets/js/store.js';
import { init, submitSignup } from '../../assets/js/pages/signup.js';

function fill(doc, values) {
  doc.querySelector('#s-name').value = values.name;
  doc.querySelector('#s-phone').value = values.phone;
  doc.querySelector('#s-password').value = values.password;
  doc.querySelector('#s-confirm').value = values.confirm;
}

test('إنشاء حساب: رقم غير مصري مرفوض برسالة عربية', async () => {
  const { document, storage } = loadPage('signup.html');
  await init({ document, storage, load: noLoad, fetchImpl: null });
  fill(document, { name: 'وائل', phone: '0501234567', password: '12345678', confirm: '12345678' });
  const result = await submitSignup({ document, storage, navigate: () => {}, fetchImpl: null });
  assert.equal(result.ok, false);
  assert.match(document.querySelector('#err-phone').textContent, /11 رقماً/);
});

test('إنشاء حساب: تأكيد كلمة السر لا يطابق', async () => {
  const { document, storage } = loadPage('signup.html');
  await init({ document, storage, load: noLoad, fetchImpl: null });
  fill(document, { name: 'وائل', phone: '01012345678', password: '12345678', confirm: '99999999' });
  const result = await submitSignup({ document, storage, navigate: () => {}, fetchImpl: null });
  assert.equal(result.ok, false);
  assert.match(document.querySelector('#err-confirm').textContent, /لا يطابق/);
});

test('إنشاء حساب: ينشئ الحساب ويدخل به ويمنع تكرار الرقم', async () => {
  const { document, storage } = loadPage('signup.html');
  await init({ document, storage, load: noLoad, fetchImpl: null });
  let target = '';
  fill(document, { name: 'منى', phone: '01112345678', password: '55667788', confirm: '55667788' });
  const first = await submitSignup({ document, storage, navigate: (url) => { target = url; }, fetchImpl: null });
  assert.equal(first.ok, true);
  assert.equal(target, 'account.html');
  assert.equal(readSession(storage).phone, '01112345678');
  assert.ok(readUsers(storage).some((user) => user.phone === '01112345678'));
  assert.equal((await verifyLogin(storage, '01112345678', '55667788')).ok, true);

  const again = loadPage('signup.html');
  await init({ document: again.document, storage, load: noLoad });
  fill(again.document, { name: 'منى', phone: '01112345678', password: '55667788', confirm: '55667788' });
  const second = await submitSignup({ document: again.document, storage, navigate: () => {}, fetchImpl: null });
  assert.equal(second.ok, false);
  assert.match(again.document.querySelector('#err-phone').textContent, /مسجل بالفعل/);
});

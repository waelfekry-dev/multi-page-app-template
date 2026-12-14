import test from 'node:test';
import assert from 'node:assert/strict';
import { loadPage, click, noLoad } from '../helpers/dom.mjs';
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
  await init({ document, storage, load: noLoad });
  fill(document, { name: 'وائل', phone: '0501234567', password: '1234', confirm: '1234' });
  const result = submitSignup({ document, storage, navigate: () => {} });
  assert.equal(result.ok, false);
  assert.match(document.querySelector('#err-phone').textContent, /11 رقماً/);
});

test('إنشاء حساب: تأكيد كلمة السر لا يطابق', async () => {
  const { document, storage } = loadPage('signup.html');
  await init({ document, storage, load: noLoad });
  fill(document, { name: 'وائل', phone: '01012345678', password: '1234', confirm: '9999' });
  const result = submitSignup({ document, storage, navigate: () => {} });
  assert.equal(result.ok, false);
  assert.match(document.querySelector('#err-confirm').textContent, /لا يطابق/);
});

test('إنشاء حساب: ينشئ الحساب ويدخل به ويمنع تكرار الرقم', async () => {
  const { document, storage } = loadPage('signup.html');
  await init({ document, storage, load: noLoad });
  let target = '';
  fill(document, { name: 'منى', phone: '01112345678', password: '5566', confirm: '5566' });
  const first = submitSignup({ document, storage, navigate: (url) => { target = url; } });
  assert.equal(first.ok, true);
  assert.equal(target, 'account.html');
  assert.equal(readSession(storage).phone, '01112345678');
  assert.ok(readUsers(storage).some((user) => user.phone === '01112345678'));
  assert.equal(verifyLogin(storage, '01112345678', '5566').ok, true);

  const again = loadPage('signup.html');
  await init({ document: again.document, storage, load: noLoad });
  fill(again.document, { name: 'منى', phone: '01112345678', password: '5566', confirm: '5566' });
  const second = submitSignup({ document: again.document, storage, navigate: () => {} });
  assert.equal(second.ok, false);
  assert.match(again.document.querySelector('#err-phone').textContent, /مسجل بالفعل/);
});

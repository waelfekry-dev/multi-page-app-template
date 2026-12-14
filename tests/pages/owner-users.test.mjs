import test from 'node:test';
import assert from 'node:assert/strict';
import { loadPage, click, noLoad } from '../helpers/dom.mjs';
import { readUsers, setUserPassword, signIn, verifyLogin } from '../../assets/js/store.js';
import { init } from '../../assets/js/pages/owner-users.js';

const ownerSession = (storage) => signIn(storage, { phone: '01000000002', role: 'owner', name: 'صاحب المحل' });

test('المستخدمون: صاحب المحل يشوف كل المستخدمين وأزرار تغيير كلمة السر', async () => {
  const { document, storage } = loadPage('owner-users.html');
  ownerSession(storage);
  const result = await init({ document, storage, load: noLoad });
  assert.equal(result.allowed, true);
  assert.equal(result.users, 3);
  assert.equal(document.querySelectorAll('#users-list .user-row').length, 3);
  assert.equal(document.querySelectorAll('[data-action="openPassword"]').length, 3);
  assert.match(document.querySelector('#users-list').textContent, /01000000003/);
  assert.match(document.querySelector('#users-list').textContent, /مندوب/);
});

test('المستخدمون: غير صاحب المحل لا يفتح الصفحة', async () => {
  const { document, storage } = loadPage('owner-users.html');
  signIn(storage, { phone: '01000000001', role: 'customer', name: 'عميل' });
  const result = await init({ document, storage, load: noLoad });
  assert.equal(result.allowed, false);
  assert.equal(document.querySelector('[data-role-content]').hidden, true);
  assert.match(document.querySelector('[data-role-denied]').textContent, /صاحب المحل/);
});

test('المستخدمون: تغيير كلمة السر يحفظها ويخلي الدخول بيها شغال والقديمة لأ', async () => {
  const { dom, document, storage } = loadPage('owner-users.html');
  ownerSession(storage);
  await init({ document, storage, load: noLoad });

  click(dom, document.querySelector('[data-action="openPassword"][data-phone="01000000003"]'));
  const next = document.querySelector('[data-field="new-password"]');
  assert.ok(next, 'نموذج كلمة السر لم يظهر');
  next.value = '5566';
  document.querySelector('[data-field="confirm-password"]').value = '5566';
  click(dom, document.querySelector('[data-action="savePassword"][data-phone="01000000003"]'));

  assert.equal(readUsers(storage).find((user) => user.phone === '01000000003').password, '5566');
  assert.equal(verifyLogin(storage, '01000000003', '5566').ok, true);
  assert.equal(verifyLogin(storage, '01000000003', '1234').ok, false);
  assert.match(document.querySelector('#toast').textContent, /تم تغيير كلمة السر/);
});

test('المستخدمون: كلمة سر قصيرة أو رقم غير مسجل لا يُحفظ', () => {
  const storage = { getItem: () => null, setItem: () => {}, removeItem: () => {} };
  const before = readUsers(storage).find((user) => user.phone === '01000000002').password;
  assert.equal(setUserPassword(storage, '01000000002', '12').ok, false);
  assert.equal(readUsers(storage).find((user) => user.phone === '01000000002').password, before);
  assert.equal(setUserPassword(storage, '01999999999', '1234').ok, false);
});

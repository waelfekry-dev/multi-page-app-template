import test from 'node:test';
import assert from 'node:assert/strict';
import { loadPage, noLoad } from '../helpers/dom.mjs';
import { readSession, setOwnerPin, signIn } from '../../assets/js/store.js';
import { init as initLogin, submitLogin } from '../../assets/js/pages/login.js';
import { init as initSignup, submitSignup } from '../../assets/js/pages/signup.js';
import { init as initUsers, loadServerUsers } from '../../assets/js/pages/owner-users.js';

function reply(data, sink = {}) {
  return async (url, options) => {
    sink.url = url;
    sink.body = options.body;
    return { ok: true, json: async () => data };
  };
}

test('الدخول عبر الخدمة: نجاح يعمل جلسة', async () => {
  const { document, storage } = loadPage('login.html');
  await initLogin({ document, storage, load: noLoad, fetchImpl: null });
  document.querySelector('#f-phone').value = '01112345678';
  document.querySelector('#f-password').value = '5566';
  const sink = {};
  const result = await submitLogin({ document, storage, navigate: () => {}, fetchImpl: reply({ ok: true, user: { phone: '01112345678', name: 'منى', role: 'customer' } }, sink) });
  assert.equal(result.ok, true);
  assert.equal(readSession(storage).phone, '01112345678');
  assert.equal(readSession(storage).role, 'customer');
  assert.match(sink.body, /action=login/);
});

test('الدخول عبر الخدمة: كلمة سر غلط تظهر رسالة الخدمة', async () => {
  const { document, storage } = loadPage('login.html');
  await initLogin({ document, storage, load: noLoad, fetchImpl: null });
  document.querySelector('#f-phone').value = '01112345678';
  document.querySelector('#f-password').value = '0000';
  const result = await submitLogin({ document, storage, navigate: () => {}, fetchImpl: reply({ ok: false, field: 'password', error: 'كلمة السر غير صحيحة.' }) });
  assert.equal(result.ok, false);
  assert.match(document.querySelector('#err-password').textContent, /غير صحيحة/);
  assert.equal(readSession(storage), null);
});

test('الدخول عبر الخدمة: الخدمة واقعة تظهر رسالة عربية واضحة', async () => {
  const { document, storage } = loadPage('login.html');
  await initLogin({ document, storage, load: noLoad, fetchImpl: null });
  document.querySelector('#f-phone').value = '01112345678';
  document.querySelector('#f-password').value = '5566';
  const result = await submitLogin({ document, storage, navigate: () => {}, fetchImpl: async () => { throw new Error('offline'); } });
  assert.equal(result.ok, false);
  assert.match(document.querySelector('#err-phone').textContent, /تعذر الاتصال/);
  assert.equal(readSession(storage), null);
});

test('التسجيل عبر الخدمة: ينشئ الحساب ويدخل', async () => {
  const { document, storage } = loadPage('signup.html');
  await initSignup({ document, storage, load: noLoad, fetchImpl: null });
  document.querySelector('#s-name').value = 'منى';
  document.querySelector('#s-phone').value = '01112345678';
  document.querySelector('#s-password').value = '5566';
  document.querySelector('#s-confirm').value = '5566';
  let target = '';
  const result = await submitSignup({ document, storage, navigate: (url) => { target = url; }, fetchImpl: reply({ ok: true, user: { phone: '01112345678', name: 'منى', role: 'customer' } }) });
  assert.equal(result.ok, true);
  assert.equal(target, 'account.html');
  assert.equal(readSession(storage).phone, '01112345678');
});

test('صفحة المستخدمين: بتجيب المسجلين من الخدمة بهاش رمز المالك', async () => {
  const { document, storage } = loadPage('owner-users.html');
  signIn(storage, { phone: '01000000002', role: 'owner', name: 'صاحب المحل' });
  await setOwnerPin(storage, '1234', '1234');
  const sink = {};
  await initUsers({ document, storage, load: noLoad, fetchImpl: reply({ ok: true, users: [{ phone: '01112345678', name: 'منى', role: 'customer', created_at: '2026-12-14T10:00:00Z' }] }, sink) });
  const box = document.querySelector('#server-users');
  assert.match(sink.body, /action=listUsers/);
  assert.match(sink.body, /pinHash=/);
  assert.match(box.textContent, /منى/);
  assert.match(box.textContent, /01112345678/);
});

test('صفحة المستخدمين: خطأ الخدمة يظهر كرسالة مش قايمة فاضية', async () => {
  const { document, storage } = loadPage('owner-users.html');
  signIn(storage, { phone: '01000000002', role: 'owner', name: 'صاحب المحل' });
  await setOwnerPin(storage, '1234', '1234');
  const result = await loadServerUsers({ document, storage, fetchImpl: reply({ ok: false, error: 'رمز المالك غير صحيح.' }) });
  assert.equal(result.ok, false);
  assert.match(document.querySelector('#server-users').textContent, /رمز المالك غير صحيح/);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import { loadPage, noLoad } from '../helpers/dom.mjs';
import { readSession } from '../../assets/js/store.js';
import { init as initLogin, submitLogin } from '../../assets/js/pages/login.js';
import { init as initSignup, submitSignup } from '../../assets/js/pages/signup.js';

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
  document.querySelector('#f-password').value = '55667788';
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
  document.querySelector('#f-password').value = '00000000';
  const result = await submitLogin({ document, storage, navigate: () => {}, fetchImpl: reply({ ok: false, field: 'password', error: 'كلمة السر غير صحيحة.' }) });
  assert.equal(result.ok, false);
  assert.match(document.querySelector('#err-password').textContent, /غير صحيحة/);
  assert.equal(readSession(storage), null);
});

test('الدخول عبر الخدمة: الخدمة واقعة تظهر رسالة عربية واضحة', async () => {
  const { document, storage } = loadPage('login.html');
  await initLogin({ document, storage, load: noLoad, fetchImpl: null });
  document.querySelector('#f-phone').value = '01112345678';
  document.querySelector('#f-password').value = '55667788';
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
  document.querySelector('#s-password').value = '55667788';
  document.querySelector('#s-confirm').value = '55667788';
  let target = '';
  const result = await submitSignup({ document, storage, navigate: (url) => { target = url; }, fetchImpl: reply({ ok: true, token: 'tok-signup-1', user: { phone: '01112345678', name: 'منى', role: 'customer' } }) });
  assert.equal(result.ok, true);
  assert.equal(target, 'account.html');
  assert.equal(readSession(storage).phone, '01112345678');
});

test('التسجيل عبر الخدمة: لو الحساب اتفتح من غير جلسة بنقولها صريحة', async () => {
  const { document, storage } = loadPage('signup.html');
  await initSignup({ document, storage, load: noLoad, fetchImpl: null });
  document.querySelector('#s-name').value = 'منى';
  document.querySelector('#s-phone').value = '01112345678';
  document.querySelector('#s-password').value = '55667788';
  document.querySelector('#s-confirm').value = '55667788';
  let target = '';
  const result = await submitSignup({
    document, storage, navigate: (url) => { target = url; },
    fetchImpl: reply({ ok: true, user: { phone: '01112345678', name: 'منى', role: 'customer' } }),
  });
  assert.equal(result.ok, false, 'مش بنقول تم والحساب مش قادر يعمل حاجة');
  assert.match(document.querySelector('#err-phone').textContent, /الجلسة مش شغالة/);
  assert.equal(target, '');
  assert.equal(readSession(storage), null);
});


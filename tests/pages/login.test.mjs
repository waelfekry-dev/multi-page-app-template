import test from 'node:test';
import assert from 'node:assert/strict';
import { loadPage, click, noLoad, flush } from '../helpers/dom.mjs';
import { readSession, setUserPassword, signIn } from '../../assets/js/store.js';
import { init } from '../../assets/js/pages/login.js';

test('الدخول: يرفض رقماً غير صحيح ويشرح السبب', async () => {
  const { dom, document, storage } = loadPage('login.html');
  await init({ document, storage, load: noLoad, fetchImpl: null, navigate: () => {} });

  document.querySelector('#f-phone').value = '12';
  document.querySelector('#f-password').value = '1234';
  click(dom, document.querySelector('[data-action="submitLogin"]'));
  await flush();

  assert.equal(readSession(storage), null);
  assert.match(document.querySelector('#err-phone').textContent, /رقم الهاتف/);
});

test('الدخول: يقبل بيانات صحيحة وينشئ جلسة ويحوّل للصفحة المطلوبة', async () => {
  const { dom, document, storage } = loadPage('login.html');
  const navigations = [];
  await init({ document, storage, load: noLoad, fetchImpl: null, navigate: (url) => navigations.push(url), search: '?next=orders.html' });

  document.querySelector('#f-phone').value = '01000000001';
  document.querySelector('#f-password').value = '1234';
  click(dom, document.querySelector('[data-action="submitLogin"]'));
  await flush();

  assert.equal(readSession(storage).phone, '01000000001');
  assert.deepEqual(navigations, ['orders.html']);
});

test('الدخول: كلمة سر قصيرة مرفوضة', async () => {
  const { dom, document, storage } = loadPage('login.html');
  await init({ document, storage, load: noLoad, fetchImpl: null, navigate: () => {} });

  document.querySelector('#f-phone').value = '01000000001';
  document.querySelector('#f-password').value = '12';
  click(dom, document.querySelector('[data-action="submitLogin"]'));
  await flush();

  assert.match(document.querySelector('#err-password').textContent, /كلمة السر/);
  assert.equal(readSession(storage), null);
});

test('الدخول: رقم غير مسجل مرفوض', async () => {
  const { dom, document, storage } = loadPage('login.html');
  await init({ document, storage, load: noLoad, fetchImpl: null, navigate: () => {} });
  document.querySelector('#f-phone').value = '01555555555';
  document.querySelector('#f-password').value = '1234';
  click(dom, document.querySelector('[data-action="submitLogin"]'));
  await flush();
  assert.equal(readSession(storage), null);
  assert.match(document.querySelector('#err-phone').textContent, /غير مسجل/);
});

test('الدخول: كلمة سر غلط مرفوضة، والدور بيجي من الرقم مش من الاختيار', async () => {
  const { dom, document, storage } = loadPage('login.html');
  await init({ document, storage, load: noLoad, fetchImpl: null, navigate: () => {} });

  document.querySelector('#f-phone').value = '01000000003';
  document.querySelector('#f-password').value = '9999';
  click(dom, document.querySelector('[data-action="submitLogin"]'));
  await flush();
  assert.equal(readSession(storage), null);
  assert.match(document.querySelector('#err-password').textContent, /كلمة السر غير صحيحة/);

  document.querySelector('#f-password').value = '1234';
  click(dom, document.querySelector('[data-action="submitLogin"]'));
  await flush();
  assert.equal(readSession(storage).role, 'driver');
});

test('الدخول: حساب صاحب المحل مرفوض من باب العملاء ويُوجَّه لبابه الخاص', async () => {
  const { dom, document, storage } = loadPage('login.html');
  await init({ document, storage, load: noLoad, fetchImpl: null, navigate: () => {} });

  document.querySelector('#f-phone').value = '01000000002';
  document.querySelector('#f-password').value = '1234';
  click(dom, document.querySelector('[data-action="submitLogin"]'));
  await flush();
  assert.equal(readSession(storage), null);
  assert.match(document.querySelector('#err-phone').textContent, /بابه الخاص/);
});

test('الدخول: بعد تغيير كلمة السر، الجديدة تشتغل والقديمة لأ', async () => {
  const { dom, document, storage } = loadPage('login.html');
  signIn(storage, { phone: '01000000002', role: 'owner', name: 'صاحب المحل' });
  setUserPassword(storage, '01000000003', '7788');
  await init({ document, storage, load: noLoad, fetchImpl: null, navigate: () => {} });

  document.querySelector('#f-phone').value = '01000000003';
  document.querySelector('#f-password').value = '1234';
  click(dom, document.querySelector('[data-action="submitLogin"]'));
  await flush();
  assert.match(document.querySelector('#err-password').textContent, /غير صحيحة/);

  document.querySelector('#f-password').value = '7788';
  click(dom, document.querySelector('[data-action="submitLogin"]'));
  await flush();
  assert.equal(readSession(storage).role, 'driver');
});

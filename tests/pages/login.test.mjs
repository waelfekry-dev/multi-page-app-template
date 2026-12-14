import test from 'node:test';
import assert from 'node:assert/strict';
import { loadPage, click, noLoad } from '../helpers/dom.mjs';
import { readSession } from '../../assets/js/store.js';
import { init } from '../../assets/js/pages/login.js';

test('الدخول: يرفض رقماً غير صحيح ويشرح السبب', async () => {
  const { dom, document, storage } = loadPage('login.html');
  await init({ document, storage, load: noLoad, navigate: () => {} });

  document.querySelector('#f-phone').value = '12';
  document.querySelector('#f-password').value = '1234';
  click(dom, document.querySelector('[data-action="submitLogin"]'));

  assert.equal(readSession(storage), null);
  assert.match(document.querySelector('#err-phone').textContent, /رقم الهاتف/);
});

test('الدخول: يقبل بيانات صحيحة وينشئ جلسة ويحوّل للصفحة المطلوبة', async () => {
  const { dom, document, storage } = loadPage('login.html');
  const navigations = [];
  await init({ document, storage, load: noLoad, navigate: (url) => navigations.push(url), search: '?next=orders.html' });

  document.querySelector('#f-phone').value = '01000000000';
  document.querySelector('#f-password').value = '1234';
  click(dom, document.querySelector('[data-action="submitLogin"]'));

  assert.equal(readSession(storage).phone, '01000000000');
  assert.deepEqual(navigations, ['orders.html']);
});

test('الدخول: كلمة سر قصيرة مرفوضة', async () => {
  const { dom, document, storage } = loadPage('login.html');
  await init({ document, storage, load: noLoad, navigate: () => {} });

  document.querySelector('#f-phone').value = '01000000000';
  document.querySelector('#f-password').value = '12';
  click(dom, document.querySelector('[data-action="submitLogin"]'));

  assert.match(document.querySelector('#err-password').textContent, /كلمة السر/);
  assert.equal(readSession(storage), null);
});

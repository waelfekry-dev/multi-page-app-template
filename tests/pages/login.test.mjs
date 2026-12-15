import test from 'node:test';
import assert from 'node:assert/strict';
import { loadPage, click, noLoad, flush } from '../helpers/dom.mjs';
import { addUser, readSession, setUserPassword, signIn } from '../../assets/js/store.js';
import { init } from '../../assets/js/pages/login.js';

// كل اختبار بيبدأ بتخزين فاضي: بنعمل حساب محلي بكلمة سر 8 حروف.
const seedUser = (storage) => addUser(storage, { phone: '01000000001', name: 'عميل', password: '12345678' });

test('الدخول: يرفض رقماً غير صحيح ويشرح السبب', async () => {
  const { dom, document, storage } = loadPage('login.html');
  await seedUser(storage);
  await init({ document, storage, load: noLoad, fetchImpl: null, navigate: () => {} });

  document.querySelector('#f-phone').value = '12';
  document.querySelector('#f-password').value = '12345678';
  click(dom, document.querySelector('[data-action="submitLogin"]'));
  await flush();

  assert.equal(readSession(storage), null);
  assert.match(document.querySelector('#err-phone').textContent, /رقم الهاتف/);
});

test('الدخول: يقبل بيانات صحيحة وينشئ جلسة ويحوّل للصفحة المطلوبة', async () => {
  const { dom, document, storage } = loadPage('login.html');
  await seedUser(storage);
  const navigations = [];
  await init({ document, storage, load: noLoad, fetchImpl: null, navigate: (url) => navigations.push(url), search: '?next=orders.html' });

  document.querySelector('#f-phone').value = '01000000001';
  document.querySelector('#f-password').value = '12345678';
  click(dom, document.querySelector('[data-action="submitLogin"]'));
  await flush();

  assert.equal(readSession(storage).phone, '01000000001');
  assert.deepEqual(navigations, ['orders.html']);
});

test('الدخول: كلمة سر قصيرة مرفوضة', async () => {
  const { dom, document, storage } = loadPage('login.html');
  await seedUser(storage);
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
  await seedUser(storage);
  await init({ document, storage, load: noLoad, fetchImpl: null, navigate: () => {} });
  document.querySelector('#f-phone').value = '01555555555';
  document.querySelector('#f-password').value = '12345678';
  click(dom, document.querySelector('[data-action="submitLogin"]'));
  await flush();
  assert.equal(readSession(storage), null);
  assert.match(document.querySelector('#err-phone').textContent, /غير مسجل/);
});

test('الدخول: كلمة سر غلط مرفوضة، والدور بيجي من الرقم مش من الاختيار', async () => {
  const { dom, document, storage } = loadPage('login.html');
  await seedUser(storage);
  await init({ document, storage, load: noLoad, fetchImpl: null, navigate: () => {} });

  document.querySelector('#f-phone').value = '01000000001';
  document.querySelector('#f-password').value = '99999999';
  click(dom, document.querySelector('[data-action="submitLogin"]'));
  await flush();
  assert.equal(readSession(storage), null);
  assert.match(document.querySelector('#err-password').textContent, /كلمة السر غير صحيحة/);

  document.querySelector('#f-password').value = '12345678';
  click(dom, document.querySelector('[data-action="submitLogin"]'));
  await flush();
  assert.equal(readSession(storage).role, 'customer');
});


test('الدخول: بعد تغيير كلمة السر، الجديدة تشتغل والقديمة لأ', async () => {
  const { dom, document, storage } = loadPage('login.html');
  await seedUser(storage);
  signIn(storage, { phone: '01000000001', role: 'customer', name: 'عميل' });
  await setUserPassword(storage, '01000000001', '77887788');
  await init({ document, storage, load: noLoad, fetchImpl: null, navigate: () => {} });

  document.querySelector('#f-phone').value = '01000000001';
  document.querySelector('#f-password').value = '12345678';
  click(dom, document.querySelector('[data-action="submitLogin"]'));
  await flush();
  assert.match(document.querySelector('#err-password').textContent, /غير صحيحة/);

  document.querySelector('#f-password').value = '77887788';
  click(dom, document.querySelector('[data-action="submitLogin"]'));
  await flush();
  assert.equal(readSession(storage).role, 'customer');
});

test('نسيت كلمة السر: بيفتح واتساب المحل برسالة فيها رقم العميل بس', async () => {
  const { forgotPasswordUrl, forgotPasswordMessage, forgotPassword } = await import('../../assets/js/pages/login.js');
  const message = forgotPasswordMessage('01012345678');
  assert.equal(message, 'السلام عليكم، نسيت كلمة السر — رقمي: 01012345678');
  assert.doesNotMatch(message, /كلمة السر:/, 'مفيش أي كلمة سر في الرسالة');
  const url = forgotPasswordUrl('01012345678', { whatsapp: '201013983753' });
  assert.match(url, /^https:\/\/wa\.me\/201013983753\?text=/);
  const decoded = decodeURIComponent(url.split('text=')[1]);
  assert.equal(decoded, message, 'نفس الرسالة الجاهزة');
  assert.match(decoded, /01012345678/, 'رقم العميل زي ما كتبه');
});

test('نسيت كلمة السر: اللينك موجود في صفحة الدخول وبيفتح واتساب', async () => {
  const { JSDOM } = await import('jsdom');
  const { readFile } = await import('node:fs/promises');
  const html = await readFile(new URL('../../login.html', import.meta.url), 'utf8');
  const dom = new JSDOM(html, { url: 'https://example.test/login.html' });
  const link = dom.window.document.querySelector('[data-action="forgotPassword"]');
  assert.ok(link, 'لينك «نسيت كلمة السر؟» موجود');
  assert.equal(link.textContent.trim(), 'نسيت كلمة السر؟');
  dom.window.document.querySelector('#f-phone').value = '01098765432';
  const { forgotPassword } = await import('../../assets/js/pages/login.js');
  const fakeWindow = { location: { href: '' } };
  const url = forgotPassword({ document: dom.window.document, window: fakeWindow, info: { whatsapp: '201013983753' } });
  assert.match(url, /wa\.me\/201013983753/);
  assert.match(decodeURIComponent(url), /01098765432/);
  assert.equal(fakeWindow.location.href, url, 'الصفحة فتحت واتساب');
});

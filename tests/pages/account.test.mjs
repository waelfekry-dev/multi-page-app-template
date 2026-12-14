import test from 'node:test';
import assert from 'node:assert/strict';
import { loadPage, click, noLoad, flush } from '../helpers/dom.mjs';
import { readSession, signIn, verifyLogin } from '../../assets/js/store.js';
import { init } from '../../assets/js/pages/account.js';

test('الحساب: بدون جلسة تعرض دعوة لتسجيل الدخول', async () => {
  const { document, storage } = loadPage('account.html');
  const result = await init({ document, storage, load: noLoad, fetchImpl: null });
  assert.equal(result.session, null);
  assert.equal(document.querySelector('#guest').hidden, false);
  assert.equal(document.querySelector('#profile').hidden, true);
});

test('الحساب: مع جلسة تعرض الملف والروابط', async () => {
  const { document, storage } = loadPage('account.html');
  signIn(storage, { phone: '01000000000' });
  const result = await init({ document, storage, load: noLoad, fetchImpl: null });

  assert.equal(result.session, '01000000000');
  assert.equal(document.querySelector('#profile').hidden, false);
  assert.match(document.querySelector('#profile').textContent, /01000000000/);
  const links = [...document.querySelectorAll('#profile a')].map((a) => a.getAttribute('href'));
  assert.ok(links.includes('orders.html'));
  assert.ok(links.includes('settings.html'));
});

test('الحساب: تسجيل الخروج يمسح الجلسة ويعيد الحالة', async () => {
  const { dom, document, storage } = loadPage('account.html');
  signIn(storage, { phone: '01000000000' });
  await init({ document, storage, load: noLoad, fetchImpl: null });

  click(dom, document.querySelector('[data-action="askSignOut"]'));
  await flush();
  assert.equal(readSession(storage) === null, false, 'الخروج يحتاج تأكيد');
  click(dom, document.querySelector('[data-action="signOut"]'));
  await flush();

  assert.equal(readSession(storage), null);
  assert.equal(document.querySelector('#guest').hidden, false);
});

test('الحساب: تغيير كلمة السر يشتغل بالجديدة ويرفض القديمة', async () => {
  const { dom, document, storage } = loadPage('account.html');
  signIn(storage, { phone: '01000000002', role: 'owner', name: 'صاحب المحل' });
  await init({ document, storage, load: noLoad, fetchImpl: null });

  click(dom, document.querySelector('[data-action="askPassword"]'));
  await flush();
  document.querySelector('#acct-current').value = '1234';
  document.querySelector('#acct-new').value = '7788';
  document.querySelector('#acct-confirm').value = '7788';
  click(dom, document.querySelector('[data-action="savePassword"]'));
  await flush();

  assert.equal(verifyLogin(storage, '01000000002', '7788').ok, true);
  assert.equal(verifyLogin(storage, '01000000002', '1234').ok, false);
  assert.equal(document.querySelector('#acct-err'), null, 'الشاشة تُقفل بعد النجاح');
  assert.equal(document.querySelector('#profile').dataset.panel, '');
});

test('الحساب: كلمة السر الحالية الخطأ تظهر رسالة عربية', async () => {
  const { dom, document, storage } = loadPage('account.html');
  signIn(storage, { phone: '01000000002', role: 'owner', name: 'صاحب المحل' });
  await init({ document, storage, load: noLoad, fetchImpl: null });

  click(dom, document.querySelector('[data-action="askPassword"]'));
  await flush();
  document.querySelector('#acct-current').value = '0000';
  document.querySelector('#acct-new').value = '7788';
  document.querySelector('#acct-confirm').value = '7788';
  click(dom, document.querySelector('[data-action="savePassword"]'));
  await flush();

  assert.match(document.querySelector('#acct-err').textContent, /الحالية غير صحيحة/);
  assert.equal(verifyLogin(storage, '01000000002', '1234').ok, true);
});

test('الحساب: تعديل بياناتي يغيّر الاسم المعروض', async () => {
  const { dom, document, storage } = loadPage('account.html');
  signIn(storage, { phone: '01000000001', role: 'customer', name: 'عميل' });
  await init({ document, storage, load: noLoad, fetchImpl: null });

  click(dom, document.querySelector('[data-action="askProfile"]'));
  await flush();
  document.querySelector('#acct-name-input').value = 'وائل';
  click(dom, document.querySelector('[data-action="saveProfile"]'));
  await flush();

  assert.equal(readSession(storage).name, 'وائل');
  assert.match(document.querySelector('#acct-name').textContent, /وائل/);
});

test('الحساب: إنشاء حساب زر لصاحب المحل فقط', async () => {
  const customer = loadPage('account.html');
  signIn(customer.storage, { phone: '01000000001', role: 'customer', name: 'عميل' });
  await init({ document: customer.document, storage: customer.storage, load: noLoad, fetchImpl: null });
  assert.equal(customer.document.querySelector('[data-action="askCreate"]'), null);

  const owner = loadPage('account.html');
  signIn(owner.storage, { phone: '01000000002', role: 'owner', name: 'صاحب المحل' });
  await init({ document: owner.document, storage: owner.storage, load: noLoad, fetchImpl: null });
  click(owner.dom, owner.document.querySelector('[data-action="askCreate"]'));
  await flush();
  owner.document.querySelector('#acct-new-phone').value = '01234567890';
  owner.document.querySelector('#acct-new-name').value = 'مندوب جديد';
  owner.document.querySelector('#acct-new-role').value = 'driver';
  owner.document.querySelector('#acct-new-pass').value = '4321';
  click(owner.dom, owner.document.querySelector('[data-action="saveCreate"]'));
  await flush();
  assert.equal(verifyLogin(owner.storage, '01234567890', '4321').ok, true);
});

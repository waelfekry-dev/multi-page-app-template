import test from 'node:test';
import assert from 'node:assert/strict';
import { loadPage, click, noLoad } from '../helpers/dom.mjs';
import { readSession, signIn } from '../../assets/js/store.js';
import { init } from '../../assets/js/pages/account.js';

test('الحساب: بدون جلسة تعرض دعوة لتسجيل الدخول', async () => {
  const { document, storage } = loadPage('account.html');
  const result = await init({ document, storage, load: noLoad });
  assert.equal(result.session, null);
  assert.equal(document.querySelector('#guest').hidden, false);
  assert.equal(document.querySelector('#profile').hidden, true);
});

test('الحساب: مع جلسة تعرض الملف والروابط', async () => {
  const { document, storage } = loadPage('account.html');
  signIn(storage, { phone: '01000000000' });
  const result = await init({ document, storage, load: noLoad });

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
  await init({ document, storage, load: noLoad });

  click(dom, document.querySelector('[data-action="signOut"]'));

  assert.equal(readSession(storage), null);
  assert.equal(document.querySelector('#guest').hidden, false);
});

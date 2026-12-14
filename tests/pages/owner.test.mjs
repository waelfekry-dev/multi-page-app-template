import test from 'node:test';
import assert from 'node:assert/strict';
import { loadPage, click, noLoad } from '../helpers/dom.mjs';
import { readOwnerPinHash, readSession, readUsers } from '../../assets/js/store.js';
import { init, savePin, unlock, resetPin } from '../../assets/js/pages/owner.js';

test('باب المالك: أول فتح يطلب تحديد رمز 4 أرقام ويخزنه مُهشّراً', async () => {
  const { document, storage } = loadPage('owner.html');
  const first = await init({ document, storage, load: noLoad });
  assert.equal(first.mode, 'create');
  assert.ok(document.querySelector('#pin-new'));

  document.querySelector('#pin-new').value = '1234';
  document.querySelector('#pin-confirm').value = '1234';
  const result = await savePin({ document, storage });
  assert.equal(result.ok, true);
  assert.equal(result.mode, 'unlock');
  const stored = readOwnerPinHash(storage);
  assert.ok(stored.length > 10);
  assert.notEqual(stored, '1234');
});

test('باب المالك: رمز قصير أو تأكيد مختلف مرفوض', async () => {
  const { document, storage } = loadPage('owner.html');
  await init({ document, storage, load: noLoad });
  document.querySelector('#pin-new').value = '12';
  document.querySelector('#pin-confirm').value = '12';
  assert.equal((await savePin({ document, storage })).ok, false);
  assert.match(document.querySelector('#pin-err').textContent, /4 أرقام/);

  document.querySelector('#pin-new').value = '1234';
  document.querySelector('#pin-confirm').value = '4321';
  assert.equal((await savePin({ document, storage })).ok, false);
  assert.match(document.querySelector('#pin-err').textContent, /لا يطابق/);
  assert.equal(readOwnerPinHash(storage), '');
});

test('باب المالك: الرمز الصحيح يفتح لوحة التحكم والخطأ يمنع', async () => {
  const { document, storage } = loadPage('owner.html');
  await init({ document, storage, load: noLoad });
  document.querySelector('#pin-new').value = '2468';
  document.querySelector('#pin-confirm').value = '2468';
  await savePin({ document, storage });

  document.querySelector('#pin-input').value = '0000';
  let target = '';
  const bad = await unlock({ document, storage, navigate: (url) => { target = url; } });
  assert.equal(bad.ok, false);
  assert.equal(target, '');
  assert.equal(readSession(storage), null);
  assert.match(document.querySelector('#pin-err').textContent, /غير صحيح/);

  document.querySelector('#pin-input').value = '2468';
  const good = await unlock({ document, storage, navigate: (url) => { target = url; } });
  assert.equal(good.ok, true);
  assert.equal(target, 'owner-dashboard.html');
  assert.equal(readSession(storage).role, 'owner');
  assert.equal(readSession(storage).phone, readUsers(storage).find((user) => user.role === 'owner').phone);
});

test('باب المالك: «نسيت الرمز» يمسحه ويعيد التحديد', async () => {
  const { document, storage } = loadPage('owner.html');
  await init({ document, storage, load: noLoad });
  document.querySelector('#pin-new').value = '1357';
  document.querySelector('#pin-confirm').value = '1357';
  await savePin({ document, storage });

  const after = resetPin({ document, storage });
  assert.equal(after.mode, 'create');
  assert.equal(readOwnerPinHash(storage), '');
});

test('باب المالك: صفحة لوحة التحكم مقفولة بدون جلسة', async () => {
  const { document, storage } = loadPage('owner-dashboard.html');
  const { init: initDashboard } = await import('../../assets/js/pages/owner-dashboard.js');
  const result = await initDashboard({ document, storage, load: noLoad });
  assert.equal(result.allowed, false);
  assert.equal(document.querySelector('[data-role-content]').hidden, true);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { ROOT, loadPage, noLoad } from './helpers/dom.mjs';
import { signIn, readSession, readDelivery, writeDelivery, writeSessionToken } from '../assets/js/store.js';
import { saveProfile } from '../assets/js/pages/edit-profile.js';

function seedRemote(storage) {
  signIn(storage, { phone: '01027478579', role: 'customer', name: 'وائل' });
  writeSessionToken(storage, 'tok-test');
}

test('تعديل البيانات: الحساب الأونلاين بيحفظ على الخدمة بنداء updateProfile', async () => {
  const { document, storage } = loadPage('edit-profile.html');
  seedRemote(storage);
  writeDelivery(storage, { name: 'وائل', phone: '01027478579', city: 'ميت الديبة', address: 'بجوار المستشفى' });
  document.querySelector('#f-name').value = 'وائل فكري';
  document.querySelector('#f-phone').value = '01027478579';
  document.querySelector('#f-city').value = 'ميت الديبة';
  document.querySelector('#f-address').value = 'أمام المسجد';
  const calls = [];
  const fetchImpl = async (url, options) => {
    calls.push({ url, body: String(options.body) });
    return { ok: true, json: async () => ({ ok: true, user: { phone: '01027478579', name: 'وائل فكري', role: 'customer' } }) };
  };
  const result = await saveProfile({ document, storage, fetchImpl, navigate: () => {} });
  assert.equal(result.ok, true);
  assert.equal(calls.length, 1, 'نداء واحد للخدمة');
  assert.match(calls[0].body, /action=updateProfile/);
  assert.match(calls[0].body, /token=tok-test/);
  assert.match(calls[0].body, new RegExp(encodeURIComponent('وائل فكري').replace(/%20/g, '\\+')));
  assert.equal(readSession(storage).name, 'وائل فكري');
  assert.equal(readDelivery(storage).address, 'أمام المسجد');
});

test('تعديل البيانات: رسالة الخدمة العربية بتظهر في الخانة زي ما هي', async () => {
  const { document, storage } = loadPage('edit-profile.html');
  seedRemote(storage);
  document.querySelector('#f-name').value = 'وائل';
  document.querySelector('#f-phone').value = '01027478579';
  const fetchImpl = async () => ({ ok: true, json: async () => ({ ok: false, field: 'phone', error: 'الرقم ده مسجل بالفعل.' }) });
  const result = await saveProfile({ document, storage, fetchImpl, navigate: () => {} });
  assert.equal(result.ok, false);
  assert.match(document.querySelector('#err-phone').textContent, /الرقم ده مسجل بالفعل/);
});

test('الخدمة: updateProfile موجود وبيتحقق من التوكن والأرقام', () => {
  const source = readFileSync(path.join(ROOT, 'apps-script/users.gs'), 'utf8');
  assert.match(source, /function updateProfile\(params\)/);
  assert.match(source, /action === 'updateProfile'/);
  assert.match(source, /phoneFromToken\(params\.token\)/, 'بيتحقق من الجلسة');
  assert.match(source, /الرقم ده مسجل بالفعل/, 'رسالة عربية لو الرقم مكرر');
  assert.match(source, /'city', 'address'/, 'أعمدة المدينة والعنوان في العناوين');
});

test('تعديل البيانات: حساب أونلاين من غير توكن بيطلب تسجيل الدخول تاني (مش «الرقم غير مسجل»)', async () => {
  const { document, storage } = loadPage('edit-profile.html');
  signIn(storage, { phone: '01027478579', role: 'customer', name: 'وائل' });
  document.querySelector('#f-name').value = 'وائل';
  document.querySelector('#f-phone').value = '01027478579';
  const result = await saveProfile({ document, storage, navigate: () => {} });
  assert.equal(result.ok, false);
  const message = ['#err-phone', '#err-name'].map((sel) => document.querySelector(sel).textContent).join(' ');
  assert.match(message, /تسجّل الدخول تاني/);
  assert.doesNotMatch(message, /غير مسجل في التطبيق/);
});

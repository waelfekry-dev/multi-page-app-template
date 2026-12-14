import test from 'node:test';
import assert from 'node:assert/strict';
import { callUsers, loginRequest, signupRequest, usersApiEnabled, usersApiUrl } from '../assets/js/data/users-api.js';

function fakeFetch(reply, sink = {}) {
  return async (url, init) => {
    sink.url = url;
    sink.body = init.body;
    sink.method = init.method;
    return { ok: true, json: async () => reply };
  };
}

test('خدمة المستخدمين: الرابط مضبوط في الإعدادات', () => {
  assert.equal(usersApiEnabled(), true);
  assert.match(usersApiUrl(), /^https:\/\/script\.google\.com\/macros\/s\/.+\/exec$/);
});

test('خدمة المستخدمين: الدخول يرسل POST بترميز نموذج ويرجع الرد', async () => {
  const sink = {};
  const result = await loginRequest({ phone: '01000000001', password: '1234' }, { fetchImpl: fakeFetch({ ok: true, user: { phone: '01000000001', role: 'customer' } }, sink) });
  assert.equal(result.ok, true);
  assert.equal(result.user.role, 'customer');
  assert.equal(sink.method, 'POST');
  assert.match(sink.body, /action=login/);
  assert.match(sink.body, /phone=01000000001/);
  assert.match(sink.body, /password=1234/);
});

test('خدمة المستخدمين: التسجيل يمرر الاسم والرقم', async () => {
  const sink = {};
  const result = await signupRequest({ phone: '01112345678', name: 'منى', password: '5566' }, { fetchImpl: fakeFetch({ ok: true, user: { phone: '01112345678' } }, sink) });
  assert.equal(result.ok, true);
  assert.match(sink.body, /action=signup/);
  assert.match(sink.body, /name=/);
});

test('خدمة المستخدمين: فشل الشبكة يرجّع رسالة عربية', async () => {
  const result = await callUsers('login', { phone: '1', password: '2' }, { fetchImpl: async () => { throw new Error('offline'); } });
  assert.equal(result.ok, false);
  assert.match(result.error, /تعذر الاتصال/);
});

test('خدمة المستخدمين: رد غير JSON يرجّع رسالة واضحة', async () => {
  const result = await callUsers('login', {}, { fetchImpl: async () => ({ ok: true, json: async () => { throw new Error('bad'); } }) });
  assert.equal(result.ok, false);
  assert.match(result.error, /رد غير مفهوم/);
});

test('خدمة المستخدمين: بلا رابط تبقى معطلة', async () => {
  const result = await callUsers('login', {}, { url: '', fetchImpl: fakeFetch({ ok: true }) });
  assert.equal(result.ok, false);
  assert.match(result.error, /غير مضبوطة/);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash, generateKeyPairSync } from 'node:crypto';
import { loadService, seedUsers, seedOrders, seedSettings } from './helpers/apps-script.mjs';

const CUSTOMER = '01000000001';
const OTHER = '01000000002';
const { privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
const PEM = privateKey.export({ type: 'pkcs8', format: 'pem' }).toString();

function hash(password, salt) {
  return createHash('sha256').update(`${salt}:${password}`, 'utf8').digest('hex');
}

function serviceWith({ orders = [], properties = {}, relayResponses = [] } = {}) {
  const service = loadService({ relayResponses });
  const users = [CUSTOMER, OTHER].map((phone) => ({
    phone, hash: hash('pass1234', `salt-${phone}`), salt: `salt-${phone}`,
  }));
  seedUsers(service.book, users);
  seedOrders(service.book, orders);
  seedSettings(service.book, { delivery_fee: '20' });
  Object.entries({
    PUSH_RELAY_URL: 'https://notify.example/send', PUSH_RELAY_SECRET: 'relay-secret',
    PUSH_SCAN_SECRET: 'scan-secret', ...properties,
  }).forEach(([key, value]) => service.properties.set(key, value));
  return service;
}

function orderRow(code, phone, status) {
  return [code, '2026-12-15T10:00:00.000Z', 'عميل', phone, 'كفر الشيخ', 'عنوان', 'cod', status,
    '1', 'صنف', '50', '1', '', '', '', '', '', phone];
}

function sessionToken(service, phone = CUSTOMER) {
  const result = service.run('login', { phone, password: 'pass1234' });
  assert.equal(result.ok, true, result.error);
  return result.token;
}

test('الحالة «جاهز» بتتفهم زي باقي الحالات', () => {
  const service = serviceWith();
  assert.equal(service.run('normalizeStatus', 'جاهز'), 'ready');
  assert.equal(service.run('normalizeStatus', 'جاهز للاستلام'), 'ready');
  assert.equal(service.run('normalizeStatus', 'ready'), 'ready');
});

test('تسجيل توكن الجهاز محتاج جلسة، وبيعيد التسجيل من غير تكرار', () => {
  const service = serviceWith();
  assert.equal(service.run('deviceRegister', { device_token: 'a'.repeat(40) }).ok, false);

  const token = sessionToken(service);
  const first = service.run('deviceRegister', { token, device_token: 'a'.repeat(40), platform: 'android' });
  assert.equal(first.ok, true, first.error);
  const again = service.run('deviceRegister', { token, device_token: 'a'.repeat(40), platform: 'android' });
  assert.equal(again.ok, true, again.error);

  const sheet = service.book.getSheetByName('الأجهزة');
  assert.equal(sheet.data.length, 2, 'صف واحد للتوكن بعد تسجيله مرتين');
  assert.equal(String(sheet.data[1][1]), CUSTOMER);
});

test('توكن قصير أو فاضي بيترفض برسالة عربية', () => {
  const service = serviceWith();
  const token = sessionToken(service);
  const result = service.run('deviceRegister', { token, device_token: 'short' });
  assert.equal(result.ok, false);
  assert.match(result.error, /توكن الجهاز غير صحيح/);
});

test('إلغاء التسجيل بيشيل أجهزة الرقم', () => {
  const service = serviceWith();
  const token = sessionToken(service);
  service.run('deviceRegister', { token, device_token: 'b'.repeat(40) });
  const removed = service.run('deviceUnregister', { token });
  assert.equal(removed.ok, true);
  assert.equal(removed.removed, 1);
});

test('المسح بيبعت إشعار مرة واحدة لكل (طلب + حالة)', () => {
  const service = serviceWith({
    orders: [orderRow('R-1', CUSTOMER, 'قيد التجهيز'), orderRow('R-2', CUSTOMER, 'جديد')],
  });
  const token = sessionToken(service);
  service.run('deviceRegister', { token, device_token: 'c'.repeat(40) });

  const first = service.run('pushScan', {});
  assert.equal(first.ok, true, first.error);
  assert.equal(first.sent, 1, 'إشعار واحد للطلب قيد التجهيز');
  assert.equal(first.checked, 1, 'الطلب الجديد مش بيتجاه له إشعار');

  const second = service.run('pushScan', {});
  assert.equal(second.sent, 0);
  assert.equal(second.skipped, 1, 'نفس الحالة مش بتتبعت تاني');

  const relayCalls = service.fetchCalls.filter((call) => call.url.includes('notify.example'));
  assert.equal(relayCalls.length, 1);
  const body = JSON.parse(relayCalls[0].params.payload);
  assert.deepEqual(body.tokens, ['c'.repeat(40)]);
  assert.equal(body.secret, 'relay-secret');
  assert.equal(body.action, 'push.send');
  assert.match(body.title, /قيد التجهيز/);
  assert.equal(body.data.orderId, 'R-1');
});

test('تغيير الحالة لحالة تانية بيبعت إشعار جديد', () => {
  const service = serviceWith({ orders: [orderRow('R-3', CUSTOMER, 'قيد التجهيز')] });
  const token = sessionToken(service);
  service.run('deviceRegister', { token, device_token: 'd'.repeat(40) });
  assert.equal(service.run('pushScan', {}).sent, 1);

  const sheet = service.book.getSheetByName('الطلبات');
  sheet.data[1][7] = 'جاهز';
  const second = service.run('pushScan', {});
  assert.equal(second.sent, 1);
  const calls = service.fetchCalls.filter((call) => call.url.includes('notify.example'));
  assert.match(JSON.parse(calls[1].params.payload).title, /جاهز/);
});

test('إشعار مش بيتبعت لجهاز رقم تاني', () => {
  const service = serviceWith({ orders: [orderRow('R-4', OTHER, 'تم التسليم')] });
  const token = sessionToken(service);
  service.run('deviceRegister', { token, device_token: 'e'.repeat(40) });
  const result = service.run('pushScan', {});
  assert.equal(result.ok, true);
  assert.equal(result.sent, 0);
  assert.equal(service.fetchCalls.filter((call) => call.url.includes('notify.example')).length, 0);
});

test('توكن ميت بيتوقف بدل ما يفضل يتكرر', () => {
  const service = serviceWith({
    orders: [orderRow('R-5', CUSTOMER, 'مع المندوب')],
    relayResponses: [{ status: 200, body: { ok: true, sent: 0, failed: 1, dead: ['f'.repeat(40)] } }],
  });
  const token = sessionToken(service);
  service.run('deviceRegister', { token, device_token: 'f'.repeat(40) });
  const result = service.run('pushScan', {});
  assert.equal(result.ok, true);
  assert.equal(result.failed, 1);
  const devices = service.book.getSheetByName('الأجهزة');
  assert.equal(String(devices.data[1][4]), '0', 'الجهاز اتوقف');
});

test('من غير إعدادات FCM المسح بيقول إن الإشعارات مش متظبطة', () => {
  const service = serviceWith({ properties: { PUSH_RELAY_URL: '', PUSH_RELAY_SECRET: '' } });
  const result = service.run('pushScan', {});
  assert.equal(result.ok, false);
  assert.equal(result.code, 'push_not_configured');
});

test('لو خدمة الإشعارات رفضت، الحالة ماتتسجلش عشان نحاول تاني', () => {
  const service = serviceWith({
    orders: [orderRow('R-7', CUSTOMER, 'تم التسليم')],
    relayResponses: [{ status: 500, body: { ok: false } }, { status: 500, body: { ok: false } }],
  });
  const token = sessionToken(service);
  service.run('deviceRegister', { token, device_token: 'g'.repeat(40) });
  const result = service.run('pushScan', {});
  assert.equal(result.ok, false);
  assert.equal(result.code, 'push_relay_failed');
  const log = service.book.getSheetByName('إشعارات مرسلة');
  assert.ok(!log || log.data.length <= 1, 'مفيش صف اتسجل');
  assert.equal(service.run('pushScan', {}).ok, false, 'بيحاول تاني');
});

test('مسار push.scan محمي بسر', () => {
  const service = serviceWith({ orders: [orderRow('R-6', CUSTOMER, 'جاهز')] });
  assert.equal(service.run('pushScanAction', { secret: 'غلط' }).ok, false);
  assert.equal(service.run('pushScanAction', { secret: 'scan-secret' }).ok, true);
});

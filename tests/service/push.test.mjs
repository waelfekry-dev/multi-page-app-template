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

function serviceWith({ orders = [], properties = {}, fcmCodes = [] } = {}) {
  const service = loadService({ fcmCodes });
  const users = [CUSTOMER, OTHER].map((phone) => ({
    phone, hash: hash('pass1234', `salt-${phone}`), salt: `salt-${phone}`,
  }));
  seedUsers(service.book, users);
  seedOrders(service.book, orders);
  seedSettings(service.book, { delivery_fee: '20' });
  Object.entries({
    FCM_PROJECT_ID: 'rose-test', FCM_CLIENT_EMAIL: 'push@rose-test.iam.gserviceaccount.com',
    FCM_PRIVATE_KEY: PEM, PUSH_SCAN_SECRET: 'scan-secret', ...properties,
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

  const fcmCalls = service.fetchCalls.filter((call) => call.url.includes('fcm.googleapis.com'));
  assert.equal(fcmCalls.length, 1);
  const body = JSON.parse(fcmCalls[0].params.payload);
  assert.equal(body.message.token, 'c'.repeat(40));
  assert.match(body.message.notification.title, /قيد التجهيز/);
  assert.equal(body.message.data.orderId, 'R-1');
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
  const calls = service.fetchCalls.filter((call) => call.url.includes('fcm.googleapis.com'));
  assert.match(JSON.parse(calls[1].params.payload).message.notification.title, /جاهز/);
});

test('إشعار مش بيتبعت لجهاز رقم تاني', () => {
  const service = serviceWith({ orders: [orderRow('R-4', OTHER, 'تم التسليم')] });
  const token = sessionToken(service);
  service.run('deviceRegister', { token, device_token: 'e'.repeat(40) });
  const result = service.run('pushScan', {});
  assert.equal(result.ok, true);
  assert.equal(result.sent, 0);
  assert.equal(service.fetchCalls.filter((call) => call.url.includes('fcm.googleapis.com')).length, 0);
});

test('توكن ميت بيتوقف بدل ما يفضل يتكرر', () => {
  const service = serviceWith({ orders: [orderRow('R-5', CUSTOMER, 'مع المندوب')], fcmCodes: [404] });
  const token = sessionToken(service);
  service.run('deviceRegister', { token, device_token: 'f'.repeat(40) });
  const result = service.run('pushScan', {});
  assert.equal(result.ok, true);
  assert.equal(result.failed, 1);
  const devices = service.book.getSheetByName('الأجهزة');
  assert.equal(String(devices.data[1][4]), '0', 'الجهاز اتوقف');
});

test('من غير إعدادات FCM المسح بيقول إن الإشعارات مش متظبطة', () => {
  const service = serviceWith({ properties: { FCM_PROJECT_ID: '', FCM_CLIENT_EMAIL: '', FCM_PRIVATE_KEY: '' } });
  const result = service.run('pushScan', {});
  assert.equal(result.ok, false);
  assert.equal(result.code, 'push_not_configured');
});

test('مسار push.scan محمي بسر', () => {
  const service = serviceWith({ orders: [orderRow('R-6', CUSTOMER, 'جاهز')] });
  assert.equal(service.run('pushScanAction', { secret: 'غلط' }).ok, false);
  assert.equal(service.run('pushScanAction', { secret: 'scan-secret' }).ok, true);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import { loadPage, noLoad } from './helpers/dom.mjs';
import { applyOffers, mapAds, mapOffers, mapSettings, parseCsv, toObjects, offerForItem } from '../assets/js/data/sheet.js';
import { renderAds, renderOffers } from '../assets/js/pages/home.js';
import { signIn, writeSessionToken, loadCustomerOrders, loadCustomerNotifications } from '../assets/js/store.js';
import { applySheetData, liveDriverPhone } from '../assets/js/data/live.js';
import { init as initOrder } from '../assets/js/pages/order.js';

const offersCsv = `الكود,الاسم,النوع,القيمة,ينطبق على,الهدف,يبدأ,ينتهي,الحالة,الوصف,رابط الصورة
o1,خصم المتجر,نسبة,10,كل المتجر,,,,مفعّل,خصم عام,
o2,سعر التورتة,سعر,250,1,,,,مفعّل,سعر نهائي,
o3,عرض منتهي,نسبة,50,كل المتجر,,2020-01-01,2020-02-01,مفعّل,قديم,`;
const adsCsv = `الكود,النص,رابط الصورة,الرابط,الترتيب,يبدأ,ينتهي,الحالة
a2,إعلان تاني,,,2,,,مفعّل
a1,توصيل مجاني,,https://example.test/x,1,,,مفعّل`;

const categories = [{ id: '1', name: 'التورته' }];

test('العروض: تُقرأ بأسماء الأعمدة العربية', () => {
  const offers = mapOffers(toObjects('offers', parseCsv(offersCsv)).objects);
  assert.equal(offers.length, 3);
  assert.equal(offers[0].kind, 'percent');
  assert.equal(offers[0].value, 10);
  assert.equal(offers[1].kind, 'price');
  assert.equal(offers[1].value, 250);
});

test('العروض: النسبة خصم، والسعر سعر نهائي، والمنتهي ما يتطبقش', () => {
  const offers = mapOffers(toObjects('offers', parseCsv(offersCsv)).objects);
  const today = new Date('2026-12-14T10:00:00Z');
  const byPercent = applyOffers([{ id: 'x', category: '1', price: 100 }], offers.filter((o) => o.id === 'o1'), categories, today);
  assert.equal(byPercent[0].price, 90);
  assert.equal(byPercent[0].oldPrice, 100);
  const byPrice = applyOffers([{ id: '1', category: '1', price: 400 }], offers.filter((o) => o.id === 'o2'), categories, today);
  assert.equal(byPrice[0].price, 250);
  const expired = applyOffers([{ id: 'y', category: '1', price: 100 }], offers.filter((o) => o.id === 'o3'), categories, today);
  assert.equal(expired[0].price, 100);
});

test('العروض: الأخص بيفوز (صنف قبل قسم قبل كل المتجر)', () => {
  const offers = [
    { id: 'all', kind: 'percent', value: 5, scope: 'كل المتجر', target: 'الكل' },
    { id: 'cat', kind: 'percent', value: 20, scope: 'قسم', target: '1' },
    { id: 'item', kind: 'percent', value: 30, scope: 'صنف', target: 'x' },
  ];
  const best = offerForItem({ id: 'x', category: '1', price: 100 }, offers, categories, new Date('2026-12-14'));
  assert.equal(best.id, 'item');
});

test('الإعلانات: تُرتب بالترتيب وتُعرض في الرئيسية', () => {
  const ads = mapAds(toObjects('ads', parseCsv(adsCsv)).objects);
  assert.deepEqual(ads.map((ad) => ad.id), ['a1', 'a2']);
  const { document } = loadPage('index.html');
  const box = document.createElement('div');
  const count = renderAds(document, box, ads);
  assert.equal(count, 2);
  assert.equal(box.hidden, false);
  assert.match(box.textContent, /توصيل مجاني/);
  assert.equal(box.querySelector('a').getAttribute('href'), 'https://example.test/x');
  assert.equal(renderAds(document, box, []), 0);
  assert.equal(box.hidden, true);
});

test('العروض: تظهر كشرائح في الرئيسية', () => {
  const { document } = loadPage('index.html');
  const box = document.createElement('div');
  const offers = mapOffers(toObjects('offers', parseCsv(offersCsv)).objects);
  assert.equal(renderOffers(document, box, offers), 3);
  assert.match(box.textContent, /10%/);
  assert.equal(renderOffers(document, box, []), 0);
  assert.equal(box.hidden, true);
});

test('الإعدادات: تُقرأ مفتاح/قيمة من تبويب الإعدادات', () => {
  const csv = ['المفتاح,القيمة,ملاحظات', 'اسم المحل,حلويات,', 'رقم المحل,01012345678,'].join('\n');
  const settings = mapSettings(toObjects('settings', parseCsv(csv)).objects);
  assert.equal(settings.shop_name, 'حلويات');
  assert.equal(settings.shop_phone, '01012345678');
});

test('صفحة الطلب: رقم المندوب وزرار الاتصال يظهروا بعد الطلب، ويختفوا لو الرقم فاضي', async () => {
  const order = {
    id: 'DEMO-1', createdAt: new Date().toISOString(), status: 'delivering', payment: 'cash',
    address: { name: 'عميل', phone: '01000000001', city: 'c', address: 'a' },
    items: [{ id: 'p-01', name: 'صنف', price: 100, qty: 1 }], subtotal: 100, delivery: 25, total: 125, driverPhone: '01012345678',
  };
  const first = loadPage('order.html');
  signIn(first.storage, { phone: '01000000001', role: 'customer', name: 'عميل' });
  first.storage.setItem('demo-app:orders', JSON.stringify([order]));
  await initOrder({ document: first.document, storage: first.storage, load: noLoad, search: '?id=DEMO-1' });
  const call = first.document.querySelector('a[href^="tel:"]');
  assert.ok(call, 'لازم يظهر زرار الاتصال');
  assert.equal(call.getAttribute('href'), 'tel:01012345678');
  assert.match(first.document.querySelector('#order').textContent, /01012345678/);

  const second = loadPage('order.html');
  signIn(second.storage, { phone: '01000000001', role: 'customer', name: 'عميل' });
  second.storage.setItem('demo-app:orders', JSON.stringify([{ ...order, driverPhone: '' }]));
  await initOrder({ document: second.document, storage: second.storage, load: noLoad, search: '?id=DEMO-1' });
  assert.equal(second.document.querySelector('a[href^="tel:"]'), null);
  assert.doesNotMatch(second.document.querySelector('#order').textContent, /مندوب التوصيل/);
});

test('الطلبات من السيرفر: كل عميل يشوف طلباته هو بس (فلترة بالتوكن)', async () => {
  const { document, storage } = loadPage('orders.html');
  signIn(storage, { phone: '01000000001', role: 'customer', name: 'عميل' });
  writeSessionToken(storage, 'tok-abc');
  const sink = {};
  const fetchImpl = async (url, options) => {
    sink.body = options.body;
    return {
      ok: true,
      json: async () => ({
        ok: true,
        driverPhone: '01099998888',
        orders: [{ id: 'DEMO-9', status: 'delivering', payment: 'cash', address: { name: 'عميل', phone: '01000000001', city: '', address: '' }, items: [{ name: 'تورتة', price: 200, qty: 1 }], createdAt: '' }],
      }),
    };
  };
  const init = (await import('../assets/js/pages/orders.js')).init;
  const result = await init({ document, storage, load: noLoad, fetchImpl });
  assert.equal(result.orders, 1);
  assert.match(sink.body, /action=myOrders/);
  assert.match(sink.body, /token=tok-abc/);
  assert.match(document.querySelector('#orders-list').textContent, /DEMO-9/);
});

test('الطلبات من السيرفر: توكن مرفوض يظهر رسالة مش قايمة طلبات محلية', async () => {
  const { storage } = loadPage('orders.html');
  signIn(storage, { phone: '01000000001', role: 'customer', name: 'عميل' });
  writeSessionToken(storage, 'tok-bad');
  const result = await loadCustomerOrders(storage, { fetchImpl: async () => ({ ok: true, json: async () => ({ ok: false, error: 'الجلسة انتهت. سجّل الدخول تاني.' }) }) });
  assert.equal(result.ok, false);
  assert.match(result.error, /الجلسة انتهت/);
});

test('الإشعارات من السيرفر: بتوصل بالتوكن وبتعرض إشعارات العميل', async () => {
  const { document, storage } = loadPage('notifications.html');
  signIn(storage, { phone: '01000000001', role: 'customer', name: 'عميل' });
  writeSessionToken(storage, 'tok-notif');
  const sink = {};
  const fetchImpl = async (url, options) => {
    sink.body = options.body;
    return { ok: true, json: async () => ({ ok: true, notifications: [{ id: 'n-DEMO-9', type: 'order', title: 'طلبك في الطريق', text: 'طلب DEMO-9 — مندوب التوصيل 01099998888', driverPhone: '01099998888', createdAt: '' }] }) };
  };
  const init = (await import('../assets/js/pages/notifications.js')).init;
  await init({ document, storage, load: noLoad, fetchImpl });
  assert.match(sink.body, /action=myNotifications/);
  assert.match(sink.body, /token=tok-notif/);
  assert.match(document.querySelector('#notif-list').textContent, /01099998888/);
});

test('الإشعارات من السيرفر: جلسة منتهية ترجع خطأ واضح', async () => {
  const { storage } = loadPage('notifications.html');
  writeSessionToken(storage, 'tok-old');
  const result = await loadCustomerNotifications(storage, { fetchImpl: async () => ({ ok: true, json: async () => ({ ok: false, error: 'الجلسة انتهت. سجّل الدخول تاني.' }) }) });
  assert.equal(result.ok, false);
  assert.match(result.error, /الجلسة انتهت/);
});

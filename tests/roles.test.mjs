import test from 'node:test';
import assert from 'node:assert/strict';
import { loadPage, noLoad } from './helpers/dom.mjs';
import { asCustomer, asDriver, asOwner, withOrder } from './helpers/roles.mjs';
import { signOut } from '../assets/js/store.js';
import { init as initOwnerDashboard } from '../assets/js/pages/owner-dashboard.js';
import { init as initOwnerOrders } from '../assets/js/pages/owner-orders.js';
import { init as initOwnerItems } from '../assets/js/pages/owner-items.js';
import { init as initDriverHome } from '../assets/js/pages/driver-home.js';
import { init as initDriverDelivery } from '../assets/js/pages/driver-delivery.js';

const OWNER_PAGES = [['owner-dashboard.html', initOwnerDashboard], ['owner-orders.html', initOwnerOrders], ['owner-items.html', initOwnerItems]];
const DRIVER_PAGES = [['driver-home.html', initDriverHome], ['driver-delivery.html', initDriverDelivery]];

test('العميل لا يفتح أي صفحة من صفحات صاحب المحل', async () => {
  for (const [file, init] of OWNER_PAGES) {
    const { document, storage } = loadPage(file);
    asCustomer(storage);
    withOrder(storage);
    const result = await init({ document, storage, load: noLoad, search: '?id=DEMO-1001' });
    assert.equal(result.allowed, false, `${file}: العميل دخل صفحة صاحب المحل`);
    assert.equal(document.querySelector('[data-role-denied]').hidden, false, `${file}: لا توجد رسالة منع`);
    assert.equal(document.querySelector('[data-role-content]').hidden, true, `${file}: المحتوى ظاهر للعميل`);
    assert.match(document.querySelector('[data-role-denied]').textContent, /صاحب المحل/);
  }
});

test('العميل لا يفتح أي صفحة من صفحات المندوب', async () => {
  for (const [file, init] of DRIVER_PAGES) {
    const { document, storage } = loadPage(file);
    asCustomer(storage);
    withOrder(storage);
    const result = await init({ document, storage, load: noLoad, search: '?id=DEMO-1001' });
    assert.equal(result.allowed, false, `${file}: العميل دخل صفحة المندوب`);
    assert.equal(document.querySelector('[data-role-content]').hidden, true);
  }
});

test('المندوب لا يفتح لوحة صاحب المحل', async () => {
  for (const [file, init] of OWNER_PAGES) {
    const { document, storage } = loadPage(file);
    asDriver(storage);
    const result = await init({ document, storage, load: noLoad });
    assert.equal(result.allowed, false, `${file}: المندوب دخل صفحة صاحب المحل`);
    assert.equal(document.querySelector('[data-role-content]').hidden, true);
  }
});

test('صاحب المحل لا يفتح صفحات المندوب', async () => {
  for (const [file, init] of DRIVER_PAGES) {
    const { document, storage } = loadPage(file);
    asOwner(storage);
    const result = await init({ document, storage, load: noLoad });
    assert.equal(result.allowed, false, `${file}: صاحب المحل دخل صفحة المندوب`);
  }
});

test('بدون تسجيل دخول لا تُفتح صفحات الأدوار', async () => {
  for (const [file, init] of [...OWNER_PAGES, ...DRIVER_PAGES]) {
    const { document, storage } = loadPage(file);
    signOut(storage);
    const result = await init({ document, storage, load: noLoad });
    assert.equal(result.allowed, false, `${file}: صفحة دور مفتوحة بدون جلسة`);
  }
});

test('كل دور يفتح صفحاته هو', async () => {
  for (const [file, init] of OWNER_PAGES) {
    const { document, storage } = loadPage(file);
    asOwner(storage);
    const result = await init({ document, storage, load: noLoad });
    assert.equal(result.allowed, true, `${file}: صاحب المحل مُنع من صفحته`);
  }
  for (const [file, init] of DRIVER_PAGES) {
    const { document, storage } = loadPage(file);
    asDriver(storage);
    const result = await init({ document, storage, load: noLoad });
    assert.equal(result.allowed, true, `${file}: المندوب مُنع من صفحته`);
  }
});

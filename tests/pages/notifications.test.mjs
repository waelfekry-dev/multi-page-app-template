import test from 'node:test';
import assert from 'node:assert/strict';
import { loadPage, click, noLoad } from '../helpers/dom.mjs';
import { NOTIFICATIONS } from '../../assets/js/data/notifications.js';
import { readReadNotifications } from '../../assets/js/store.js';
import { init, renderNotifications } from '../../assets/js/pages/notifications.js';

test('الإشعارات: تعرض كل التنبيهات وعلامة غير المقروء', async () => {
  const { document, storage } = loadPage('notifications.html');
  const count = await init({ document, storage, load: noLoad });

  assert.equal(count, NOTIFICATIONS.length);
  assert.equal(document.querySelectorAll('#notif-list .list-row').length, NOTIFICATIONS.length);
  assert.equal(document.querySelectorAll('#notif-list .unread').length, NOTIFICATIONS.length);
});

test('الإشعارات: تعليم الكل كمقروء يزيل العلامات', async () => {
  const { dom, document, storage } = loadPage('notifications.html');
  await init({ document, storage, load: noLoad });

  click(dom, document.querySelector('[data-action="markAllRead"]'));

  assert.equal(readReadNotifications(storage).length, NOTIFICATIONS.length);
  assert.equal(document.querySelectorAll('#notif-list .unread').length, 0);
});

test('الإشعارات: إشعار «المندوب خد طلبك» فيه اسم المندوب ورقمه وأزرار التواصل', async () => {
  const { document, storage } = loadPage('notifications.html');
  const list = [{
    id: 'n-DEMO-77', type: 'order', orderId: 'DEMO-77',
    title: 'المندوب خد طلبك وهو في الطريق',
    text: 'طلب DEMO-77 — المندوب محمد — 01098765432',
    courierName: 'محمد', courierPhone: '01098765432', courierRoute: 'ميت الديبة', createdAt: '',
  }];
  renderNotifications({ document, storage, notifications: list });
  const row = document.querySelector('#notif-list .list-row');
  assert.match(row.textContent, /المندوب خد طلبك وهو في الطريق/);
  assert.match(row.textContent, /محمد/);
  assert.match(row.textContent, /01098765432/);
  assert.match(row.textContent, /خط السير: ميت الديبة/);
  const links = [...row.querySelectorAll('a')].map((a) => a.getAttribute('href'));
  assert.ok(links.includes('tel:01098765432'), 'زرار اتصال');
  assert.ok(links.includes('https://wa.me/201098765432'), 'زرار واتساب');
});

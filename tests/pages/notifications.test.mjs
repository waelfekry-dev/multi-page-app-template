import test from 'node:test';
import assert from 'node:assert/strict';
import { loadPage, click, noLoad } from '../helpers/dom.mjs';
import { NOTIFICATIONS } from '../../assets/js/data/notifications.js';
import { readReadNotifications } from '../../assets/js/store.js';
import { init } from '../../assets/js/pages/notifications.js';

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

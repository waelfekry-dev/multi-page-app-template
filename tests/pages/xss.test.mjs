import test from 'node:test';
import assert from 'node:assert/strict';
import { loadPage, noLoad } from '../helpers/dom.mjs';
import { renderAds, renderOffers } from '../../assets/js/pages/home.js';
import { renderCategories } from '../../assets/js/pages/categories.js';
import { renderNotifications } from '../../assets/js/pages/notifications.js';
import { safeHttpUrl } from '../../assets/js/ui.js';
import { applySheetData } from '../../assets/js/data/live.js';

const EVIL = '<img src=x onerror="alert(1)">';

test('محتوى الشيت في الإعلانات بيتهرّب ولينكه بيتفحص', () => {
  const { document } = loadPage('index.html');
  const box = document.createElement('div');
  renderAds(document, box, [
    { text: EVIL, photo: 'https://drive.google.com/x.png', link: 'javascript:alert(1)' },
    { text: 'عرض', photo: 'https://drive.google.com/y.png', link: 'https://example.test/offer' },
  ]);
  assert.equal(box.querySelectorAll('img[onerror]').length, 0, 'مفيش سكربت اتنفذ');
  assert.match(box.textContent, /<img src=x/, 'النص ظهر كنص مش كود');
  const first = box.children[0];
  assert.equal(first.tagName, 'DIV', 'لينك javascript: ما بقاش لينك');
  const second = box.children[1];
  assert.equal(second.tagName, 'A');
  assert.equal(second.getAttribute('href'), 'https://example.test/offer');
});

test('أسماء العروض والتصنيفات بتتهرّب', () => {
  const { document } = loadPage('index.html');
  const box = document.createElement('div');
  renderOffers(document, box, [{ name: EVIL, kind: 'percent', value: '10' }]);
  assert.equal(box.querySelectorAll('img').length, 0);

  const grid = document.createElement('div');
  applySheetData({
    categories: [{ id: 'c-1', name: EVIL, icon: 'cake', a: '#fff', b: '#eee' }],
    items: [], offers: [], ads: [], settings: {}, orders: [],
  });
  renderCategories(document, grid, [{ id: 'c-1', name: EVIL, icon: 'cake', a: '#fff', b: '#eee' }]);
  assert.equal(grid.querySelectorAll('img[onerror]').length, 0);
});

test('إشعارات المندوب (اسم/خط سير) جاية من الشيت وبتتهرّب', () => {
  const { document, storage } = loadPage('notifications.html');
  renderNotifications({
    document, storage,
    notifications: [{
      id: 'n-1', type: 'order', orderId: 'R-1', title: EVIL, text: EVIL, time: 'now',
      courierName: EVIL, courierRoute: EVIL, courierPhone: '01000000000',
    }],
  });
  const list = document.querySelector('#notif-list');
  assert.equal(list.querySelectorAll('img[onerror]').length, 0);
  assert.match(list.textContent, /<img src=x/);
});

test('safeHttpUrl بيقبل http/https بس', () => {
  assert.equal(safeHttpUrl('https://example.test/a'), 'https://example.test/a');
  assert.equal(safeHttpUrl('http://example.test/a'), 'http://example.test/a');
  assert.equal(safeHttpUrl('javascript:alert(1)'), '');
  assert.equal(safeHttpUrl('data:text/html;base64,AAA'), '');
  assert.equal(safeHttpUrl(' //example.test'), '');
});

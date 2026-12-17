import test from 'node:test';
import assert from 'node:assert/strict';
import { loadPage, noLoad, click } from '../helpers/dom.mjs';
import { init, checkLatest, isNewer, applyUpdate } from '../../assets/js/pages/release.js';
import { APP } from '../../assets/js/config.js';

function fakeFetch(payload, ok = true) {
  const calls = [];
  const fetcher = async (url) => { calls.push(url); return { ok, json: async () => payload }; };
  fetcher.calls = calls;
  return fetcher;
}

test('صفحة الإصدار: بتعرض الرقم والتاريخ والملاحظات', async () => {
  const { document, storage } = loadPage('release.html');
  await init({ document, storage, load: noLoad, fetch: fakeFetch({ versionName: APP.version, versionCode: APP.versionCode }) });
  assert.match(document.querySelector('#rel-version').textContent, new RegExp(APP.version.replace(/\./g, '\\.')));
  assert.equal(document.querySelector('#rel-date').textContent, APP.releasedAt);
  assert.equal(document.querySelectorAll('#rel-notes .list-row').length, APP.releaseNotes.length);
  assert.ok(document.querySelector('#rel-update'), 'زرار التحديث لازم يكون موجود');
});

test('صفحة الإصدار: بتقرا ملف الإصدار المنشور وبتقارن', async () => {
  const { document, storage } = loadPage('release.html');
  const fetcher = fakeFetch({ versionName: '9.9.9', versionCode: 99 });
  const result = await init({ document, storage, load: noLoad, fetch: fetcher });
  assert.equal(result.update, true);
  assert.match(fetcher.calls[0], /version\.json\?t=/);
  assert.match(document.querySelector('#rel-state').textContent, /فيه إصدار أحدث/);
  assert.equal(document.documentElement.dataset.update, '1');
});

test('صفحة الإصدار: نفس الإصدار = مفيش تحديث', async () => {
  const { document } = loadPage('release.html');
  const result = await checkLatest(document, { fetch: fakeFetch({ versionName: APP.version, versionCode: APP.versionCode }) });
  assert.equal(result.update, false);
  assert.match(document.querySelector('#rel-state').textContent, /آخر إصدار/);
});

test('مقارنة الإصدارات', () => {
  assert.equal(isNewer({ versionCode: 3 }, { versionCode: 2, version: '1.1.0' }), true);
  assert.equal(isNewer({ versionCode: 2 }, { versionCode: 2, version: '1.1.0' }), false);
  assert.equal(isNewer({ versionName: '2.0.0', versionCode: 2 }, { versionCode: 2, version: '1.1.0' }), true);
});

test('زرار التحديث بيمسح الكاش وبيعيد الفتح على نسخة جديدة', async () => {
  const { dom, document } = loadPage('release.html');
  const deleted = [];
  dom.window.caches = { keys: async () => ['store-a', 'store-b'], delete: async (k) => { deleted.push(k); } };
  const reloads = [];
  const result = await applyUpdate(document, { reload: (url) => reloads.push(url) });
  assert.deepEqual(deleted.sort(), ['store-a', 'store-b']);
  assert.equal(result.cleared, 2);
  assert.equal(reloads.length, 1);
  assert.match(reloads[0], /\?v=\d+/);
  assert.match(document.querySelector('#toast').textContent, /بنحدّث التطبيق/);
});

test('زرار التحديث في الصفحة شغال فعليًا', async () => {
  const { dom, document, storage } = loadPage('release.html');
  const reloads = [];
  await init({ document, storage, load: noLoad, fetch: fakeFetch({ versionName: APP.version, versionCode: APP.versionCode }), reload: (url) => reloads.push(url) });
  click(dom, document.querySelector('#rel-update'));
  await new Promise((resolve) => setTimeout(resolve, 0));
  assert.equal(reloads.length, 1);
});

test('ملف الإصدار المنشور مطابق للمصدر الوحيد في config', async () => {
  const { readFileSync } = await import('node:fs');
  const published = JSON.parse(readFileSync(new URL('../../version.json', import.meta.url), 'utf8'));
  assert.equal(published.versionName, APP.version, 'version.json لازم يتولد من config (شغّل npm run build)');
  assert.equal(published.versionCode, APP.versionCode);
  assert.equal(published.releasedAt, APP.releasedAt);
  assert.deepEqual(published.notes, APP.releaseNotes);
});

test('زرار التحديث: رد ظاهر فورًا، وبديل «إعادة تحميل» لو الصفحة ما اتغيّرتش', async () => {
  const { dom, document } = loadPage('release.html');
  const result = await applyUpdate(document, { reload: () => {} });
  assert.equal(result.ok, true);
  const status = document.querySelector('#rel-status');
  assert.ok(status, 'فيه سطر حالة ظاهر على الشاشة');
  assert.equal(status.hidden, false);
  assert.match(status.textContent, /بنحدّث|التحديث/);
  const fallback = document.querySelector('#rel-reload');
  assert.ok(fallback, 'زرار «إعادة تحميل بعد مسح الكاش» موجود');
  assert.equal(fallback.hidden, false);
  assert.match(fallback.textContent, /إعادة تحميل/);
  assert.equal(document.querySelector('#rel-update').disabled, true, 'الزرار بيتقفل لحد ما يخلص');
});

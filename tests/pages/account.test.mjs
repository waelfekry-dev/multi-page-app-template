import test from 'node:test';
import assert from 'node:assert/strict';
import { loadPage, click, noLoad, flush } from '../helpers/dom.mjs';
import { readSession, readSettings, signIn } from '../../assets/js/store.js';
import { APP } from '../../assets/js/config.js';

const APP_VERSION = APP.version;
import { init } from '../../assets/js/pages/account.js';

test('الحساب: بدون جلسة تعرض دعوة لتسجيل الدخول', async () => {
  const { document, storage } = loadPage('account.html');
  const result = await init({ document, storage, load: noLoad, fetchImpl: null });
  assert.equal(result.session, null);
  assert.equal(document.querySelector('#guest').hidden, false);
  assert.equal(document.querySelector('#profile').hidden, true);
});

test('الحساب: مع جلسة تعرض الملف والروابط', async () => {
  const { document, storage } = loadPage('account.html');
  signIn(storage, { phone: '01000000000' });
  const result = await init({ document, storage, load: noLoad, fetchImpl: null });

  assert.equal(result.session, '01000000000');
  assert.equal(document.querySelector('#profile').hidden, false);
  assert.match(document.querySelector('#profile').textContent, /01000000000/);
  const links = [...document.querySelectorAll('#profile a')].map((a) => a.getAttribute('href'));
  assert.ok(links.includes('orders.html'));
  assert.ok(links.includes('settings.html'));
});

test('الحساب: تسجيل الخروج يمسح الجلسة ويعيد الحالة', async () => {
  const { dom, document, storage } = loadPage('account.html');
  signIn(storage, { phone: '01000000000' });
  await init({ document, storage, load: noLoad, fetchImpl: null });

  click(dom, document.querySelector('[data-action="askSignOut"]'));
  await flush();
  assert.equal(readSession(storage) === null, false, 'الخروج يحتاج تأكيد');
  click(dom, document.querySelector('[data-action="signOut"]'));
  await flush();

  assert.equal(readSession(storage), null);
  assert.equal(document.querySelector('#guest').hidden, false);
});

test('الحساب: فوق الصفحة الاسم والرقم وكلمة السر بالنقط', async () => {
  const { document, storage } = loadPage('account.html');
  signIn(storage, { phone: '01000000001', role: 'customer', name: 'وائل' });
  await init({ document, storage, load: noLoad, fetchImpl: null });

  assert.equal(document.querySelector('#acct-name').textContent.trim(), 'وائل');
  assert.equal(document.querySelector('#acct-phone').textContent.trim(), '01000000001');
  const pass = document.querySelector('#acct-pass').textContent.trim();
  assert.equal(pass, '••••••••', 'كلمة السر مخفية بنقط');
  assert.equal(/[0-9a-z]/i.test(pass), false, 'مفيش أي حرف من كلمة السر ظاهر');
});

test('الحساب: ترتيب الإعدادات وسياسة الخصوصية سطر صغير في الآخر', async () => {
  const { document, storage } = loadPage('account.html');
  signIn(storage, { phone: '01000000001', role: 'customer', name: 'وائل' });
  await init({ document, storage, load: noLoad, fetchImpl: null });

  const titles = [...document.querySelectorAll('#profile .list-row .title')]
    .map((el) => el.textContent.trim())
    .slice(0, 5);
  assert.deepEqual(titles, [
    'تعديل البيانات الشخصية',
    'تغيير كلمة السر',
    'المظهر',
    'حذف البيانات أو مسح التخزين المؤقت',
    'الإصدار',
  ]);
  const links = [...document.querySelectorAll('#profile a')].map((a) => a.getAttribute('href'));
  for (const href of ['edit-profile.html', 'change-password.html', 'delete-data.html', 'privacy.html']) {
    assert.ok(links.includes(href), `رابط ${href}`);
  }
  assert.equal(document.querySelector('#acct-version').textContent.trim(), APP_VERSION);

  // سياسة الخصوصية: مش في القايمة، وبتيجي بعد زرار الخروج، وسطر صغير من غير كارت
  const privacy = document.querySelector('#profile .acct-privacy');
  assert.ok(privacy, 'سطر سياسة الخصوصية موجود');
  assert.equal(privacy.closest('.list'), null, 'مش جوه كارت/قايمة');
  assert.equal(privacy.closest('.list-row'), null);
  const signOut = [...document.querySelectorAll('#profile [data-action="askSignOut"]')].pop();
  assert.ok(signOut.compareDocumentPosition(privacy) & 4, 'بعد زرار الخروج');
  assert.equal([...document.querySelectorAll('#profile .list-row')].some((row) => /سياسة الخصوصية/.test(row.textContent)), false);
});

test('الحساب: «الشكاوى والاقتراحات» تحت «الإشعارات» مباشرة', async () => {
  const { document, storage } = loadPage('account.html');
  signIn(storage, { phone: '01000000001', role: 'customer', name: 'وائل' });
  await init({ document, storage, load: noLoad, fetchImpl: null });
  const rows = [...document.querySelectorAll('#profile .list-row')];
  const idxNotif = rows.findIndex((row) => /الإشعارات/.test(row.textContent));
  const idxFeedback = rows.findIndex((row) => /الشكاوى والاقتراحات/.test(row.textContent));
  assert.ok(idxNotif > -1, 'سطر الإشعارات موجود');
  assert.equal(idxFeedback, idxNotif + 1, 'الشكاوى والاقتراحات بعد الإشعارات على طول');
  const link = rows[idxFeedback];
  assert.equal(link.tagName, 'A');
  assert.equal(link.getAttribute('href'), 'feedback.html');
  assert.equal(link.dataset.page, 'feedback');
});

test('الإعدادات: سطر الشكاوى اتشال منها', async () => {
  const { readFileSync } = await import('node:fs');
  const html = readFileSync(new URL('../../settings.html', import.meta.url), 'utf8');
  assert.equal(/feedback\.html/.test(html), false, 'مفيش رابط شكاوى في الإعدادات');
  assert.equal(/الشكاوى والاقتراحات/.test(html), false);
});

test('الحساب: سطر الإصدار بيقول «فيه تحديث جديد» لما ينزل إصدار أحدث', async () => {
  const { document, storage } = loadPage('account.html');
  signIn(storage, { phone: '01000000001', role: 'customer', name: 'وائل' });
  const fetchImpl = async () => ({
    ok: true,
    json: async () => ({ versionCode: 2, versionName: '1.0.1', apkUrl: 'https://example.test/app.apk' }),
  });
  await init({ document, storage, load: noLoad, fetchImpl });

  const row = document.querySelector('#acct-version-row');
  assert.equal(row.tagName, 'A', 'سطر الإصدار لازم يكون لينك');
  assert.equal(row.getAttribute('href'), 'release.html');
  assert.equal(row.dataset.page, 'release');
  assert.match(row.textContent, /فيه تحديث جديد/);
  const badge = document.querySelector('#acct-upd');
  assert.ok(badge, 'شارة التحديث جوه سطر الإصدار');
  assert.equal(badge.hidden, false);
});

test('الحساب: مفيش تحديث لما الإصدار المنشور هو نفسه', async () => {
  const { document, storage } = loadPage('account.html');
  signIn(storage, { phone: '01000000001', role: 'customer', name: 'وائل' });
  const fetchImpl = async () => ({
    ok: true,
    json: async () => ({ versionCode: 1, versionName: APP_VERSION, apkUrl: 'https://example.test/app.apk' }),
  });
  await init({ document, storage, load: noLoad, fetchImpl });
  assert.equal(document.querySelector('#acct-upd').hidden, true);
  assert.equal(/فيه تحديث جديد/.test(document.querySelector('#profile').textContent), false);
});

test('الحساب: تغيير المظهر من الإعدادات بيطبق فورًا ويُحفظ', async () => {
  const { dom, document, storage } = loadPage('account.html');
  signIn(storage, { phone: '01000000001', role: 'customer', name: 'وائل' });
  await init({ document, storage, load: noLoad, fetchImpl: null });
  const dark = document.querySelector('input[name="acct-theme"][value="dark"]');
  dark.checked = true;
  const event = document.createEvent('Event');
  event.initEvent('change', true, true);
  dark.dispatchEvent(event);
  await flush();
  assert.equal(document.documentElement.dataset.theme, 'dark');
  assert.equal(readSettings(storage).theme, 'dark');
});

test('الحساب: زرار تسجيل الخروج واضح فوق قبل الإعدادات وبيأكد', async () => {
  const { dom, document, storage } = loadPage('account.html');
  signIn(storage, { phone: '01000000001', role: 'customer', name: 'وائل' });
  await init({ document, storage, load: noLoad, fetchImpl: null });

  const top = document.querySelector('#profile .acct-top [data-action="askSignOut"]');
  assert.ok(top, 'زرار الخروج فوق موجود');
  assert.match(top.className, /btn-danger/, 'بلون مميز');
  const heads = [...document.querySelectorAll('#profile .section-head')];
  const firstHead = heads[0];
  assert.ok(top.compareDocumentPosition(firstHead) & 4, 'الزرار قبل قسم الإعدادات');

  click(dom, top);
  await flush();
  assert.ok(document.querySelector('#profile [data-action="signOut"]'), 'بيطلب تأكيد قبل الخروج');
  assert.equal(readSession(storage) === null, false, 'لسه ما خرجش');
});

test('الحساب: المالك بيشوف زرار «تطبيق المالك»', async () => {
  const { document, storage } = loadPage('account.html');
  signIn(storage, { phone: '01027478579', role: 'owner', name: 'وائل' });
  await init({ document, storage, load: noLoad, fetchImpl: null });
  const btn = document.querySelector('#owner-app-btn');
  assert.ok(btn, 'الزرار لازم يظهر للمالك');
  assert.match(btn.textContent, /تطبيق المالك/);
  assert.equal(btn.dataset.action, 'openOwnerApp');
  assert.match(btn.getAttribute('href'), /^https:\/\//, 'الزرار رابط تحميل كامل');
});

test('الحساب: العميل العادي مفيش عنده زرار تطبيق المالك خالص', async () => {
  const { document, storage } = loadPage('account.html');
  signIn(storage, { phone: '01000000001', role: 'customer', name: 'عميل' });
  await init({ document, storage, load: noLoad, fetchImpl: null });
  assert.equal(document.querySelector('#owner-app-btn'), null, 'الزرار مش موجود أصلًا');
  assert.equal(/تطبيق المالك/.test(document.querySelector('#profile').textContent), false);
});

test('تطبيق المالك: لينك الزرار رابط https كامل (مش intent:// المكسور)', async () => {
  const { ownerAppHref, ownerDeepLink } = await import('../../assets/js/owner-app.js');
  const href = ownerAppHref({ scheme: 'roseowner', deepLink: 'roseowner://open', packageName: 'com.rose.owner', apkUrl: 'https://example.test/owner.apk' });
  assert.equal(href, 'https://example.test/owner.apk', 'الزرار بينزل الـAPK برابط كامل');
  assert.doesNotMatch(href, /;end|intent:\/\//);
  // محاولة فتح التطبيق نفسه بقت دالة لوحدها، مش لينك في الصفحة.
  const deep = ownerDeepLink({ scheme: 'roseowner', deepLink: 'roseowner://open', packageName: 'com.rose.owner', apkUrl: 'https://example.test/owner.apk' });
  assert.match(deep, /^intent:\/\/open#Intent;scheme=roseowner;package=com\.rose\.owner;/);
});

test('تطبيق المالك: لو التطبيق مش متثبت بيقول له بدل ما يفضل ساكت', async () => {
  const { openOwnerApp } = await import('../../assets/js/owner-app.js');
  const notes = [];
  const opened = [];
  openOwnerApp({
    config: { scheme: 'roseowner', deepLink: 'roseowner://open', packageName: '', apkUrl: '' },
    window: {}, open: (href) => opened.push(href), notify: (m) => notes.push(m),
  });
  await new Promise((resolve) => setTimeout(resolve, 200));
  assert.deepEqual(opened, [], 'مايفتحش أي سكيم مخصص (سبب ERR_UNKNOWN_URL_SCHEME)');
  assert.equal(notes.length, 1);
  assert.match(notes[0], /أيقونته/);
});

test('تطبيق المالك: لو فيه رابط APK بينزل عليه بدل الرسالة', async () => {
  const { openOwnerApp } = await import('../../assets/js/owner-app.js');
  const opened = [];
  const notes = [];
  openOwnerApp({
    config: { scheme: 'roseowner', deepLink: 'roseowner://open', packageName: 'com.rose.owner', apkUrl: 'https://example.test/owner.apk' },
    window: {}, open: (href) => opened.push(href), notify: (m) => notes.push(m),
  });
  await new Promise((resolve) => setTimeout(resolve, 1700));
  assert.equal(opened.length, 1);
  assert.equal(opened[0], 'https://example.test/owner.apk');
  assert.equal(notes.length, 0);
});

test('حماية الشاشة السوداء: مفيش رسالة خطأ لو الصفحة فيها محتوى ظاهر', async () => {
  const { readFileSync, readdirSync } = await import('node:fs');
  const pages = readdirSync(new URL('../../', import.meta.url)).filter((f) => f.endsWith('.html'));
  assert.ok(pages.length > 10);
  const missing = pages.filter((page) => {
    const html = readFileSync(new URL(`../../${page}`, import.meta.url), 'utf8');
    if (!/data-ready/.test(html)) return false; // صفحات بدون حماية أصلًا
    return !/main \.list-row, main \.card, main a, #profile \.list-row, \.skeleton/.test(html);
  });
  assert.deepEqual(missing, [], 'كل صفحة لازم تتحقق إن المحتوى ظهر قبل ما توري رسالة الخطأ');
});

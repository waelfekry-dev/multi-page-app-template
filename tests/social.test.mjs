import test from 'node:test';
import assert from 'node:assert/strict';
import { loadPage, click } from './helpers/dom.mjs';
import { shareStore, boot } from '../assets/js/ui.js';
import { SOCIAL } from '../assets/js/config.js';

const PAGES = ['index.html', 'item.html', 'account.html'];

// الحسابات الحقيقية للمحل — أي تغيير فيها لازم يكون بقرار من وائل.
const EXPECTED = {
  whatsapp: 'https://wa.me/201013983753?text=',
  facebook: 'https://www.facebook.com/rosemeteldeba',
  instagram: 'https://www.instagram.com/rosemeteldeba',
  tiktok: 'https://www.tiktok.com/@rose.sweets43',
};

test('التواصل: الكتلة موجودة في الرئيسية وصفحة المنتج والحساب', () => {
  for (const page of PAGES) {
    const { document } = loadPage(page);
    const block = document.querySelector('.social-block');
    assert.ok(block, `${page}: كتلة التواصل ناقصة`);
    assert.equal(document.querySelectorAll('.social-block').length, 1, `${page}: كتلة مكررة`);
  }
});

test('التواصل: زرار واتساب بيفتح شات رقم المحل برسالة جاهزة', () => {
  for (const page of PAGES) {
    const { document } = loadPage(page);
    const wa = document.querySelector('.social-block a[href^="https://wa.me/"]');
    assert.ok(wa, `${page}: زرار واتساب ناقص`);
    assert.ok(wa.getAttribute('href').startsWith(EXPECTED.whatsapp), `${page}: رقم الواتساب أو صيغة اللينك غلط`);
    assert.ok(wa.getAttribute('href').length > EXPECTED.whatsapp.length, `${page}: مفيش رسالة جاهزة`);
    assert.equal(wa.getAttribute('target'), null); // مش target=_blank: الـWebView بيبلع اللينكات دي
    assert.match(wa.getAttribute('rel') || '', /noopener/);
    assert.match(wa.textContent, /واتساب/);
  }
});

test('التواصل: أيقونات المتابعة على الحسابات الصح', () => {
  for (const page of PAGES) {
    const { document } = loadPage(page);
    const links = [...document.querySelectorAll('.social-follow a')].map((a) => a.getAttribute('href'));
    assert.deepEqual(links, [EXPECTED.facebook, EXPECTED.instagram, EXPECTED.tiktok], `${page}: لينكات المتابعة`);
    for (const a of document.querySelectorAll('.social-follow a')) {
      assert.equal(a.getAttribute('target'), null);
      assert.match(a.getAttribute('rel') || '', /noopener/);
      assert.ok((a.getAttribute('aria-label') || '').length > 2, `${page}: أيقونة بدون اسم`);
    }
  }
});

test('التواصل: مفيش أي رقم أو لينك وهمي في الكتلة', () => {
  const { document } = loadPage('index.html');
  const hrefs = [...document.querySelectorAll('.social-block a')].map((a) => a.getAttribute('href'));
  assert.equal(hrefs.length, 4);
  for (const href of hrefs) {
    assert.match(href, /^https:\/\//, `لينك مش آمن: ${href}`);
    assert.doesNotMatch(href, /example|test|demo|localhost|0000/i, `لينك وهمي: ${href}`);
  }
  assert.equal(SOCIAL.whatsappNumber, '+201013983753');
});

test('المشاركة: بتستخدم مشاركة النظام على الموبايل', async () => {
  const { document } = loadPage('index.html');
  const calls = [];
  const navigator = { share: async (data) => calls.push(data) };
  const result = await shareStore(document, { navigator });
  assert.equal(result, 'shared');
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, 'https://example.test/index.html');
});

test('المشاركة: لو النظام مش بيدعم المشاركة بينسخ اللينك ويقول للعميل', async () => {
  const { document } = loadPage('index.html');
  const copied = [];
  const navigator = { clipboard: { writeText: async (value) => copied.push(value) } };
  const result = await shareStore(document, { navigator });
  assert.equal(result, 'copied');
  assert.deepEqual(copied, ['https://example.test/index.html']);
  assert.match(document.querySelector('#toast').textContent, /اتنسخ لينك المتجر/);
});

test('المشاركة: زرار «مشاركة» في الصفحة بينسخ اللينك فعلاً', async () => {
  const { dom, document, storage } = loadPage('index.html');
  const copied = [];
  dom.window.navigator.clipboard = { writeText: async (value) => copied.push(value) };
  boot(document, storage, 'home');
  click(dom, document.querySelector('[data-action="shareStore"]'));
  await new Promise((resolve) => setTimeout(resolve, 0));
  assert.deepEqual(copied, ['https://example.test/index.html']);
});

test('المشاركة: لو النسخ الحديث فشل بيستخدم النسخ الاحتياطي بدل ما يسيب العميل', async () => {
  const { document } = loadPage('index.html');
  const navigator = { clipboard: { writeText: async () => { throw new Error('denied'); } } };
  document.execCommand = () => true;
  const result = await shareStore(document, { navigator });
  assert.equal(result, 'copied');
  assert.match(document.querySelector('#toast').textContent, /اتنسخ لينك المتجر/);
});

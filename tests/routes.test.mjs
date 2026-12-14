import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, existsSync } from 'node:fs';
import path from 'node:path';
import { JSDOM } from 'jsdom';
import { ROOT } from './helpers/dom.mjs';

const pageFiles = readdirSync(ROOT).filter((name) => name.endsWith('.html')).sort();
const readPage = (file) => new JSDOM(readFileSync(path.join(ROOT, file), 'utf8'));

// يشمل محتوى <template> لأن الأزرار المتكررة معرَّفة هناك.
const all = (doc, selector) => {
  const found = [...doc.querySelectorAll(selector)];
  for (const template of doc.querySelectorAll('template')) {
    found.push(...template.content.querySelectorAll(selector));
  }
  return found;
};

test('توجد صفحات في جذر المستودع', () => {
  assert.ok(pageFiles.length >= 8, `عدد الصفحات ${pageFiles.length}`);
  assert.ok(pageFiles.includes('index.html'));
});

test('كل صفحة: data-page فريد، عنوان، h1، وmain واحد', () => {
  const seen = new Set();
  for (const file of pageFiles) {
    const doc = readPage(file).window.document;
    const pageId = doc.body.dataset.page;
    assert.ok(pageId, `${file}: data-page مفقود`);
    assert.equal(seen.has(pageId), false, `${file}: data-page مكرر ${pageId}`);
    seen.add(pageId);
    assert.ok(doc.title.trim(), `${file}: title مفقود`);
    assert.ok(doc.querySelector('main h1'), `${file}: h1 مفقود`);
    assert.equal(doc.querySelectorAll('main').length, 1, `${file}: main أكثر من واحد`);
  }
});

test('عنوان التبويب هو اسم الصفحة فقط، بلا أي اسم تطبيق', () => {
  for (const file of pageFiles) {
    const doc = readPage(file).window.document;
    const h1 = doc.querySelector('main h1').textContent.trim();
    assert.equal(doc.title.trim(), h1, `${file}: العنوان "${doc.title}" لا يطابق اسم الصفحة "${h1}"`);
  }
});

test('لا يوجد أي اسم تطبيق مكتوب في الصفحات أو السكربتات', () => {
  // يُبنى وقت التشغيل حتى لا يوجد الاسم نفسه مكتوباً في المستودع
  const forbidden = ['Demo', 'App'].join(' ');
  const files = [
    ...pageFiles,
    ...readdirSync(path.join(ROOT, 'assets', 'js', 'pages')).map((name) => path.join('assets', 'js', 'pages', name)),
    path.join('assets', 'js', 'config.js'),
  ];
  for (const file of files) {
    const text = readFileSync(path.join(ROOT, file), 'utf8');
    assert.equal(text.includes(forbidden), false, `${file}: ما زال يحتوي على اسم تطبيق`);
  }
});

test('كل صفحة: سكربت module خاص بها موجود', () => {
  for (const file of pageFiles) {
    const doc = readPage(file).window.document;
    const script = doc.querySelector('script[type="module"][src]');
    assert.ok(script, `${file}: لا يوجد سكربت module`);
    const src = script.getAttribute('src');
    assert.ok(existsSync(path.join(ROOT, src)), `${file}: السكربت ${src} غير موجود`);
  }
});

test('كل رابط داخلي في كل صفحة يشير إلى ملف موجود', () => {
  for (const file of pageFiles) {
    const doc = readPage(file).window.document;
    for (const link of all(doc, 'a[href]')) {
      const href = link.getAttribute('href');
      if (href.startsWith('http') || href.startsWith('#') || href.startsWith('mailto:')) continue;
      const target = href.split('#')[0].split('?')[0];
      assert.ok(existsSync(path.join(ROOT, target)), `${file}: الرابط ${href} لا يشير إلى ملف موجود`);
    }
  }
});

test('لا توجد شاشات داخلية أو نوافذ بدل صفحات', () => {
  for (const file of pageFiles) {
    const doc = readPage(file).window.document;
    assert.equal(doc.querySelectorAll('[data-screen]').length, 0, `${file}: يوجد data-screen`);
    const bad = [...doc.querySelectorAll('[class]')].filter((element) =>
      /(^|\s)(overlay|modal|sheet|drawer|screen-switch|page)(\s|$)/.test(element.className));
    assert.equal(bad.length, 0, `${file}: عناصر تشبه الشاشات الداخلية (${bad.map((e) => e.className).join(', ')})`);
  }
});

test('كل زر إجراء له دالة مُصدَّرة في سكربت صفحته', () => {
  for (const file of pageFiles) {
    const doc = readPage(file).window.document;
    const src = doc.querySelector('script[type="module"][src]').getAttribute('src');
    const source = readFileSync(path.join(ROOT, src), 'utf8');
    for (const button of all(doc, '[data-action]')) {
      const name = button.dataset.action;
      const exported = new RegExp(`export\\s+(async\\s+)?(function|const)\\s+${name}\\b`).test(source);
      assert.ok(exported, `${file}: الدالة ${name} غير مُصدَّرة في ${src}`);
      assert.ok(button.textContent.trim(), `${file}: الزر ${name} بدون نص ظاهر`);
    }
  }
});

test('كل صفحة لها ملف اختبار خاص بها', () => {
  for (const file of pageFiles) {
    const doc = readPage(file).window.document;
    const pageId = doc.body.dataset.page;
    const testFile = path.join(ROOT, 'tests', 'pages', `${pageId}.test.mjs`);
    assert.ok(existsSync(testFile), `${file}: لا يوجد اختبار ${testFile}`);
  }
});

import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, existsSync } from 'node:fs';
import path from 'node:path';
import { JSDOM } from 'jsdom';
import { ROOT, EMBED_PAGES } from './helpers/dom.mjs';

const pageFiles = readdirSync(ROOT).filter((name) => name.endsWith('.html') && !EMBED_PAGES.has(name)).sort();
const readPage = (file) => new JSDOM(readFileSync(path.join(ROOT, file), 'utf8'));

// يشمل محتوى <template> لأن الأزرار المتكررة معرَّفة هناك.
const all = (doc, selector) => {
  const found = [...doc.querySelectorAll(selector)];
  for (const template of doc.querySelectorAll('template')) {
    found.push(...template.content.querySelectorAll(selector));
  }
  return found;
};

test('عدد الصفحات ١٨ على الأقل وكلها في الجذر', () => {
  assert.ok(pageFiles.length >= 18, `عدد الصفحات ${pageFiles.length}`);
  assert.ok(pageFiles.includes('index.html'));
});

test('كل صفحة: data-page فريد، وعنوان واحد h1 يطابق عنوان التبويب', () => {
  const seen = new Set();
  for (const file of pageFiles) {
    const doc = readPage(file).window.document;
    const pageId = doc.body.dataset.page;
    assert.ok(pageId, `${file}: data-page مفقود`);
    assert.equal(seen.has(pageId), false, `${file}: data-page مكرر ${pageId}`);
    seen.add(pageId);
    const headings = doc.querySelectorAll('h1');
    assert.equal(headings.length, 1, `${file}: عدد h1 = ${headings.length}`);
    assert.equal(doc.title.trim(), headings[0].textContent.trim(), `${file}: العنوان لا يطابق h1`);
    assert.equal(doc.querySelectorAll('main').length, 1, `${file}: main أكثر من واحد`);
  }
});

test('كل صفحة: سكربت module خاص بها وملف اختبار خاص بها', () => {
  for (const file of pageFiles) {
    const doc = readPage(file).window.document;
    const pageId = doc.body.dataset.page;
    const script = doc.querySelector('script[type="module"][src]');
    assert.ok(script, `${file}: لا يوجد سكربت module`);
    assert.ok(existsSync(path.join(ROOT, script.getAttribute('src'))), `${file}: السكربت غير موجود`);
    assert.ok(existsSync(path.join(ROOT, 'tests', 'pages', `${pageId}.test.mjs`)), `${file}: لا يوجد اختبار`);
  }
});

test('كل رابط داخلي يشير إلى ملف موجود', () => {
  for (const file of pageFiles) {
    const doc = readPage(file).window.document;
    for (const link of all(doc, 'a[href]')) {
      const href = link.getAttribute('href');
      if (href.startsWith('http') || href.startsWith('#') || href.startsWith('mailto:') || href.startsWith('tel:')) continue;
      const target = href.split('#')[0].split('?')[0];
      assert.ok(existsSync(path.join(ROOT, target)), `${file}: الرابط ${href} لا يشير إلى ملف موجود`);
    }
  }
});

test('لا شاشات داخلية ولا نوافذ بدل صفحات', () => {
  for (const file of pageFiles) {
    const doc = readPage(file).window.document;
    assert.equal(doc.querySelectorAll('[data-screen]').length, 0, `${file}: يوجد data-screen`);
    const bad = [...doc.querySelectorAll('[class]')].filter((element) =>
      /(^|\s)(overlay|modal|drawer|screen-switch)(\s|$)/.test(element.className));
    assert.equal(bad.length, 0, `${file}: عناصر تشبه الشاشات الداخلية`);
  }
});

test('كل زر إجراء له دالة مُصدَّرة في سكربت صفحته', () => {
  for (const file of pageFiles) {
    const doc = readPage(file).window.document;
    const src = doc.querySelector('script[type="module"][src]').getAttribute('src');
    const source = readFileSync(path.join(ROOT, src), 'utf8') + readFileSync(path.join(ROOT, 'assets', 'js', 'ui.js'), 'utf8');
    for (const button of all(doc, '[data-action]')) {
      const name = button.dataset.action;
      const exported = new RegExp(`export\\s+(async\\s+)?(function|const)\\s+${name}\\b`).test(source);
      assert.ok(exported, `${file}: الدالة ${name} غير مُصدَّرة في ${src}`);
      assert.ok(button.textContent.trim() || button.getAttribute('aria-label'), `${file}: الزر ${name} بلا نص`);
    }
  }
});

test('كل قالب <template> له id، وكل صفحة تستخدم قوالبها فعلاً', () => {
  for (const file of pageFiles) {
    const doc = readPage(file).window.document;
    for (const template of doc.querySelectorAll('template')) {
      assert.ok(template.id, `${file}: قالب بلا id`);
      const src = doc.querySelector('script[type="module"][src]').getAttribute('src');
      const source = readFileSync(path.join(ROOT, src), 'utf8') + readFileSync(path.join(ROOT, 'assets', 'js', 'ui.js'), 'utf8');
      assert.ok(source.includes(template.id), `${file}: القالب ${template.id} غير مستخدم`);
    }
  }
});

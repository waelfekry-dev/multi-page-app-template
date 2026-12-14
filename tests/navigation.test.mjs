import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { JSDOM } from 'jsdom';
import { ROOT } from './helpers/dom.mjs';

const pageFiles = readdirSync(ROOT).filter((name) => name.endsWith('.html')).sort();
const docs = pageFiles.map((file) => ({ file, doc: new JSDOM(readFileSync(path.join(ROOT, file), 'utf8')).window.document }));

test('التنقل المشترك متطابق في كل الصفحات', () => {
  const sets = docs.map(({ doc }) => [...doc.querySelectorAll('.topnav a')].map((a) => a.getAttribute('href')).sort());
  const first = sets[0];
  for (let index = 1; index < sets.length; index += 1) {
    assert.deepEqual(sets[index], first, `${docs[index].file}: قائمة التنقل مختلفة`);
  }
});

test('كل صفحة فيها طريق للرجوع إلى الرئيسية', () => {
  for (const { file, doc } of docs) {
    const hrefs = [...doc.querySelectorAll('a[href]')].map((a) => a.getAttribute('href'));
    assert.ok(hrefs.includes('index.html'), `${file}: لا يوجد رابط للرئيسية`);
  }
});

test('التنقل كله بروابط <a href> حتى يعمل زر الرجوع في المتصفح', () => {
  for (const { file, doc } of docs) {
    const navs = [...doc.querySelectorAll('[data-nav]')];
    for (const template of doc.querySelectorAll('template')) {
      navs.push(...template.content.querySelectorAll('[data-nav]'));
    }
    for (const element of navs) {
      assert.equal(element.tagName.toLowerCase(), 'a', `${file}: عنصر تنقل ليس رابطاً`);
      assert.ok(element.getAttribute('href'), `${file}: رابط تنقل بدون href`);
    }
    assert.equal(doc.querySelectorAll('[data-href]').length, 0, `${file}: يوجد [data-href]`);
    assert.equal(doc.querySelectorAll('[onclick]').length, 0, `${file}: يوجد onclick داخل الصفحة`);
  }
});

test('سكربتات الصفحات لا تغيّر العنوان ولا تعتمد على الهيستوري اليدوي', () => {
  for (const { file, doc } of docs) {
    const src = doc.querySelector('script[type="module"][src]').getAttribute('src');
    const source = readFileSync(path.join(ROOT, src), 'utf8');
    assert.equal(/pushState|replaceState/.test(source), false, `${file}: السكربت يستخدم pushState`);
    assert.equal(/location\.hash\s*=/.test(source), false, `${file}: السكربت يغيّر الـhash`);
  }
});

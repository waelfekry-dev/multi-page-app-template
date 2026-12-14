import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { JSDOM } from 'jsdom';
import { ROOT } from './helpers/dom.mjs';

const pageFiles = readdirSync(ROOT).filter((name) => name.endsWith('.html')).sort();
const docs = pageFiles.map((file) => ({ file, doc: new JSDOM(readFileSync(path.join(ROOT, file), 'utf8')).window.document }));

const groupOf = (file) => (file.startsWith('owner-') ? 'owner' : file.startsWith('driver-') ? 'driver' : 'customer');

test('شريط التنقل متطابق داخل كل دور، ومختلف بين الأدوار', () => {
  const groups = { customer: [], owner: [], driver: [] };
  docs.forEach(({ file, doc }) => {
    groups[groupOf(file)].push({ file, nav: [...doc.querySelectorAll('.bottomnav a')].map((a) => a.getAttribute('href')) });
  });
  assert.equal(groups.customer[0].nav.length, 5, 'تنقّل العميل يجب أن يكون ٥ وجهات');
  assert.equal(groups.owner[0].nav.length, 4, 'تنقّل صاحب المحل يجب أن يكون ٤ وجهات');
  assert.equal(groups.driver[0].nav.length, 2, 'تنقّل المندوب يجب أن يكون وجهتين');
  for (const role of Object.keys(groups)) {
    for (const entry of groups[role]) {
      assert.deepEqual(entry.nav, groups[role][0].nav, `${entry.file}: قائمة تنقل مختلفة داخل دور ${role}`);
    }
  }
  assert.notDeepEqual(groups.owner[0].nav, groups.customer[0].nav, 'تنقّل صاحب المحل لا يجب أن يطابق تنقّل العميل');
});

test('كل صفحة فيها شريط علوي وطريق للرئيسية', () => {
  for (const { file, doc } of docs) {
    assert.ok(doc.querySelector('.topbar'), `${file}: لا يوجد شريط علوي`);
    const hrefs = [...doc.querySelectorAll('a[href]')].map((a) => a.getAttribute('href'));
    assert.ok(hrefs.includes('index.html'), `${file}: لا يوجد رابط للرئيسية`);
  }
});

test('التنقل كله بروابط <a href> حتى يعمل زر الرجوع', () => {
  for (const { file, doc } of docs) {
    const navs = [...doc.querySelectorAll('[data-nav]')];
    for (const template of doc.querySelectorAll('template')) navs.push(...template.content.querySelectorAll('[data-nav]'));
    for (const element of navs) {
      assert.equal(element.tagName.toLowerCase(), 'a', `${file}: عنصر تنقل ليس رابطاً`);
      assert.ok(element.getAttribute('href'), `${file}: رابط تنقل بلا href`);
    }
    assert.equal(doc.querySelectorAll('[data-href]').length, 0, `${file}: يوجد [data-href]`);
    assert.equal(doc.querySelectorAll('[onclick]').length, 0, `${file}: يوجد onclick`);
  }
});

test('سكربتات الصفحات لا تعتمد على الهيستوري اليدوي ولا تغيّر العنوان', () => {
  for (const { file, doc } of docs) {
    const src = doc.querySelector('script[type="module"][src]').getAttribute('src');
    const source = readFileSync(path.join(ROOT, src), 'utf8');
    assert.equal(/pushState|replaceState/.test(source), false, `${file}: يستخدم pushState`);
    assert.equal(/location\.hash\s*=/.test(source), false, `${file}: يغيّر الـhash`);
  }
});

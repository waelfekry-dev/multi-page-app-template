import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { loadPage, noLoad } from './helpers/dom.mjs';
import { boot } from '../assets/js/ui.js';

const pages = readdirSync(new URL('..', import.meta.url).pathname).filter((f) => f.endsWith('.html'));

test('كل صفحة فيها حماية من الشاشة السوداء (رسالة عربية + إعادة محاولة)', () => {
  assert.ok(pages.length >= 24, 'عدد الصفحات');
  for (const page of pages) {
    const html = readFileSync(new URL(`../${page}`, import.meta.url), 'utf8');
    assert.match(html, /boot-error/, `${page}: مفيش حماية من الشاشة السوداء`);
    assert.match(html, /حصلت مشكلة، جرّب تاني/, `${page}: مفيش رسالة عربية`);
    // الطبقة ما تمنعش اللمس، وما تظهرش على أي خطأ صغير (بس لو الصفحة فاضية بعد ٨ ثواني).
    assert.match(html, /pointer-events:none/, `${page}: الطبقة بتمنع اللمس`);
    assert.match(html, /إعادة المحاولة/, `${page}: مفيش زرار إعادة المحاولة`);
  }
});

test('الصفحة بتتعلّم إنها اشتغلت بعد التهيئة', () => {
  const { document, storage } = loadPage('index.html');
  assert.notEqual(document.documentElement.getAttribute('data-ready'), '1');
  boot(document, storage, 'home');
  assert.equal(document.documentElement.getAttribute('data-ready'), '1');
});

test('الـservice worker بيرد صفحة عربية بدل الفراغ لما النت يقطع', () => {
  const sw = readFileSync(new URL('../sw.js', import.meta.url), 'utf8');
  assert.match(sw, /OFFLINE_HTML/);
  assert.match(sw, /تعذر تحميل المتجر/);
  assert.match(sw, /request\.mode === 'navigate'/);
});

test('الصفحة ما بتبقاش فاضية: زرار إعادة المحاولة بيعمل reload', () => {
  const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  assert.match(html, /location\.reload\(\)/);
});

test('التهيئة ما بتكسرش لو الصفحة اتفتحت من غير شبكة', async () => {
  const { document, storage } = loadPage('help.html');
  const { init } = await import('../assets/js/pages/help.js');
  const total = await init({ document, storage, load: noLoad });
  assert.ok(total > 0);
  assert.equal(document.documentElement.getAttribute('data-ready'), '1');
});

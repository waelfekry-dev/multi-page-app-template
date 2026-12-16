import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { JSDOM } from 'jsdom';
import { ROOT, EMBED_PAGES } from './helpers/dom.mjs';
import { renderDocs } from '../scripts/build.mjs';

function countActions(html) {
  const dom = new JSDOM(html);
  let total = dom.window.document.querySelectorAll('[data-action]').length;
  for (const template of dom.window.document.querySelectorAll('template')) {
    total += template.content.querySelectorAll('[data-action]').length;
  }
  return total;
}

test('جدول الأزرار في docs/BUTTONS.md مطابق للصفحات', async () => {
  const { errors, markdown } = await renderDocs();
  assert.deepEqual(errors, [], `أخطاء البناء:\n${errors.join('\n')}`);
  const committed = await readFile(path.join(ROOT, 'docs', 'BUTTONS.md'), 'utf8');
  assert.equal(committed, markdown, 'docs/BUTTONS.md قديم: شغّل npm run build وارفع الناتج');
});

test('جدول الأزرار يذكر كل زر إجراء بملف كوده', async () => {
  const { markdown } = await renderDocs();
  const rows = markdown.split('\n').filter((line) => line.includes('إجراء داخل الصفحة'));
  const htmlActions = readdirSync(ROOT)
    .filter((name) => name.endsWith('.html') && !EMBED_PAGES.has(name))
    .reduce((total, name) => total + countActions(readFileSync(path.join(ROOT, name), 'utf8')), 0);
  assert.equal(rows.length, htmlActions, `صفوف ${rows.length} مقابل ${htmlActions} زراً`);
  for (const row of rows) {
    assert.match(row, /assets\/js\/(pages\/[a-z-]+|ui)\.js/, `سطر بلا ملف كود: ${row}`);
  }
});

test('جدول الصفحات يذكر الصفحات الثمانية عشر', async () => {
  const { markdown } = await renderDocs();
  const pages = readdirSync(ROOT).filter((name) => name.endsWith('.html') && !EMBED_PAGES.has(name));
  for (const file of pages) {
    assert.ok(markdown.includes(`\`${file}\``), `الصفحة ${file} غير مذكورة في الجدول`);
  }
});

import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { ROOT } from './helpers/dom.mjs';
import { renderDocs } from '../scripts/build.mjs';
import { JSDOM } from 'jsdom';

function countActions(html) {
  const dom = new JSDOM(html);
  let total = dom.window.document.querySelectorAll('[data-action]').length;
  for (const template of dom.window.document.querySelectorAll('template')) {
    total += template.content.querySelectorAll('[data-action]').length;
  }
  return total;
}

test('جدول الأزرار في docs/BUTTONS.md مطابق لما في الصفحات', async () => {
  const { errors, markdown } = await renderDocs();
  assert.deepEqual(errors, [], `أخطاء البناء:\n${errors.join('\n')}`);
  const committed = await readFile(path.join(ROOT, 'docs', 'BUTTONS.md'), 'utf8');
  assert.equal(committed, markdown, 'docs/BUTTONS.md قديم: شغّل npm run build وارفع الناتج');
});

test('جدول الأزرار يذكر كل زر إجراء بملف كوده', async () => {
  const { markdown } = await renderDocs();
  const actionRows = markdown.split('\n').filter((line) => line.includes('إجراء داخل الصفحة'));
  const htmlActions = readdirSync(ROOT)
    .filter((name) => name.endsWith('.html'))
    .reduce((total, name) => total + countActions(readFileSync(path.join(ROOT, name), 'utf8')), 0);
  assert.equal(actionRows.length, htmlActions, `عدد صفوف الأزرار ${actionRows.length} مقابل ${htmlActions} زراً في الصفحات`);
  for (const row of actionRows) {
    assert.match(row, /assets\/js\/pages\/[a-z]+\.js/, `سطر بدون ملف كود: ${row}`);
  }
});

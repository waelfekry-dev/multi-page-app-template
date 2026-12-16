import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { JSDOM } from 'jsdom';
import { ROOT, EMBED_PAGES } from './helpers/dom.mjs';
import { DICT } from '../assets/js/i18n.js';

const pageFiles = readdirSync(ROOT).filter((name) => name.endsWith('.html') && !EMBED_PAGES.has(name));

test('كل مفتاح ترجمة مستخدم في الصفحات موجود في العربي والإنجليزي', () => {
  const keys = new Set();
  for (const file of pageFiles) {
    const doc = new JSDOM(readFileSync(path.join(ROOT, file), 'utf8')).window.document;
    doc.querySelectorAll('[data-i18n]').forEach((el) => keys.add(el.dataset.i18n));
    doc.querySelectorAll('[data-i18n-ph]').forEach((el) => keys.add(el.dataset.i18nPh));
    doc.querySelectorAll('[data-i18n-aria]').forEach((el) => keys.add(el.dataset.i18nAria));
  }
  assert.ok(keys.size > 10, `عدد المفاتيح ${keys.size}`);
  for (const key of keys) {
    assert.ok(DICT.ar[key], `المفتاح ${key} ناقص في العربية`);
    assert.ok(DICT.en[key], `المفتاح ${key} ناقص في الإنجليزية`);
  }
});

test('قاموسا العربية والإنجليزية لهما نفس المفاتيح', () => {
  assert.deepEqual(Object.keys(DICT.ar).sort(), Object.keys(DICT.en).sort());
});

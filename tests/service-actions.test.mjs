import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import path from 'node:path';
import { ROOT } from './helpers/dom.mjs';

// كل نداء خدمة من الموقع لازم يكون له action منشور فعلاً في الخدمة.
function walk(dir, out = []) {
  readdirSync(dir).forEach((name) => {
    const full = path.join(dir, name);
    if (statSync(full).isDirectory()) walk(full, out);
    else if (name.endsWith('.js')) out.push(full);
  });
  return out;
}

const service = readFileSync(path.join(ROOT, 'apps-script/users.gs'), 'utf8');
const published = new Set([...service.matchAll(/action === '([A-Za-z.]+)'/g)].map((m) => m[1]));
// public.catalog مش من خدمة المستخدمين: ده مشروع «منتجات المتجر» (DATA.catalog في config.js).
// مسموح في القايمة هنا، وله اختباراته في tests/catalog.test.mjs.
const otherServices = new Set(['public.catalog']);

test('كل action بيناديه الموقع موجود في الخدمة', () => {
  const used = new Set();
  walk(path.join(ROOT, 'assets', 'js')).forEach((file) => {
    const source = readFileSync(file, 'utf8');
    [...source.matchAll(/callUsers\(\s*'([A-Za-z.]+)'/g)].forEach((m) => used.add(m[1]));
    [...source.matchAll(/action:\s*'([A-Za-z.]+)'/g)].forEach((m) => used.add(m[1]));
    [...source.matchAll(/[?&]action=([A-Za-z.]+)/g)].forEach((m) => used.add(m[1]));
  });
  assert.ok(used.size >= 5, 'لقينا نداءات الخدمة');
  const missing = [...used].filter((action) => !published.has(action) && !otherServices.has(action));
  assert.deepEqual(missing, [], `actions بيناديها الموقع ومش موجودة في الخدمة: ${missing.join(', ')}`);
});

test('الخدمة بترد رسالة عربية واضحة لأي action مش معروف (مفيش كلام تقني)', () => {
  assert.doesNotMatch(service, /action غير معروف/);
  assert.match(service, /الخدمة مافيهاش الطلب ده/);
});

import test from 'node:test';
import { EMBED_PAGES } from './helpers/dom.mjs';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { APP } from '../assets/js/config.js';

const ROOT = path.resolve(import.meta.dirname, '..');
const manifest = JSON.parse(readFileSync(path.join(ROOT, 'assets/sw-manifest.json'), 'utf8'));
const sw = readFileSync(path.join(ROOT, 'sw.js'), 'utf8');

function walk(dir) {
  const out = [];
  for (const entry of readdirSync(path.join(ROOT, dir), { withFileTypes: true })) {
    const rel = `${dir}/${entry.name}`;
    if (entry.isDirectory()) out.push(...walk(rel));
    else out.push(rel);
  }
  return out;
}

test('قائمة كاش التطبيق فيها كل الصفحات وكل ملفات الكود', () => {
  const pages = readdirSync(ROOT).filter((name) => name.endsWith('.html') && !EMBED_PAGES.has(name));
  pages.forEach((page) => assert.ok(manifest.files.includes(page), `الصفحة ${page} مش في قائمة الكاش`));
  walk('assets/js').filter((file) => file.endsWith('.js')).forEach((file) => {
    assert.ok(manifest.files.includes(file), `الملف ${file} مش في قائمة الكاش`);
  });
  walk('assets/css').filter((file) => file.endsWith('.css')).forEach((file) => {
    assert.ok(manifest.files.includes(file), `الملف ${file} مش في قائمة الكاش`);
  });
});

test('نسخة الـservice worker مربوطة بنسخة التطبيق عشان الكاش يتجدد', () => {
  const version = `${APP.version}-${APP.versionCode}`;
  assert.equal(manifest.version, version);
  assert.ok(sw.includes(`const BUILD = 'v${version}';`), 'BUILD في sw.js مش متزامن مع النسخة');
});

test('ملف الإصدار المنشور للواجهة متزامن مع config', () => {
  const published = JSON.parse(readFileSync(path.join(ROOT, 'version.json'), 'utf8'));
  assert.equal(published.versionName, APP.version);
  assert.equal(published.versionCode, APP.versionCode);
});

test('ملف إصدار الـAPK فيه رابط التطبيق وبصمته', () => {
  const apk = JSON.parse(readFileSync(path.join(ROOT, 'android/version.json'), 'utf8'));
  assert.match(apk.apkUrl, /^https:\/\//);
  assert.match(apk.sha256, /^[a-f0-9]{64}$/);
  assert.ok(Number(apk.versionCode) >= 1);
});

/* ===== الـservice worker: لازم يجيب النسخة الجديدة بدل ما يخدم كاش قديم ===== */

test('الصفحات وملفات الكود بتتجاب من الشبكة أولًا والكاش احتياطي', async () => {
  const { readFileSync } = await import('node:fs');
  const sw = readFileSync(new URL('../sw.js', import.meta.url), 'utf8');
  assert.match(sw, /async function networkFirst\(/, 'فيه استراتيجية شبكة أولًا');
  assert.match(sw, /const NETWORK_FIRST_MS = \d+;/, 'فيها حد زمني للشبكة');
  assert.match(sw, /const page = await networkFirst\(event, request, '\.\/index\.html'\)/, 'الصفحات شبكة أولًا');
  assert.match(sw, /const hit = await networkFirst\(event, request\);/, 'ملفات js/css شبكة أولًا');
  assert.match(sw, /self\.skipWaiting\(\)/, 'التحديث بياخد مكان فورًا');
  assert.match(sw, /self\.clients\.claim\(\)/, 'بيتحكم في الصفحات المفتوحة');
  assert.match(sw, /caches\.delete\(key\)/, 'الكاشات القديمة بتتشال');
});

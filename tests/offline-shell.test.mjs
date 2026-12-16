import test from 'node:test';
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
  const pages = readdirSync(ROOT).filter((name) => name.endsWith('.html'));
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

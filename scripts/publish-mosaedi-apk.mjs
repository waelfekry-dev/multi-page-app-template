#!/usr/bin/env node
// تجهيز نشر APK تطبيق مساعدي على GitHub Pages.
//
// بيعمل حاجتين بس:
//   ١. ينسخ الـAPK لـ mosaedi/mosaedi-release.apk (بعد ما يتأكد إنه APK فعلاً).
//   ٢. يكتب mosaedi/version.json بالمفاتيح اللي تحديث مساعدي بيقراها:
//      versionCode, versionName, apk, url, sha256, notes  (apk و url نفس القيمة).
//
// ممنوع يلمس /android/ — ده بتاع تطبيق العميل.
// السكربت ما بيعملش commit ولا push: ده خطوة منفصلة بقرار.
//
// الاستخدام:
//   node scripts/publish-mosaedi-apk.mjs --apk /path/to/app.apk \
//     --version-code 40021 --version-name 4.0.21 --notes "سطر عربي"
//   node scripts/publish-mosaedi-apk.mjs --verify        # فحص الروابط بعد النشر

import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

const ROOT = path.resolve(import.meta.dirname, '..');
const DIR = path.join(ROOT, 'mosaedi');
const APK_PATH = path.join(DIR, 'mosaedi-release.apk');
const VERSION_PATH = path.join(DIR, 'version.json');
const PUBLIC_BASE = 'https://waelfekry-dev.github.io/multi-page-app-template/mosaedi';

function arg(name, fallback = '') {
  const i = process.argv.indexOf(`--${name}`);
  if (i < 0) return fallback;
  const value = process.argv[i + 1];
  return value && !value.startsWith('--') ? value : fallback;
}

function fail(message) {
  console.error(`✖ ${message}`);
  process.exit(1);
}

function sha256(buffer) {
  return crypto.createHash('sha256').update(buffer).digest('hex');
}

// APK = ملف ZIP فيه AndroidManifest.xml في الجذر.
function looksLikeApk(buffer) {
  if (buffer.length < 1000) return false;
  if (buffer[0] !== 0x50 || buffer[1] !== 0x4b) return false; // PK
  // اسم الملف بيدخل في الـcentral directory في آخر الملف، فبنفحص الأول والآخر.
  const head = buffer.toString('latin1', 0, Math.min(buffer.length, 1024 * 1024));
  const tail = buffer.toString('latin1', Math.max(0, buffer.length - 1024 * 1024));
  return head.includes('AndroidManifest.xml') || tail.includes('AndroidManifest.xml');
}

async function verifyLive() {
  const apkUrl = `${PUBLIC_BASE}/mosaedi-release.apk`;
  const jsonUrl = `${PUBLIC_BASE}/version.json`;
  const stamp = Date.now();
  const apkRes = await fetch(`${apkUrl}?cb=${stamp}`);
  const apkBuf = Buffer.from(await apkRes.arrayBuffer());
  const jsonRes = await fetch(`${jsonUrl}?cb=${stamp}`);
  const manifest = JSON.parse(await jsonRes.text());
  const local = fs.existsSync(VERSION_PATH) ? JSON.parse(fs.readFileSync(VERSION_PATH, 'utf8')) : null;
  const report = {
    apk: {
      url: apkUrl,
      status: apkRes.status,
      contentType: apkRes.headers.get('content-type'),
      bytes: apkBuf.length,
      sha256: sha256(apkBuf),
      isApk: looksLikeApk(apkBuf),
    },
    version: {
      url: jsonUrl,
      status: jsonRes.status,
      versionCode: manifest.versionCode,
      versionName: manifest.versionName,
      apk: manifest.apk,
      url_matches_apk: manifest.url === manifest.apk,
      sha256: manifest.sha256,
      matchesDownloadedFile: manifest.sha256 === sha256(apkBuf),
    },
  };
  if (local) {
    report.version.matchesLocalFile = manifest.sha256 === local.sha256 && manifest.versionCode === local.versionCode;
  }
  console.log(JSON.stringify(report, null, 2));
  const ok = report.apk.status === 200
    && report.apk.isApk
    && /android|octet-stream|zip/i.test(String(report.apk.contentType))
    && report.version.status === 200
    && report.version.url_matches_apk
    && report.version.matchesDownloadedFile;
  if (!ok) fail('الفحص فشل — شوف التفاصيل فوق.');
  console.log('✔ الفحص نجح: الـAPK و version.json متطابقين على الموقع.');
}

async function main() {
  if (process.argv.includes('--verify')) return verifyLive();

  const apkSource = arg('apk');
  const versionCode = arg('version-code');
  const versionName = arg('version-name');
  const notes = arg('notes');
  if (!apkSource) fail('لازم --apk <مسار الملف>');
  if (!versionCode || !/^[0-9]+$/.test(versionCode)) fail('لازم --version-code رقم صحيح');
  if (!versionName) fail('لازم --version-name');
  if (!fs.existsSync(apkSource)) fail(`مش لاقي الملف: ${apkSource}`);

  const buffer = fs.readFileSync(apkSource);
  if (!looksLikeApk(buffer)) fail('الملف ده مش APK سليم (مفيش AndroidManifest.xml جوه).');

  fs.mkdirSync(DIR, { recursive: true });
  fs.writeFileSync(APK_PATH, buffer);

  const apkUrl = `${PUBLIC_BASE}/mosaedi-release.apk`;
  const manifest = {
    versionCode: Number(versionCode),
    versionName,
    apk: apkUrl,
    url: apkUrl,
    sha256: sha256(buffer),
    notes,
  };
  fs.writeFileSync(VERSION_PATH, JSON.stringify(manifest, null, 2) + '\n', 'utf8');

  const mb = (buffer.length / (1024 * 1024)).toFixed(1);
  console.log('✔ اتجهّز للنشر (مفيش commit ولا push):');
  console.log(`  ${path.relative(ROOT, APK_PATH)} — ${buffer.length} بايت (${mb} ميجا)`);
  console.log(`  ${path.relative(ROOT, VERSION_PATH)}`);
  console.log(JSON.stringify(manifest, null, 2));
  console.log('\nبعد الـpush والنشر (٣٠–٧٠ ثانية) شغّل:');
  console.log('  node scripts/publish-mosaedi-apk.mjs --verify');
}

main().catch((err) => fail(err && err.stack ? err.stack : String(err)));

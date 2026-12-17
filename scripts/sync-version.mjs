// مصدر الحقيقة الوحيد لأرقام الإصدار هو assets/js/config.js: APP.version وAPP.versionCode
// (وكذلك APP.legacyVersionCode لتطبيق روز سويتس القديم اللي ليه عدّاد بناء خاص).
// كل رقم إصدار في أي ملف تاني بيتولّد من هنا، وممنوع يتكتب بإيد:
//   package.json
//   android/app/AndroidManifest.xml
//   android/version.json   (فيه بصمة SHA-256 للملف اللي بينزل فعلًا)
//   android/legacy-version.json (فيه بصمة SHA-256 للملف اللي بينزل فعلًا)
// البناء بينده syncVersions() في كل مرة، و`node scripts/sync-version.mjs --check`
// بيتأكد إن الملفات مطابقة من غير ما يكتب حاجة (بيشتغل جوه npm test).
import { readFile, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { access } from 'node:fs/promises';
import path from 'node:path';
import { APP } from '../assets/js/config.js';

export const ROOT = path.resolve(import.meta.dirname, '..');

const PACKAGE_FILE = path.join(ROOT, 'package.json');
const MANIFEST_FILE = path.join(ROOT, 'android', 'app', 'AndroidManifest.xml');
const APK_VERSION_FILE = path.join(ROOT, 'android', 'version.json');
const LEGACY_VERSION_FILE = path.join(ROOT, 'android', 'legacy-version.json');
const APK_FILE = path.join(ROOT, 'android', 'app.apk');
const LEGACY_APK_FILE = path.join(ROOT, 'android', 'legacy-app.apk');

const exists = async (file) => {
  try {
    await access(file);
    return true;
  } catch {
    return false;
  }
};

export const sha256Of = async (file) => {
  const bytes = await readFile(file);
  return createHash('sha256').update(bytes).digest('hex');
};

const readJson = async (file) => JSON.parse(await readFile(file, 'utf8'));
const writeJson = async (file, value) => writeFile(file, `${JSON.stringify(value, null, 2)}\n`, 'utf8');

// نفس الشكل اللي بيكتبه build.mjs، عشان أي كتابة من هنا ما تعملش ضوضاء في الفرق.
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

export async function expectedFiles() {
  const pkg = await readJson(PACKAGE_FILE);
  const manifest = await readFile(MANIFEST_FILE, 'utf8');

  const apkVersion = { ...(await readJson(APK_VERSION_FILE)), versionName: APP.version, versionCode: APP.versionCode };
  if (await exists(APK_FILE)) apkVersion.sha256 = await sha256Of(APK_FILE);

  const legacyVersion = {
    ...(await readJson(LEGACY_VERSION_FILE)),
    versionName: APP.version,
    versionCode: APP.legacyVersionCode,
  };
  if (await exists(LEGACY_APK_FILE)) legacyVersion.sha256 = await sha256Of(LEGACY_APK_FILE);

  return {
    package: { ...pkg, version: APP.version },
    manifest: manifest
      .replace(/android:versionCode="\d+"/, `android:versionCode="${APP.versionCode}"`)
      .replace(/android:versionName="[^"]*"/, `android:versionName="${APP.version}"`),
    apkVersion,
    legacyVersion,
  };
}

// بيرجّع الفروق بين الملفات الحالية والمتوقعة. فاضي = كل حاجة مطابقة.
export async function versionDrift() {
  const want = await expectedFiles();
  const drift = [];
  if (!same(await readJson(PACKAGE_FILE), want.package)) {
    drift.push({ file: 'package.json', detail: `version لازم يبقى ${APP.version}` });
  }
  const manifest = await readFile(MANIFEST_FILE, 'utf8');
  if (manifest !== want.manifest) {
    drift.push({
      file: 'android/app/AndroidManifest.xml',
      detail: `لازم يبقى versionCode=${APP.versionCode} وversionName=${APP.version}`,
    });
  }
  const apkVersion = await readJson(APK_VERSION_FILE);
  if (!same(apkVersion, want.apkVersion)) {
    const keys = Object.keys(want.apkVersion).filter((key) => !same(apkVersion[key], want.apkVersion[key]));
    drift.push({ file: 'android/version.json', detail: `مش مطابق في: ${keys.join(', ')}` });
  }
  const legacyVersion = await readJson(LEGACY_VERSION_FILE);
  if (!same(legacyVersion, want.legacyVersion)) {
    const keys = Object.keys(want.legacyVersion).filter((key) => !same(legacyVersion[key], want.legacyVersion[key]));
    drift.push({ file: 'android/legacy-version.json', detail: `مش مطابق في: ${keys.join(', ')}` });
  }
  return drift;
}

export async function syncVersions() {
  const want = await expectedFiles();
  const written = [];
  if (!same(await readJson(PACKAGE_FILE), want.package)) {
    await writeJson(PACKAGE_FILE, want.package);
    written.push('package.json');
  }
  if ((await readFile(MANIFEST_FILE, 'utf8')) !== want.manifest) {
    await writeFile(MANIFEST_FILE, want.manifest, 'utf8');
    written.push('android/app/AndroidManifest.xml');
  }
  if (!same(await readJson(APK_VERSION_FILE), want.apkVersion)) {
    await writeJson(APK_VERSION_FILE, want.apkVersion);
    written.push('android/version.json');
  }
  if (!same(await readJson(LEGACY_VERSION_FILE), want.legacyVersion)) {
    await writeJson(LEGACY_VERSION_FILE, want.legacyVersion);
    written.push('android/legacy-version.json');
  }
  return written;
}

if (import.meta.filename === process.argv[1]) {
  const check = process.argv.includes('--check');
  if (check) {
    const drift = await versionDrift();
    if (drift.length) {
      drift.forEach((row) => console.error(`✗ ${row.file}: ${row.detail}`));
      console.error('شغّل `npm run version:sync` (أو npm run build) عشان الأرقام تتولّد من config.js.');
      process.exit(1);
    }
    console.log(`كل أرقام الإصدار مطابقة لـ config.js: ${APP.version} (${APP.versionCode}).`);
  } else {
    const written = await syncVersions();
    console.log(
      written.length
        ? `اتزامن الإصدار ${APP.version} (${APP.versionCode}): ${written.join('، ')}`
        : `كل أرقام الإصدار مطابقة أصلًا: ${APP.version} (${APP.versionCode}).`,
    );
  }
}

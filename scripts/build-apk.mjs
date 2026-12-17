// يبني android/app.apk من المصدر بنفس رقم الإصدار اللي في config.js، وينسخه مكان
// الملف اللي بينزل من صفحة التحميل، وبعدها يحدّث بصمة SHA-256 في android/version.json.
// الهدف: الملف اللي في الريبو ما يبقاش نسخة قديمة متجمدة — يتولّد من المصدر في كل إصدار.
// مفتاح التوقيع وكلمة السر برّه الريبو (ROSE_KEYSTORE / ROSE_KEY_PASS_FILE).
import { spawn } from 'node:child_process';
import { copyFile, access } from 'node:fs/promises';
import path from 'node:path';
import { APP } from '../assets/js/config.js';
import { syncVersions, sha256Of } from './sync-version.mjs';

const ROOT = path.resolve(import.meta.dirname, '..');
const ANDROID = path.join(ROOT, 'android');
const BUILT = path.join(ANDROID, 'out', 'app.apk');
const TARGET = path.join(ANDROID, 'app.apk');

const run = (cmd, args, options = {}) =>
  new Promise((resolve, reject) => {
    const child = spawn(cmd, args, { stdio: 'inherit', ...options });
    child.on('error', reject);
    child.on('exit', (code) => (code === 0 ? resolve() : reject(new Error(`${cmd} خرج بكود ${code}`))));
  });

const exists = async (file) => {
  try {
    await access(file);
    return true;
  } catch {
    return false;
  }
};

if (!process.env.JAVA_HOME && (await exists('/home/sandbox/sdk/jdk-17.0.21.1+2/bin/javac'))) {
  process.env.JAVA_HOME = '/home/sandbox/sdk/jdk-17.0.21.1+2';
}
if (process.env.JAVA_HOME) {
  process.env.PATH = `${path.join(process.env.JAVA_HOME, 'bin')}:${process.env.PATH}`;
}

await run('bash', [path.join(ANDROID, 'build-apk.sh'), String(APP.versionCode), APP.version], { cwd: ANDROID });
await copyFile(BUILT, TARGET);
const written = await syncVersions();
const hash = await sha256Of(TARGET);
console.log(`تم بناء android/app.apk: ${APP.version} (${APP.versionCode}) — sha256=${hash}`);
if (written.length) console.log(`اتحدّث: ${written.join('، ')}`);

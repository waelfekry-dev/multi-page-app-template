// البناء: يتحقق من كل صفحة وزر، ويولّد جدول الأزرار من ملفات الصفحات نفسها.
import { readFile, writeFile, readdir, access } from 'node:fs/promises';
import path from 'node:path';
import { JSDOM } from 'jsdom';
import { APP } from '../assets/js/config.js';

export const ROOT = path.resolve(import.meta.dirname, '..');
const DOCS_FILE = path.join(ROOT, 'docs', 'BUTTONS.md');
const VERSION_FILE = path.join(ROOT, 'version.json');
const SHELL_MANIFEST = path.join(ROOT, 'assets', 'sw-manifest.json');
const SW_FILE = path.join(ROOT, 'sw.js');

const escapeRe = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

async function exists(file) {
  try {
    await access(path.join(ROOT, file));
    return true;
  } catch {
    return false;
  }
}

// صفحة معاينة الهيدر مش صفحة متجر: تطبيق المالك بيحمّلها في WebView، مالهاش h1 ولا أزرار،
// فما تدخلش جداول الصفحات والأزرار في docs/BUTTONS.md.
const EMBED_PAGES = new Set(['header-render.html']);

export async function pageFiles() {
  const entries = await readdir(ROOT);
  return entries
    .filter((name) => name.endsWith('.html') && !EMBED_PAGES.has(name))
    .sort((a, b) => (a === 'index.html' ? -1 : b === 'index.html' ? 1 : a.localeCompare(b)));
}

export function labelOf(element) {
  const heading = element.querySelector('h1, h2, h3, h4');
  if (heading) return heading.textContent.replace(/\s+/g, ' ').trim();
  const clone = element.cloneNode(true);
  clone.querySelectorAll('.dot, [data-cart-badge], [data-fav-badge], [data-notif-badge]').forEach((node) => node.remove());
  const text = clone.textContent.replace(/\s+/g, ' ').trim();
  const aria = element.getAttribute('aria-label');
  // زر بأيقونة أو رمز فقط: الاسم الظاهر من aria-label
  if (aria && text.length < 3) return aria;
  return text;
}

// عناصر الصفحة، بما فيها الأزرار الموجودة داخل قوالب <template> (الصفوف المتكررة).
export function elementsOf(doc, selector) {
  const found = [...doc.querySelectorAll(selector)];
  for (const template of doc.querySelectorAll('template')) {
    found.push(...template.content.querySelectorAll(selector));
  }
  return found;
}

function routeOf(href) {
  return href.split('#')[0].split('?')[0];
}

export async function collect() {
  const files = await pageFiles();
  const pages = [];
  const errors = [];
  const seenPages = new Set();

  for (const file of files) {
    const html = await readFile(path.join(ROOT, file), 'utf8');
    const dom = new JSDOM(html);
    const doc = dom.window.document;

    const pageId = doc.body?.dataset.page || '';
    if (!pageId) errors.push(`${file}: لا يوجد data-page على body`);
    if (pageId && seenPages.has(pageId)) errors.push(`${file}: data-page مكرر (${pageId})`);
    seenPages.add(pageId);

    const title = (doc.title || '').trim();
    if (!title) errors.push(`${file}: لا يوجد <title>`);

    const headings = doc.querySelectorAll('h1');
    const h1 = (headings[0]?.textContent || '').trim();
    if (!h1) errors.push(`${file}: لا يوجد <h1>`);
    if (headings.length !== 1) errors.push(`${file}: عدد عناوين h1 = ${headings.length} (المطلوب 1)`);
    if (h1 && title && title !== h1) errors.push(`${file}: عنوان التبويب "${title}" لا يطابق عنوان الصفحة "${h1}"`);

    const mainCount = doc.querySelectorAll('main').length;
    if (mainCount !== 1) errors.push(`${file}: عدد عناصر main = ${mainCount} (المطلوب 1)`);

    const script = doc.querySelector('script[type="module"][src]')?.getAttribute('src') || '';
    if (!script) errors.push(`${file}: لا يوجد سكربت module`);
    else if (!(await exists(script))) errors.push(`${file}: ملف السكربت غير موجود (${script})`);

    const testFile = `tests/pages/${pageId}.test.mjs`;
    if (!(await exists(testFile))) errors.push(`${file}: لا يوجد اختبار للصفحة (${testFile})`);

    const sharedSource = await readFile(path.join(ROOT, 'assets', 'js', 'ui.js'), 'utf8');
    const pageSource = script && (await exists(script)) ? await readFile(path.join(ROOT, script), 'utf8') : '';

    for (const template of doc.querySelectorAll('template')) {
      if (!template.id) errors.push(`${file}: يوجد <template> بدون id`);
    }

    const links = elementsOf(doc, '[data-nav]').map((element) => {
      if (element.tagName.toLowerCase() !== 'a') {
        errors.push(`${file}: عنصر data-nav ليس رابط <a> (${element.tagName.toLowerCase()})`);
      }
      const href = element.getAttribute('href') || '';
      if (!href) errors.push(`${file}: رابط data-nav بدون href`);
      else if (!(href.startsWith('http')) && !(files.includes(routeOf(href)))) {
        errors.push(`${file}: الرابط ${href} لا يشير إلى صفحة موجودة`);
      }
      const inNav = Boolean(element.closest('.topbar, .bottomnav'));
      return { label: labelOf(element), href, page: element.dataset.page || '', code: file, inNav };
    });

    const actions = elementsOf(doc, '[data-action]').map((element) => {
      const name = element.dataset.action;
      if (!name) errors.push(`${file}: data-action بدون اسم`);
      if (!labelOf(element)) errors.push(`${file}: زر ${name} بدون نص ظاهر`);
      const pattern = new RegExp(`export\\s+(async\\s+)?(function|const)\\s+${escapeRe(name)}\\b`);
      const inPage = pattern.test(pageSource);
      const inShared = pattern.test(sharedSource);
      if (!inPage && !inShared) errors.push(`${file}: الدالة ${name} غير موجودة في ${script} ولا في assets/js/ui.js`);
      return { label: labelOf(element), name, code: inPage ? script : 'assets/js/ui.js', page: pageId };
    });

    if (elementsOf(doc, '[data-href]').length) errors.push(`${file}: يوجد [data-href] — التنقل يجب أن يكون بروابط <a href>`);

    pages.push({ file, pageId, title, h1, script, testFile, links, actions });
  }

  return { pages, errors };
}

function row(cells) {
  return `| ${cells.join(' | ')} |`;
}

export async function renderDocs() {
  const { pages, errors } = await collect();
  if (errors.length) return { errors, markdown: '' };

  const key = (link) => `${link.label}\u0000${link.href}`;
  // التنقل المشترك = روابط شريط التنقل العلوي، وهي نفسها في كل الصفحات.
  const shared = pages
    .map((page) => new Set(page.links.filter((link) => link.inNav).map(key)))
    .reduce((acc, set) => new Set([...acc].filter((item) => set.has(item))));

  const sharedLinks = pages[0].links.filter((link) => link.inNav && shared.has(key(link)));

  const lines = [];
  lines.push('# جدول الأزرار والصفحات');
  lines.push('');
  lines.push('هذا الملف مُولَّد آلياً بأمر `npm run build` من ملفات الصفحات نفسها. لا تعدّله بيدك: أي تعديل يدوي سيمسحه البناء التالي، والاختبار `tests/docs.test.mjs` سيفشل إذا كان الملف غير مطابق.');
  lines.push('');
  lines.push(`عدد الصفحات: ${pages.length} — أزرار التنقل المشترك: ${sharedLinks.length} — أزرار داخل الصفحات: ${pages.reduce((n, p) => n + p.links.filter((l) => !l.inNav).length + p.actions.length, 0)}`);
  lines.push('');
  lines.push('## الصفحات');
  lines.push('');
  lines.push(row(['الصفحة', 'المسار', 'العنوان', 'ملف الصفحة', 'ملف الكود', 'ملف الاختبار']));
  lines.push(row(['---', '---', '---', '---', '---', '---']));
  for (const page of pages) {
    const route = page.file === 'index.html' ? '/' : `/${page.file}`;
    lines.push(row([`\`${page.pageId}\``, route, page.title, `\`${page.file}\``, `\`${page.script}\``, `\`${page.testFile}\``]));
  }
  lines.push('');
  lines.push('## التنقل المشترك (يظهر في كل الصفحات)');
  lines.push('');
  lines.push(row(['الزر (النص الظاهر)', 'النوع', 'المسار', 'ملف الكود']));
  lines.push(row(['---', '---', '---', '---']));
  const seenShared = new Set();
  for (const link of sharedLinks) {
    const line = row([link.label, 'رابط صفحة', `\`${link.href}\``, 'HTML في كل صفحة']);
    if (seenShared.has(line)) continue;
    seenShared.add(line);
    lines.push(line);
  }
  lines.push('');
  lines.push('## أزرار كل صفحة');
  lines.push('');
  lines.push(row(['الصفحة', 'الزر (النص الظاهر)', 'النوع', 'المسار / الوظيفة', 'ملف الكود']));
  lines.push(row(['---', '---', '---', '---', '---']));
  const seenRows = new Set();
  for (const page of pages) {
    const pageRows = [
      ...page.links
        .filter((item) => !item.inNav)
        .map((link) => [`\`${page.file}\``, link.label, 'رابط صفحة', `\`${link.href}\``, `\`${page.file}\``]),
      ...page.actions.map((action) => [`\`${page.file}\``, action.label, 'إجراء داخل الصفحة', `\`${action.name}()\``, `\`${action.code}\``]),
    ];
    for (const cells of pageRows) {
      const line = row(cells);
      if (seenRows.has(line)) continue;
      seenRows.add(line);
      lines.push(line);
    }
  }
  lines.push('');
  lines.push('ملاحظة: الأزرار المعرَّفة داخل `<template>` في صفحتها تُبنى مرة لكل عنصر أو سطر، ومسارها يتغيّر بالمعرّف (مثل `item.html?id=demo-1`).');
  lines.push('');
  return { errors: [], markdown: `${lines.join('\n')}\n` };
}

export async function build({ write = true } = {}) {
  const { errors, markdown } = await renderDocs();
  if (errors.length) return { ok: false, errors };
  if (write) {
    await writeFile(DOCS_FILE, markdown, 'utf8');
  }
  return { ok: true, errors: [], markdown };
}

if (process.argv[1] && path.resolve(process.argv[1]) === import.meta.filename) {
  const result = await build();
  if (!result.ok) {
    console.error('فشل البناء:');
    result.errors.forEach((error) => console.error(` - ${error}`));
    process.exit(1);
  }
  await writeVersionFile();
  const shell = await writeShellManifest();
  console.log(`تم البناء: ${await pageFiles().then((files) => files.length)} صفحة، والجدول محدّث في docs/BUTTONS.md، وversion.json محدّث، وقائمة الكاش ${shell.files.length} ملف`);
}

// قائمة ملفات التطبيق للكاش: الـservice worker بينزّلها كلها عشان التطبيق يفتح من غير نت.
async function walkFiles(dir, filter) {
  const out = [];
  let entries = [];
  try { entries = await readdir(path.join(ROOT, dir), { withFileTypes: true }); } catch { return out; }
  for (const entry of entries.sort((a, b) => a.name.localeCompare(b.name))) {
    const rel = `${dir}/${entry.name}`;
    if (entry.isDirectory()) out.push(...await walkFiles(rel, filter));
    else if (filter(entry.name)) out.push(rel);
  }
  return out;
}

export async function writeShellManifest() {
  const files = [...await pageFiles()];
  files.push(...await walkFiles('assets/js', (name) => name.endsWith('.js')));
  files.push(...await walkFiles('assets/css', (name) => name.endsWith('.css')));
  for (const extra of ['assets/favicon.svg', 'manifest.webmanifest']) {
    if (await exists(extra)) files.push(extra);
  }
  const unique = Array.from(new Set(files));
  const version = `${APP.version}-${APP.versionCode}`;
  await writeFile(SHELL_MANIFEST, `${JSON.stringify({ version, files: unique }, null, 2)}\n`, 'utf8');
  // رقم البناء جوه الـservice worker: بيتغير مع كل إصدار عشان الكاش يتجدد تلقائي.
  try {
    const sw = await readFile(SW_FILE, 'utf8');
    const next = sw.replace(/const BUILD = '[^']*';/, `const BUILD = 'v${version}';`);
    if (next !== sw) await writeFile(SW_FILE, next, 'utf8');
  } catch { /* sw.js مش موجود */ }
  return { version, files: unique };
}

// ملف الإصدار المنشور للواجهة: مصدره الوحيد assets/js/config.js
export async function writeVersionFile() {
  const payload = {
    versionName: APP.version,
    versionCode: APP.versionCode,
    releasedAt: APP.releasedAt || '',
    notes: Array.isArray(APP.releaseNotes) ? APP.releaseNotes : [],
  };
  await writeFile(VERSION_FILE, `${JSON.stringify(payload, null, 2)}\n`, 'utf8');
  // رقم الـAPK بيتبع نفس رقم الويب تلقائيًا: مفيش رقم إصدار مكتوب بإيد.
  // الـAPK غلاف WebView بيفتح الموقع الحي، فمحتواه دايمًا محدّث — الرقم بس اللي لازم يتحرك.
  try {
    const apkFile = path.join(ROOT, 'android/version.json');
    const apk = JSON.parse(await readFile(apkFile, 'utf8'));
    const next = { ...apk, versionName: APP.version, versionCode: APP.versionCode };
    await writeFile(apkFile, `${JSON.stringify(next, null, 2)}\n`, 'utf8');
  } catch { /* مفيش ملف APK */ }
  return payload;
}

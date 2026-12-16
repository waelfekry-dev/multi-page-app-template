#!/usr/bin/env node
// يبني نسخة صفحة واحدة من معاينة الهيدر (CSS + JS مضمّنين) عشان تتقدّم من خدمة Apps Script
// نفسها على ?page=header-render، من غير ما تحتاج GitHub Pages ولا ملفات خارجية.
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const read = (p) => readFileSync(path.join(ROOT, p), 'utf8');

// الموديولات بتتحوّل لسكربت واحد: بنشيل import/export وبنجمع بالترتيب (config قبل render).
function flatten(file) {
  return read(file)
    .replace(/^import\s+\{[\s\S]*?\}\s+from\s+'[^']*';\s*$/gm, '')
    .replace(/^import\s+'[^']*';\s*$/gm, '')
    .replace(/^export\s+\{[^}]*\};\s*$/gm, '')
    .replace(/^export\s+/gm, '');
}

const css = read('assets/css/app.css');
const js = `${flatten('assets/js/header-config.js')}\n${flatten('assets/js/header-render.js')}`;
const page = read('header-render.html');

// كود الصفحة نفسه (اللي جوه type="module") بيلغي استيراده لأن الدوال بقت في نفس السكربت.
const pageCode = (() => {
  const match = page.match(/<script type="module">([\s\S]*?)<\/script>/);
  if (!match) throw new Error('مفيش سكربت الموديول في header-render.html');
  return match[1].replace(/^\s*import\s+\{[\s\S]*?\}\s+from\s+'[^']*';\s*$/gm, '');
})();

const style = page.match(/<style>([\s\S]*?)<\/style>/);
const body = page.match(/<body[^>]*>([\s\S]*?)<\/body>/);
if (!style || !body) throw new Error('الصفحة مش بالشكل المتوقع');

const html = `<!doctype html>
<html lang="ar" dir="rtl">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline' https://fonts.googleapis.com; font-src https://fonts.gstatic.com data:; img-src data: blob: https://drive.google.com https://lh3.googleusercontent.com https://*.googleusercontent.com; script-src 'unsafe-inline'; connect-src https://script.google.com https://script.googleusercontent.com">
<title>معاينة هيدر المتجر</title>
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Noto+Sans+Arabic:wght@400;600;700;800&display=swap">
<style>
${css}
${style[1]}
</style>
</head>
<body data-page="header-preview">
${body[1].replace(/<script type="module">[\s\S]*?<\/script>/, '')}
<script>
${js}
${pageCode}
</script>
</body>
</html>
`;
writeFileSync(path.join(ROOT, 'apps-script/header-render.html'), html);
console.log(`apps-script/header-render.html: ${Math.round(html.length / 1024)} كيلوبايت`);

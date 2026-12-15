import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { ROOT } from './helpers/dom.mjs';

const css = readFileSync(path.join(ROOT, 'assets', 'css', 'app.css'), 'utf8');
const ui = readFileSync(path.join(ROOT, 'assets', 'js', 'ui.js'), 'utf8');

function block(selector) {
  const start = css.indexOf(`${selector} {`);
  assert.notEqual(start, -1, `لا توجد قاعدة ${selector}`);
  const end = css.indexOf('}', start);
  return css.slice(start, end);
}

test('المحتوى محجوز له أسفل الشاشة بمقدار ارتفاع شريط التنقل وبعده عن الحافة', () => {
  const app = block('.app');
  assert.match(app, /padding:[^;]*var\(--nav-h\)[^;]*var\(--nav-offset\)/, 'حشوة .app لا تحسب شريط التنقل');
});

test('شريط التنقل يستخدم متغيّر البعد عن الحافة', () => {
  assert.match(block('.bottomnav'), /bottom:\s*var\(--nav-offset\)/);
});

test('التوست يظهر فوق شريط التنقل لا فوقه', () => {
  const toast = block('.toast');
  assert.match(toast, /bottom:[^;]*var\(--nav-h\)[^;]*var\(--nav-offset\)/, 'التوست قد يغطي شريط التنقل');
});

test('للجوال والكمبيوتر بُعدان مختلفان لشريط التنقل', () => {
  assert.match(css, /--nav-offset:\s*12px/);
  assert.match(css, /:root \{ --nav-offset: 34px; \}/);
});

test('العناصر المخفية بـhidden لا يظهرها CSS', () => {
  assert.match(css, /\[hidden\]\s*\{\s*display:\s*none\s*!important;\s*\}/, 'لا توجد قاعدة [hidden]');
});

test('عنوان الهيدر: مفيش قص بالنقط، وفي دالة بتصغّر الخط لو العنوان طويل', () => {
  const rule = css.match(/\.topbar-title\s*\{[^}]*\}/)?.[0] || '';
  assert.ok(rule, 'قاعدة .topbar-title موجودة');
  assert.doesNotMatch(rule, /text-overflow:\s*ellipsis/, 'العنوان مش بيتقص بنقط');
  assert.doesNotMatch(rule, /overflow:\s*hidden/, 'العنوان مش مخفي');
  assert.match(ui, /export function fitTopbarTitle/, 'دالة ضبط حجم العنوان موجودة');
  assert.match(ui, /fitTopbarTitle\(doc\)/, 'الضبط بيتنفذ مع boot');
});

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
  // الشريط بيقعد فوق المنطقة الآمنة (safe-area) في الموبايلات اللي فيها شريط إيماءات.
  assert.match(block('.bottomnav'), /bottom:\s*calc\(var\(--nav-offset\)\s*\+\s*env\(safe-area-inset-bottom/);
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
  assert.match(rule, /overflow:\s*hidden/, 'العنوان مقصوص عند حد الصندوق مش بيرسم فوق الأيقونات');
  assert.match(rule, /font-size:\s*clamp\(/, 'حجم خط العنوان بيتغيّر مع عرض الشاشة');
  assert.match(ui, /export function fitTopbarTitle/, 'دالة ضبط حجم العنوان موجودة');
  assert.match(ui, /fitTopbarTitle\(doc\)/, 'الضبط بيتنفذ مع boot');
});

test('الشريط العلوي: أيقونات ما تزحمش العنوان على الشاشات الضيقة', () => {
  const actions = css.match(/\.topbar-actions\s*\{[^}]*\}/)?.[0] || '';
  assert.match(actions, /flex:\s*0 0 auto/, 'أيقونات الشريط ما تتقلّصش على حساب العنوان');
  const title = css.match(/\.topbar-title\s*\{[^}]*\}/)?.[0] || '';
  assert.match(title, /overflow:\s*hidden/, 'العنوان ما يرسمش فوق الأيقونات');
  const narrow = css.match(/@media \(max-width: 420px\)\s*\{[\s\S]*?\n\}/)?.[0] || '';
  assert.match(narrow, /\.topbar \.icon-btn/, 'فيه تصغير للأيقونات على الشاشات الضيقة');
  assert.match(ui, /addEventListener\('resize', \(\) => fitTopbarTitle\(doc\)\)/, 'العنوان بيتظبط تاني مع تغيير العرض');
});

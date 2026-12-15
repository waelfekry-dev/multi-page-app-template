import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const css = readFileSync(new URL('../assets/css/app.css', import.meta.url), 'utf8');

test('الشريط الأصفر بيتحرك حتى مع «تقليل الحركة»', () => {
  const block = css.slice(css.lastIndexOf('@media (prefers-reduced-motion: reduce)'));
  const stripRule = block.split('}').find((part) => part.includes('.strip-track'));
  assert.ok(stripRule, 'لازم قاعدة للشريط جوه بلوك تقليل الحركة');
  assert.match(stripRule, /animation-name:\s*strip-marquee\s*!important/, 'اسم الحركة لازم يترجع بـ !important');
  assert.match(stripRule, /animation-duration:\s*60s\s*!important/);
});

test('حركة الشريط الأساسية موجودة', () => {
  assert.match(css, /@keyframes strip-marquee/);
  assert.match(css, /\.strip-track \{[^}]*animation: strip-marquee/);
});

test('صندوق الشريط ltr عشان النص يدخل جوه الشاشة مع الحركة السالبة', () => {
  const rule = css.slice(css.indexOf('.strip-marquee'), css.indexOf('.strip-marquee') + 400);
  assert.match(rule, /direction:\s*ltr/, 'من غير direction: ltr النص بيطلع بره الصندوق في RTL');
});

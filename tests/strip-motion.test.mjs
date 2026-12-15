import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const css = readFileSync(new URL('../assets/css/app.css', import.meta.url), 'utf8');

// الشريط الأصفر بقى نص ثابت في سطر واحد: مفيش حركة بتقطّع الكلام.
test('الشريط الأصفر مفيش فيه حركة (النص ثابت في سطر واحد)', () => {
  assert.doesNotMatch(css, /@keyframes strip-marquee/, 'مفيش أنيميشن للشريط');
  const rule = css.slice(css.indexOf('.strip-track'), css.indexOf('.strip-track') + 300);
  assert.doesNotMatch(rule, /animation:/, 'المسار ما بيتحركش لوحده');
  assert.match(rule, /width:\s*max-content/);
});

test('الشريط الأصفر بيتقص بأمان: سطر واحد + سحب بالإصبع', () => {
  const box = css.slice(css.indexOf('.strip-marquee'), css.indexOf('.strip-marquee') + 400);
  assert.match(box, /overflow-x:\s*auto/, 'النص الطويل بيتسحب بالإصبع');
  const item = css.slice(css.indexOf('.strip-item'), css.indexOf('.strip-item') + 200);
  assert.match(item, /white-space:\s*nowrap/);
  assert.match(item, /text-overflow:\s*ellipsis/);
});

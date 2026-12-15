import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const css = readFileSync(new URL('../assets/css/app.css', import.meta.url), 'utf8');

// الشريط الأصفر بيتحرك حركة ناعمة مستمرة، وبيوقف لو المستخدم لمسه.
test('الشريط الأصفر فيه حركة مستمرة ناعمة', () => {
  assert.match(css, /@keyframes stripScroll/, 'فيه أنيميشن للشريط');
  const rule = css.slice(css.indexOf('.strip-track.strip-run'), css.indexOf('.strip-track.strip-run') + 200);
  assert.match(rule, /animation:\s*stripScroll/, 'المسار بيتحرك لوحده');
  assert.match(rule, /linear/, 'الحركة بسرعة ثابتة من غير تسريع مفاجئ');
});

test('الحركة بتوقف باللمس وبتحترم إعداد تقليل الحركة', () => {
  const pause = css.slice(css.indexOf('.strip:hover'), css.indexOf('.strip:hover') + 220);
  assert.match(pause, /animation-play-state:\s*paused/, 'وقفة عند اللمس');
  const reduce = css.slice(css.indexOf('prefers-reduced-motion'), css.length);
  assert.match(reduce, /strip-run[^}]*animation:\s*none/, 'مفيش حركة لما النظام يطلب تقليل الحركة');
});

test('النص بيفضل في سطر واحد من غير قطع', () => {
  const item = css.slice(css.indexOf('.strip-item'), css.indexOf('.strip-item') + 200);
  assert.match(item, /white-space:\s*nowrap/);
});

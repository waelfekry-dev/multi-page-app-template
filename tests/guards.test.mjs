import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

// صفحة الطلب وتأكيد الطلب بتستورد من checkout.js، وcheckout.js بيستورد من cart.js.
// لو التهيئة الذاتية اشتغلت في صفحة غير صفحتها، بيطلع خطأ JS في الكونسول.
const guard = (file, page) => {
  const src = readFileSync(new URL(`../assets/js/pages/${file}`, import.meta.url), 'utf8');
  const line = src.split('\n').find((l) => /!globalThis\.__APP_TEST__/.test(l) && /\binit\(\)/.test(l));
  assert.ok(line, `${file}: لازم يكون فيه سطر تهيئة ذاتية`);
  assert.match(line, new RegExp(`dataset\\?\\.page === '${page}'`), `${file}: التهيئة لازم تتقيد بصفحتها (${page})`);
};

test('حراسة التهيئة: cart.js ما يشتغلش إلا في صفحة السلة', () => guard('cart.js', 'cart'));
test('حراسة التهيئة: checkout.js ما يشتغلش إلا في صفحة إتمام الطلب', () => guard('checkout.js', 'checkout'));

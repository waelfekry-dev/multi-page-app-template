import test from 'node:test';
import assert from 'node:assert/strict';
import { loadPage, click, noLoad } from '../helpers/dom.mjs';
import { applySheetData } from '../../assets/js/data/live.js';
import { addToCart, readCart } from '../../assets/js/store.js';
import { init, totals } from '../../assets/js/pages/cart.js';
import { FIXTURE_ITEMS as ITEMS } from '../helpers/fixtures.mjs';
import { chooseArea } from '../../assets/js/data/areas.js';

test('السلة: حالة فارغة عند عدم وجود عناصر', async () => {
  const { document, storage } = loadPage('cart.html');
  const lines = await init({ document, storage, load: noLoad });
  assert.equal(lines, 0);
  assert.equal(document.querySelector('#cart-empty').hidden, false);
  assert.match(document.querySelector('#cart-empty').textContent, /السلة فاضية/);
});

test('السلة: تعرض الأسطر والإجمالي مع التوصيل', async () => {
  const { document, storage } = loadPage('cart.html');
  addToCart(storage, 'p-01', 2);
  addToCart(storage, 'p-02', 1);
  const lines = await init({ document, storage, load: noLoad });

  assert.equal(lines, 2);
  assert.equal(document.querySelectorAll('#cart-lines .cart-line').length, 2);
  assert.equal(totals(storage).subtotal, 320 * 2 + 180);
  const ar = (n) => String(n).replace(/[0-9]/g, (d) => '٠١٢٣٤٥٦٧٨٩'[d]);
  assert.equal(document.querySelector('#sum-total').textContent, `${ar(320 * 2 + 180 + 25)} ج.م`);
});

test('السلة: زيادة وتقليل الكمية', async () => {
  const { dom, document, storage } = loadPage('cart.html');
  addToCart(storage, 'p-01', 1);
  await init({ document, storage, load: noLoad });

  click(dom, document.querySelector('#cart-lines [data-action="incLine"]'));
  assert.equal(readCart(storage)[0].qty, 2);
  click(dom, document.querySelector('#cart-lines [data-action="decLine"]'));
  assert.equal(readCart(storage)[0].qty, 1);
});

test('السلة: «تفريغ السلة» رابط لصفحته المستقلة', async () => {
  const { document, storage } = loadPage('cart.html');
  addToCart(storage, 'p-04', 1);
  await init({ document, storage, load: noLoad });
  const link = document.querySelector('main a[href="empty-cart.html"]');
  assert.ok(link, 'الزرار بقى رابط لصفحة تفريغ السلة');
  assert.equal(readCart(storage).length, 1, 'مفيش تفريغ من صفحة السلة');
});

test('السلة: صنف من غير سعر ما بيتكتبش 0.00 والتوصيل بيظهر', async () => {
  const { document, storage } = loadPage('cart.html');
  applySheetData({ categories: [{ id: 'clothes', name: 'ملابس' }], items: [...ITEMS, { id: 'x-noprice', name: 'صنف من غير سعر', category: 'clothes', price: 0, unit: 'كيلو' }], offers: [], ads: [], settings: {}, orders: [] });
  try {
    addToCart(storage, 'x-noprice', 1);
    await init({ document, storage, load: noLoad });
    assert.match(document.querySelector('#cart-lines [data-field="price"]').textContent, /عند الطلب/);
    // «المجموع» ما يطلعش ٠ ج.م كأنه سعر حقيقي والصنف سعره لسه ما اتحددش.
    assert.equal(document.querySelector('#sum-subtotal').textContent, 'بيتحدد عند التأكيد');
    assert.equal(document.querySelector('#sum-delivery').textContent, '٢٥ ج.م');
    // صنف من غير سعر: الإجمالي ما يتكتبش رقم وهمي، بيقول «عند التأكيد».
    assert.equal(document.querySelector('#sum-total').textContent, 'عند التأكيد');
    assert.match(document.querySelector('#unpriced-note').textContent, /بيتحدد عند تأكيد الطلب/);
  } finally {
    ITEMS.pop();
  }
});

test('السلة: التنبيه بيسمّي الصنف اللي اتشال مش بس عدده', async () => {
  const { document, storage } = loadPage('cart.html');
  const items = [
    { id: 'p-a', name: 'إكلير', category: 'c-1', price: 0, photo: '', unit: 'قطعة', rating: 0, desc: '' },
    { id: 'p-b', name: 'كحك العيد', category: 'c-1', price: 30, photo: '', unit: 'قطعة', rating: 0, desc: '' },
  ];
  applySheetData({ categories: [{ id: 'c-1', name: 'قسم', photo: '' }], items });
  addToCart(storage, 'p-a', 2);
  addToCart(storage, 'p-b', 1);
  // الصنف وقف بعد ما كان في السلة.
  applySheetData({ items: [items[0], { ...items[1], unavailable: true }] });
  await init({ document, storage, load: noLoad });
  const notice = document.querySelector('#cart-unavailable');
  assert.equal(notice.hidden, false);
  assert.match(notice.textContent, /كحك العيد/);
  assert.doesNotMatch(notice.textContent, /إكلير/, 'الصنف المتوفر مذكورش في تنبيه الإزالة');
  const names = [...document.querySelectorAll('#cart-lines .title')].map((n) => n.textContent);
  assert.ok(!names.some((n) => /كحك العيد/.test(n)), 'الصنف غير المتوفر مابقاش في السلة');
  assert.ok(names.some((n) => n.includes('إكلير')), 'الصنف المتوفر فضل في السلة');
});

test('السلة الفاضية: مفيش طلب تسجيل دخول قبل ما يكون فيها أصناف', async () => {
  const { document, storage } = loadPage('cart.html');
  // كتالوج خاص بالاختبار، عشان ما يتأثرش بترتيب الاختبارات اللي قبله.
  applySheetData({
    categories: [{ id: 'c-gate', name: 'قسم', photo: '' }],
    items: [{ id: 'z-gate', name: 'بسبوسة', category: 'c-gate', price: 40, photo: '', unit: 'قطعة', rating: 0, desc: '' }],
  });
  await init({ document, storage, load: noLoad });
  const gate = document.querySelector('#cart-gate');
  assert.equal(gate.hidden, true, 'بوابة الدخول مخفية والسلة فاضية');
  assert.equal(gate.textContent.trim(), '');

  addToCart(storage, 'z-gate', 1);
  await init({ document, storage, load: noLoad });
  assert.equal(gate.hidden, false, 'ظهرت لما بقى في السلة صنف');
  assert.match(gate.textContent, /تسجيل الدخول/);
});

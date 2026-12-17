import test from 'node:test';
import assert from 'node:assert/strict';
import { loadPage, noLoad } from '../helpers/dom.mjs';
import { addToCart, signIn } from '../../assets/js/store.js';
import { init as initCart, totals, summaryText } from '../../assets/js/pages/cart.js';
import { init as initCheckout } from '../../assets/js/pages/checkout.js';
import { unitPriceWithOffer, offerIsActive } from '../../assets/js/data/offers.js';
import { applySheetData } from '../../assets/js/data/live.js';
import { chooseArea } from '../../assets/js/data/areas.js';

// عرض زي اللي في تبويب «العروض» بالظبط: نوعه «نسبة» ومكتوب في الشيت type/start/end،
// وبعد التحويل للكتالوج بيبقى kind/starts/ends. الحالتين لازم يحسبوا نفس الخصم.
const RAW_OFFER = { code: '1', name: 'خصم الكنافه', type: 'نسبة', value: '10', scope: 'كل المتجر', target: 'الكل', start: '2026-12-14', end: '2099-12-18', status: 'مفعّل' };
const MAPPED_OFFER = { id: '1', name: 'خصم الكنافه', kind: 'نسبة', value: 10, scope: 'كل المتجر', target: 'الكل', starts: '2026-12-14', ends: '2099-12-18', status: 'مفعّل' };

const CATALOG = {
  categories: [{ id: 'c1', name: 'قسم الكنافة', photo: '', icon: 'box' }],
  items: [{ id: 'k1', name: 'كنافة كريمة', category: 'c1', price: 10, photo: '', unit: 'قطعة', rating: 0, desc: '' }],
};

test('العرض بالنوع «نسبة» بيتحسب في الحالتين: صف الخدمة الخام والمحوّل', () => {
  const item = CATALOG.items[0];
  const raw = unitPriceWithOffer(item, [RAW_OFFER], CATALOG.categories, new Date('2026-12-17T10:00:00Z'));
  assert.equal(raw.price, 9, 'الخصم ١٠٪ على ١٠ = ٩');
  assert.equal(raw.oldPrice, 10);
  const mapped = unitPriceWithOffer(item, [MAPPED_OFFER], CATALOG.categories, new Date('2026-12-17T10:00:00Z'));
  assert.equal(mapped.price, 9, 'الشكل المحوّل بيدي نفس النتيجة');
  assert.equal(mapped.offer.name, 'خصم الكنافه');
});

test('العرض المنتهي ما بيتطبقش في الحالتين', () => {
  const item = CATALOG.items[0];
  const past = new Date('2027-01-05T10:00:00Z');
  assert.equal(unitPriceWithOffer(item, [{ ...RAW_OFFER, end: '2026-12-18' }], CATALOG.categories, past).price, 10);
  assert.equal(unitPriceWithOffer(item, [{ ...MAPPED_OFFER, ends: '2026-12-18' }], CATALOG.categories, past).price, 10);
  assert.equal(offerIsActive({ ...MAPPED_OFFER, ends: '2026-12-18' }, past), false);
});

test('السلة بتعرض الخصم واسم العرض والمجموع قبل الخصم', async () => {
  applySheetData({ ...CATALOG, offers: [{ ...MAPPED_OFFER, ends: '2099-12-18' }] });
  const { document, storage } = loadPage('cart.html');
  addToCart(storage, 'k1', 2);
  await initCart({ document, storage, load: noLoad });

  const sums = totals(storage);
  assert.equal(sums.before, 20, 'المجموع قبل الخصم ٢٠');
  assert.equal(sums.discount, 2, 'الخصم ٢');
  assert.equal(sums.subtotal, 18, 'بعد الخصم ١٨');
  assert.deepEqual(sums.offerNames, ['خصم الكنافه']);

  const row = document.querySelector('#sum-discount');
  assert.equal(row.hidden, false, 'سطر الخصم ظاهر');
  assert.match(row.textContent, /خصم الكنافه/, 'اسم العرض جنب الخصم');
  assert.equal(document.querySelector('#sum-subtotal').textContent, '٢٠ ج.م');
  assert.match(row.textContent, /٢ ج\.م/);
});

test('الشيك أوت بيعرض نفس أرقام السلة مش «عند التأكيد»', async () => {
  applySheetData({ ...CATALOG, offers: [{ ...MAPPED_OFFER, ends: '2099-12-18' }] });
  const { document, storage } = loadPage('checkout.html');
  signIn(storage, { phone: '01000000001', role: 'customer', name: 'عميل' });
  addToCart(storage, 'k1', 1);
  await initCheckout({ document, storage, load: noLoad });

  assert.equal(document.querySelector('#sum-subtotal').textContent, '١٠ ج.م');
  const row = document.querySelector('#sum-discount');
  assert.equal(row.hidden, false);
  assert.match(row.textContent, /١ ج\.م/);
  // الإجمالي رقم نهائي (٩ بعد الخصم + التوصيل)، مش «عند التأكيد».
  assert.notEqual(document.querySelector('#sum-total').textContent, 'عند التأكيد');
  assert.match(document.querySelector('#sum-total').textContent, /٣٤ ج\.م/);
});

test('summaryText: الإجمالي رقم لما التوصيل معروف', () => {
  const texts = summaryText({ subtotal: 18, before: 20, discount: 2, delivery: 25, deliveryKnown: true, unpriced: 0, itemsKnown: true, known: true, total: 43 });
  assert.equal(texts.subtotal, '٢٠ ج.م');
  assert.equal(texts.discount, '- ٢ ج.م');
  assert.equal(texts.delivery, '٢٥ ج.م');
  assert.equal(texts.total, '٤٣ ج.م');
  // التوصيل مش متظبط: بنعرض مجموع الأصناف + كلمة التوصيل، مش «عند التأكيد».
  const unknown = summaryText({ subtotal: 18, before: 20, discount: 2, delivery: 0, deliveryKnown: false, unpriced: 0, itemsKnown: true, known: false, total: 18 });
  assert.equal(unknown.delivery, 'التوصيل يتحدد بالتليفون');
  assert.equal(unknown.total, '18 ج.م + التوصيل');
});

/* ===== عرض مرتبط بصنف أو قسم: لازم يتطابق مع الكتالوج المحوّل (id مش code) ===== */

test('عرض على صنف: بيتطبق لما الكتالوج محوّل (id) زي ما بيتطبق على صف الخدمة (code)', () => {
  const mappedItem = { id: '31', name: 'كنافة مكسرات', category: '3', price: 10 };
  const itemOffer = { id: '2', name: 'كنافه', kind: 'percent', value: 10, scope: 'صنف', target: '31', status: 'مفعّل' };
  const result = unitPriceWithOffer(mappedItem, [itemOffer], [{ id: '3', name: 'قسم الكنافة' }], new Date('2026-12-17T10:00:00Z'));
  assert.equal(result.price, 9);
  assert.equal(result.oldPrice, 10);
  assert.equal(result.offer.name, 'كنافه');
});

test('عرض على قسم: بيتطبق بالقسم المحوّل (id) كمان', () => {
  const mappedItem = { id: '40', name: 'تورتة', category: '3', price: 100 };
  const catOffer = { id: '5', name: 'خصم القسم', kind: 'percent', value: 10, scope: 'قسم', target: '3', status: 'مفعّل' };
  const result = unitPriceWithOffer(mappedItem, [catOffer], [{ id: '3', name: 'قسم الكنافة' }], new Date('2026-12-17T10:00:00Z'));
  assert.equal(result.price, 90);
  assert.equal(result.oldPrice, 100);
});

test('لما فيه خصم: السطر اللي فوق بيقول «المجموع قبل الخصم» عشان الرقم ما يبانش غلط', async () => {
  applySheetData({ ...CATALOG, offers: [{ ...MAPPED_OFFER, ends: '2099-12-18' }] });
  const { document, storage } = loadPage('cart.html');
  addToCart(storage, 'k1', 1);
  await initCart({ document, storage, load: noLoad });
  const label = document.querySelector('#sum-subtotal').parentElement.querySelector('span:first-child');
  assert.equal(label.textContent, 'المجموع قبل الخصم');
  assert.equal(document.querySelector('#sum-subtotal').textContent, '١٠ ج.م');
  // الإجمالي = ٩ بعد الخصم + التوصيل، وهو نفس الأساس اللي سطر الخصم مبني عليه.
  assert.match(document.querySelector('#sum-total').textContent, /^(٩|٣٤) ج\.م$/);
});

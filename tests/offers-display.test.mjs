import test from 'node:test';
import assert from 'node:assert/strict';
import { applyOffers, cairoToday, offerIsActive, unitPriceWithOffer } from '../assets/js/data/offers.js';
import { itemsCountLabel } from '../assets/js/ui.js';

const NOW = new Date('2026-12-16T09:00:00Z');
const ITEMS = [
  { code: '1', name: 'إكلير', price: '10', category: '1' },
  { code: '31', name: 'كنافه', price: '50', category: '2' },
];
const CATS = [{ code: '1', name: 'تورته' }, { code: '2', name: 'كنافه' }];
const STORE_WIDE = { code: '1', name: 'خصم الكنافه', type: 'نسبة', value: '10', scope: 'كل المتجر', target: 'الكل', start: '2026-12-14', end: '2026-12-18', status: 'مفعّل' };

test('العروض: عرض ١٠٪ على كل المتجر بينزل السعر زي الخدمة بالحرف', () => {
  const out = applyOffers(ITEMS, [STORE_WIDE], CATS, NOW);
  assert.equal(out[0].price, 9);
  assert.equal(out[0].oldPrice, 10);
  assert.equal(out[1].price, 45);
  assert.equal(out[0].offer.name, 'خصم الكنافه');
});

test('العروض: العرض المنتهي أو الموقوف مش بيتطبق', () => {
  const expired = { ...STORE_WIDE, end: '2026-12-15' };
  const off = { ...STORE_WIDE, status: 'موقوف' };
  // من غير عرض السعر بيفضل زي ما هو في الكتالوج (نص).
  assert.equal(Number(applyOffers(ITEMS, [expired], CATS, NOW)[0].price), 10);
  assert.equal(Number(applyOffers(ITEMS, [off], CATS, NOW)[0].price), 10);
  assert.equal(offerIsActive(STORE_WIDE, NOW), true);
  assert.equal(offerIsActive(expired, NOW), false);
});

test('العروض: عرض على صنف معيّن بياخد الأولوية على عرض المتجر', () => {
  const itemOffer = { code: '2', name: 'كنافه', type: 'نسبة', value: '20', scope: 'صنف', target: '31', status: 'مفعّل' };
  const priced = unitPriceWithOffer(ITEMS[1], [STORE_WIDE, itemOffer], CATS, NOW);
  assert.equal(priced.price, 40);
  assert.equal(priced.offer.code, '2');
});

test('العروض: قيمة أكبر من السعر أو مساوية ليه ماتنزلش السعر', () => {
  const tooBig = { ...STORE_WIDE, type: 'مبلغ', value: '60' };
  assert.equal(unitPriceWithOffer(ITEMS[1], [tooBig], CATS, NOW).price, 50);
});

test('العروض: التاريخ بيتحسب بتوقيت القاهرة', () => {
  assert.match(cairoToday(new Date('2026-12-16T21:30:00Z')), /^2026-12-1[67]$/);
});

test('عدد الأصناف بالعربي: عنصر واحد، عنصرين، عناصر، عنصرًا', () => {
  assert.equal(itemsCountLabel(1), 'عنصر واحد');
  assert.equal(itemsCountLabel(2), 'عنصرين');
  assert.equal(itemsCountLabel(5), '٥ عناصر');
  assert.equal(itemsCountLabel(12), '١٢ عنصرًا');
});

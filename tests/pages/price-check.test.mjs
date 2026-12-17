import test from 'node:test';
import assert from 'node:assert/strict';
import { compareCartWithCatalog, priceChangeLines, recheckPrices } from '../../assets/js/pages/price-check.js';
import { applySheetData } from '../../assets/js/data/live.js';
import { addToCart } from '../../assets/js/store.js';
import { chooseArea } from '../../assets/js/data/areas.js';

const CATS = [{ id: 'c-1', name: 'شرقي', icon: 'cake', a: '#fff', b: '#eee' }];

function seed(price = 100) {
  applySheetData({
    categories: CATS,
    items: [{ id: 'p-1', name: 'تورتة', category: 'c-1', price, photo: '', unit: 'قطعة', rating: 0, desc: '' }],
    offers: [], ads: [], settings: { delivery: 25 }, orders: [],
  });
}

function mem() {
  const map = new Map();
  return {
    getItem: (key) => (map.has(key) ? map.get(key) : null),
    setItem: (key, value) => map.set(key, String(value)),
    removeItem: (key) => map.delete(key),
  };
}

function catalogFetch(price, available = '1') {
  return async () => ({
    ok: true,
    json: async () => ({
      ok: true,
      data: {
        categories: [{ code: 'c-1', name: 'شرقي' }],
        items: [{ code: 'p-1', name: 'تورتة', category: 'c-1', price: String(price), unit: 'قطعة', available, images: [] }],
        offers: [], ads: [], settings: {},
      },
    }),
  });
}

test('مراجعة السعر: بيطلّع الصنف اللي سعره اتغير بالسعر القديم والجديد', () => {
  seed(100);
  const check = compareCartWithCatalog([{ id: 'p-1', qty: 2 }], [{ id: 'p-1', name: 'تورتة', price: 120, unavailable: false }]);
  assert.equal(check.changed.length, 1);
  assert.equal(check.changed[0].old, 100);
  assert.equal(check.changed[0].new, 120);
  assert.equal(check.blocked.length, 0);
  const lines = priceChangeLines(check);
  assert.equal(lines.length, 1);
  assert.match(lines[0], /تورتة/);
  assert.match(lines[0], /١٢٠/);
  assert.match(lines[0], /١٠٠/);
});

test('مراجعة السعر: صنف خلص أو اتشال من المتجر بيتوقف الطلب', () => {
  seed(100);
  const out = compareCartWithCatalog([{ id: 'p-1', qty: 1 }], [{ id: 'p-1', name: 'تورتة', price: 100, unavailable: true }]);
  assert.equal(out.blocked.length, 1);
  assert.equal(out.blocked[0].why, 'out');
  assert.match(priceChangeLines(out)[0], /خلص من المتجر/);
  const gone = compareCartWithCatalog([{ id: 'p-1', qty: 1 }], [{ id: 'p-2', name: 'حاجة تانية', price: 10 }]);
  assert.equal(gone.blocked[0].why, 'gone');
  assert.match(priceChangeLines(gone)[0], /مش موجود في المتجر/);
});

test('مراجعة السعر: نفس السعر = مفيش تغيير', () => {
  seed(100);
  const same = compareCartWithCatalog([{ id: 'p-1', qty: 3 }], [{ id: 'p-1', name: 'تورتة', price: 100, unavailable: false }]);
  assert.deepEqual(same.changed, []);
  assert.deepEqual(same.blocked, []);
});

test('مراجعة السعر: بترجع السعر الجديد من الخدمة قبل تسجيل الطلب', async () => {
  seed(100);
  const storage = mem();
  addToCart(storage, 'p-1', 1);
  const result = await recheckPrices(storage, { fetchImpl: catalogFetch(120) });
  assert.equal(result.ok, true);
  assert.equal(result.changed.length, 1);
  assert.equal(result.changed[0].new, 120);
});

test('مراجعة السعر: لو الكتالوج مش متاح بنكمّل عادي والسيرفر بيراجع', async () => {
  seed(100);
  const storage = mem();
  addToCart(storage, 'p-1', 1);
  const result = await recheckPrices(storage, { fetchImpl: async () => { throw new Error('offline'); } });
  assert.equal(result.ok, false);
  assert.deepEqual(result.changed, []);
});

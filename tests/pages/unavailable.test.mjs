import test from 'node:test';
import assert from 'node:assert/strict';
import { loadPage, noLoad, click } from '../helpers/dom.mjs';
import { isItemUnavailable, unavailableItems } from '../../assets/js/data/availability.js';
import { mapCatalog, mapProducts } from '../../assets/js/data/sheet.js';
import { addToCart, readCart, signIn } from '../../assets/js/store.js';
import { init } from '../../assets/js/pages/unavailable.js';
import { applySheetData } from '../../assets/js/data/live.js';
import { FIXTURE_ITEMS as ITEMS } from '../helpers/fixtures.mjs';

const CATEGORIES = [{ id: 'c-1', name: 'شرقي', icon: 'cake', a: '#fff', b: '#eee' }];

test('غير متوفر: المهايئ بيفهم البوليان والنص العربي والإنجليزي', () => {
  assert.equal(isItemUnavailable({ available: false }), true);
  assert.equal(isItemUnavailable({ available: 'false' }), true);
  assert.equal(isItemUnavailable({ available: 0 }), true);
  assert.equal(isItemUnavailable({ available: 'غير متوفر' }), true);
  assert.equal(isItemUnavailable({ isAvailable: 'no' }), true);
  assert.equal(isItemUnavailable({ availability: 'out_of_stock' }), true);
  assert.equal(isItemUnavailable({ available: true }), false);
  assert.equal(isItemUnavailable({ available: 'متوفر' }), false);
  assert.equal(isItemUnavailable({}), false);
  assert.equal(isItemUnavailable(null), false);
});

test('غير متوفر: العلم بيوصل من الكتالوج للأصناف', () => {
  const rows = [
    { id: 'p-1', name: 'متوفر', category: 'c-1', price: '10', old_price: '', rating: '', available: true },
    { id: 'p-2', name: 'موقوف', category: 'c-1', price: '20', old_price: '', rating: '', available: false },
  ];
  const items = mapProducts(rows, CATEGORIES);
  assert.equal(items[0].unavailable, undefined);
  assert.equal(items[1].unavailable, true);
  assert.deepEqual(unavailableItems(items).map((i) => i.id), ['p-2']);
});

test('غير متوفر: الصفحة بتعرض الموقوف بس والعدّاد مظبوط', async () => {
  applySheetData({
    categories: CATEGORIES,
    items: [
      { id: 'p-1', name: 'متوفر', category: 'c-1', price: 10, photo: '', unit: 'قطعة', rating: 0, desc: '' },
      { id: 'p-2', name: 'موقوف', category: 'c-1', price: 20, photo: '', unit: 'قطعة', rating: 0, desc: '', unavailable: true },
      { id: 'p-3', name: 'موقوف كمان', category: 'c-1', price: 30, photo: '', unit: 'قطعة', rating: 0, desc: '', unavailable: true },
    ],
    offers: [], ads: [], settings: {}, orders: [],
  });
  const { document, storage } = loadPage('unavailable.html');
  const count = await init({ document, storage, load: noLoad, fetch: null });
  assert.equal(count, 2);
  assert.equal(document.querySelector('#unavailable-count').textContent, '2');
  const cards = document.querySelectorAll('#unavailable .item-card');
  assert.equal(cards.length, 2);
  assert.match(document.querySelector('#unavailable').textContent, /موقوف/);
  assert.equal(/متوفر\b(?!.*كمان)/.test(document.querySelector('#unavailable').textContent), false);
});

test('غير متوفر: الصنف الموقوف مش بيتضاف للسلة', () => {
  applySheetData({
    categories: CATEGORIES,
    items: [{ id: 'p-9', name: 'موقوف', category: 'c-1', price: 20, photo: '', unit: 'قطعة', rating: 0, desc: '', unavailable: true }],
    offers: [], ads: [], settings: {}, orders: [],
  });
  const { storage } = loadPage('unavailable.html');
  const result = addToCart(storage, 'p-9', 1);
  assert.equal(result.ok, false);
  assert.match(result.error, /غير متوفر/);
  assert.deepEqual(readCart(storage), []);
});

test('غير متوفر: الشريط الجانبي فيه بلاطة «غير متوفر حاليًا» تحت المفضلة', async () => {
  applySheetData({
    categories: CATEGORIES,
    items: [
      { id: 'p-1', name: 'متوفر', category: 'c-1', price: 10, photo: '', unit: 'قطعة', rating: 0, desc: '' },
      { id: 'p-2', name: 'موقوف', category: 'c-1', price: 20, photo: '', unit: 'قطعة', rating: 0, desc: '', unavailable: true },
    ],
    offers: [], ads: [], settings: {}, orders: [],
  });
  const { document, storage } = loadPage('items.html');
  await init0(document, storage);
  const rail = document.querySelector('.rail');
  assert.ok(rail, 'الشريط الجانبي موجود');
  const tiles = [...rail.querySelectorAll('a')];
  const favAt = tiles.findIndex((a) => /المفضلة/.test(a.textContent));
  const unAt = tiles.findIndex((a) => /غير متوفر/.test(a.textContent));
  assert.ok(favAt > -1 && unAt === favAt + 1, 'البلاطة بعد المفضلة على طول');
  assert.equal(tiles[unAt].getAttribute('href'), 'unavailable.html');
  assert.equal(tiles[unAt].querySelector('.rail-count').textContent, '1');
});

// تهيئة صفحة العناصر لبناء الشريط الجانبي
async function init0(document, storage) {
  const { boot } = await import('../../assets/js/ui.js');
  boot(document, storage, 'items');
}

test('غير متوفر: الكتالوج بيرفع الحقل available للصنف (1 متوفر / 0 غير متوفر / فاضي متوفر)', () => {
  const payload = {
    data: {
      categories: [{ code: 'c-1', name: 'شرقي' }],
      items: [
        { code: 'a', name: 'متوفر', category: 'c-1', price: '', available: '1' },
        { code: 'b', name: 'موقوف', category: 'c-1', price: '', available: '0' },
        { code: 'c', name: 'بلا حقل', category: 'c-1', price: '' },
      ],
      offers: [], ads: [], settings: {},
    },
  };
  const items = mapCatalog(payload).items;
  assert.equal(items.find((i) => i.id === 'a').unavailable, undefined);
  assert.equal(items.find((i) => i.id === 'b').unavailable, true);
  assert.equal(items.find((i) => i.id === 'c').unavailable, undefined, 'الفاضي يعتبر متوفر');
});

test('غير متوفر: صنف في السلة وقف بعد كده ما بيتحسبش وبيتنبّه عليه', async () => {
  applySheetData({
    categories: CATEGORIES,
    items: [
      { id: 'p-1', name: 'متوفر', category: 'c-1', price: 10, photo: '', unit: 'قطعة', rating: 0, desc: '' },
      { id: 'p-2', name: 'وقف', category: 'c-1', price: 20, photo: '', unit: 'قطعة', rating: 0, desc: '', unavailable: true },
    ],
    offers: [], ads: [], settings: {}, orders: [],
  });
  const { document, storage } = loadPage('cart.html');
  // بنحط السطر مباشرة (زي سلة قديمة اتعملت قبل ما الصنف يتوقف)
  storage.setItem('demo-app:cart', JSON.stringify([{ id: 'p-1', qty: 1 }, { id: 'p-2', qty: 2 }]));
  const { cartLines, unavailableInCart } = await import('../../assets/js/pages/cart.js');
  assert.deepEqual(cartLines(storage).map((l) => l.id), ['p-1']);
  assert.deepEqual(unavailableInCart(storage).map((l) => l.id), ['p-2']);
});

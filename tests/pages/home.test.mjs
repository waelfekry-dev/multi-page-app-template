import test from 'node:test';
import assert from 'node:assert/strict';
import { loadPage, click, noLoad } from '../helpers/dom.mjs';
import { addToCart, writeSettings } from '../../assets/js/store.js';
import { init } from '../../assets/js/pages/home.js';
import { FIXTURE_ITEMS as ITEMS } from '../helpers/fixtures.mjs';
import { FIXTURE_CATEGORIES as CATEGORIES } from '../helpers/fixtures.mjs';
import { applySheetData } from '../../assets/js/data/live.js';
import { chooseArea } from '../../assets/js/data/areas.js';

const reset = () => applySheetData({ ads: [], settings: {} });

test('الرئيسية: البانرات فوق وشبكة «التشكيلة» من غير شبكة تصنيفات', async () => {
  reset();
  const { document, storage } = loadPage('index.html');
  const result = await init({ document, storage, load: noLoad });

  assert.equal(document.querySelector('h1').textContent.trim(), 'الرئيسية');
  assert.equal(result.cards, 8, 'التشكيلة بتعرض ٨ أصناف بس في الرئيسية');
  assert.equal(document.querySelectorAll('#home-items .item-card').length, 8);
  assert.equal(document.querySelector('#home-content').hidden, false);
  assert.equal(document.querySelector('#home-skeleton').hidden, true);
  assert.ok(document.querySelector('#home-slider'), 'البانرات موجودة');
  assert.equal(document.querySelector('#home-categories'), null, 'شبكة التصنيفات اتشالت من الرئيسية');
  const heads = [...document.querySelectorAll('#home-content .section-head h2')].map((h) => h.textContent.trim());
  assert.deepEqual(heads, ['التشكيلة']);
});

test('الرئيسية: من غير إعلانات ولا عروض الشريط والبانرات يختفوا', async () => {
  reset();
  const { document, storage } = loadPage('index.html');
  const result = await init({ document, storage, load: noLoad });
  assert.equal(result.slides, 0, 'مفيش عروض');
  assert.equal(result.strip.count, 0, 'مفيش إعلانات');
  assert.equal(document.querySelector('#home-strip').hidden, true, 'الشريط مختفي');
  assert.equal(document.querySelector('#home-slider').hidden, true, 'البانرات مختفية');
  assert.equal(document.querySelector('#home-dots').hidden, true);
});

test('الرئيسية: الشريط الأصفر بيعرض نصوص الإعلانات بالترتيب في سطر واحد', async () => {
  applySheetData({
    ads: [
      { id: 'a1', text: 'توصيل مجاني فوق 200 جنيه', photo: '', link: '', order: 1 },
      { id: 'a2', text: 'خصم على الكنافة', photo: '', link: '', order: 2 },
    ],
    settings: {},
  });
  const { document, storage } = loadPage('index.html');
  const result = await init({ document, storage, load: noLoad });
  reset();

  assert.equal(result.strip.count, 2);
  const strip = document.querySelector('#home-strip');
  assert.equal(strip.hidden, false);
  const first = strip.querySelector('.strip-item').textContent;
  assert.match(first, /توصيل مجاني فوق 200 جنيه/);
  assert.match(first, /خصم على الكنافة/);
  assert.ok(first.indexOf('توصيل مجاني') < first.indexOf('خصم على الكنافة'), 'الترتيب زي الشيت');
  assert.equal(strip.querySelectorAll('.strip-item').length, 2, 'نسختين من النص للحركة المستمرة');
});

test('الرئيسية: بانرات العروض بالصورة والاسم وقيمة الخصم وبتوصل للصنف أو القسم', async () => {
  applySheetData({
    offers: [
      { id: 'o1', name: 'خصم الكنافة', kind: 'percent', value: 15, scope: 'قسم', target: 'أحذية', photo: 'https://example.test/o1.jpg', desc: '', status: 'مفعّل' },
      { id: 'o2', name: 'تورتة بسعر خاص', kind: 'price', value: 100, scope: 'صنف', target: 'p-01', photo: '', desc: '', status: 'مفعّل' },
      { id: 'o3', name: 'عرض على كل المتجر', kind: 'percent', value: 5, scope: 'كل المتجر', target: 'الكل', photo: '', desc: '', status: 'مفعّل' },
    ],
    settings: {},
  });
  const { document, storage } = loadPage('index.html');
  const result = await init({ document, storage, load: noLoad });
  reset();

  assert.equal(result.slides, 3, 'كل عرض بانر');
  const slides = [...document.querySelectorAll('#home-track .slide')];
  assert.equal(slides.length, 3);
  assert.equal(document.querySelector('#home-slider').hidden, false);
  assert.ok(slides[0].querySelector('.slide-photo'), 'صورة العرض جوه البانر');
  assert.match(slides[0].textContent, /خصم الكنافة/);
  assert.match(slides[0].querySelector('.slide-badge').textContent, /خصم ١٥٪/);
  assert.equal(slides[0].getAttribute('href'), 'category.html?id=shoes', 'عرض القسم يروح لصفحة القسم');
  assert.equal(slides[1].getAttribute('href'), 'item.html?id=p-01', 'عرض الصنف يروح لصفحة الصنف');
  assert.match(slides[1].querySelector('.slide-badge').textContent, /١٠٠ ج\.م/);
  assert.equal(slides[2].getAttribute('href'), 'items.html', 'عرض كل المتجر بلا منتج مطابق يروح للتشكيلة');
  assert.match(slides[0].textContent, /اطلب دلوقتي/);
  assert.equal(document.querySelectorAll('#home-dots i').length, 3);
  assert.deepEqual([...document.querySelectorAll('#home-dots i')].map((dot) => dot.dataset.index), ['0', '١', '2'], 'الدوتس قابلة للضغط');
});

test('الرئيسية: العرض المنتهي مش بيظهر كبانر', async () => {
  applySheetData({
    offers: [
      { id: 'old', name: 'عرض قديم', kind: 'percent', value: 50, scope: 'كل المتجر', target: 'الكل', photo: '', desc: '', starts: '2020-01-01', ends: '2020-02-01', status: 'مفعّل' },
    ],
    settings: {},
  });
  const { document, storage } = loadPage('index.html');
  const result = await init({ document, storage, load: noLoad });
  reset();
  assert.equal(result.slides, 0);
  assert.equal(document.querySelector('#home-slider').hidden, true);
});

test('الرئيسية: عداد السلة يعكس ما في التخزين', async () => {
  const { document, storage } = loadPage('index.html');
  addToCart(storage, 'p-01', 2);
  await init({ document, storage, load: noLoad });
  const badge = document.querySelector('[data-cart-badge]');
  // العداد بيعرض عدد الأصناف، مش مجموع الكميات.
  assert.equal(badge.textContent, '١');
  assert.equal(badge.hidden, false);
});

test('الرئيسية: زر الإضافة على البطاقة يضيف للسلة', async () => {
  const { dom, document, storage } = loadPage('index.html');
  await init({ document, storage, load: noLoad });
  const add = document.querySelector('#home-items [data-action="addToCartFromCard"]');
  click(dom, add);
  assert.deepEqual(JSON.parse(storage.getItem('demo-app:cart')), [{ id: add.dataset.id, qty: 1 }]);
  assert.equal(document.querySelector('#toast').textContent, 'تمت الإضافة إلى السلة');
});

test('الرئيسية: تطبق المظهر الداكن المحفوظ', async () => {
  const { document, storage } = loadPage('index.html');
  writeSettings(storage, { theme: 'dark', lang: 'ar', notifyOffers: true, notifyOrders: true });
  await init({ document, storage, load: noLoad });
  assert.equal(document.documentElement.dataset.theme, 'dark');
});

test('الرئيسية: مفيش قسم عروض ولا شريط إعلانات منفصل، والخصم بيظهر على سعر المنتج', async () => {
  const { document, storage } = loadPage('index.html');
  await init({ document, storage, load: noLoad });
  assert.equal(document.querySelector('#home-ads'), null, 'شريط الإعلانات اتشال من الرئيسية');
  assert.equal(document.querySelector('#home-offers'), null, 'قسم العروض اتشال من الرئيسية');
  assert.equal(document.querySelector('#home-offers-section'), null, 'عنوان قسم العروض اتشال');
  const badge = document.querySelector('#home-items .badge-off');
  assert.ok(badge, 'الخصم لازم يبان على كارت المنتج');
  assert.match(badge.textContent, /خصم/);
});

test('الرئيسية: التشكيلة بتعرض أصناف تصنيف «التشكيله» بس وزرار شوف الكل يروحله', async () => {
  const cats = [...CATEGORIES];
  const items = [...ITEMS];
  applySheetData({
    categories: [
      { id: '7', name: 'التشكيله', icon: 'box', a: '#f9a8d4', b: '#ffffff' },
      { id: '4', name: 'شرقى', icon: 'box', a: '#e9d5ff', b: '#ffffff' },
    ],
    items: [
      { id: 'a1', name: 'دونات', category: '7', price: 20, rating: 4 },
      { id: 'a2', name: 'إكلير', category: '7', price: 25, rating: 4 },
      { id: 'b1', name: 'بسبوسة', category: '4', price: 30, rating: 4 },
    ],
    ads: [],
    offers: [],
    settings: {},
  });
  const { document, storage } = loadPage('index.html');
  const result = await init({ document, storage, load: noLoad });
  applySheetData({ categories: cats, items, ads: [], offers: [], settings: {} });

  assert.equal(result.category, '7', 'التشكيلة اتحددت من تبويب التصنيفات');
  assert.equal(result.cards, 2, 'أصناف التشكيلة بس');
  const names = [...document.querySelectorAll('#home-items .item-card')].map((card) => card.textContent);
  assert.ok(names.every((text) => /دونات|إكلير/.test(text)));
  assert.ok(names.every((text) => !/بسبوسة/.test(text)), 'منتجات شرقى مش في التشكيلة');
  const all = document.querySelector('#home-view-all');
  assert.equal(all.getAttribute('href'), 'category.html?id=7', 'شوف الكل يفتح تصنيف التشكيلة');
  assert.match(all.textContent, /شوف الكل/);
});

test('القايمة الجانبية: دايرة التصنيف بقت صورة أول منتج، ولو مفيش صور تفضل الأيقونة', async () => {
  const cats = [...CATEGORIES];
  const items = [...ITEMS];
  applySheetData({
    categories: [
      { id: '7', name: 'التشكيله', icon: 'box', a: '#f9a8d4', b: '#ffffff' },
      { id: '4', name: 'شرقى', icon: 'box', a: '#e9d5ff', b: '#ffffff' },
    ],
    items: [
      { id: 'a1', name: 'دونات', category: '7', price: 20, rating: 4, photo: 'https://example.test/donut.jpg' },
      { id: 'b1', name: 'بسبوسة', category: '4', price: 30, rating: 4 },
    ],
    ads: [],
    offers: [],
    settings: {},
  });
  const { document, storage } = loadPage('index.html');
  await init({ document, storage, load: noLoad });
  applySheetData({ categories: cats, items, ads: [], offers: [], settings: {} });

  const links = [...document.querySelectorAll('.rail a')];
  const takkila = links.find((a) => a.getAttribute('href') === 'category.html?id=7');
  assert.ok(takkila, 'التشكيله في القايمة');
  const img = takkila.querySelector('.rail-ico.has-photo img');
  assert.ok(img, 'دايرة التصنيف فيها صورة');
  assert.equal(img.getAttribute('src'), 'https://example.test/donut.jpg');
  assert.equal(img.getAttribute('referrerpolicy'), 'no-referrer');

  const sharqi = links.find((a) => a.getAttribute('href') === 'category.html?id=4');
  assert.equal(sharqi.querySelector('.rail-ico.has-photo'), null, 'مفيش صورة للقسم اللي مفيهوش صور');
  assert.ok(sharqi.querySelector('.rail-ico svg'), 'فضلت الأيقونة');
});

test('الرئيسية: بانر العرض بيفتح صفحة المنتج نفسه مش القسم', async () => {
  const cats = [...CATEGORIES];
  const items = [...ITEMS];
  applySheetData({
    categories: [{ id: '7', name: 'التشكيله', icon: 'box', a: '#f9a8d4', b: '#ffffff' }],
    items: [
      { id: '72', name: 'كنافة كورنيه', category: '7', price: 100, rating: 4 },
      { id: '31', name: 'كنافه', category: '7', price: 90, rating: 4 },
    ],
    offers: [
      { id: 'a', name: 'كورنيه', kind: 'percent', value: 10, scope: 'صنف', target: '72', photo: '', status: 'مفعّل' },
      { id: 'b', name: 'خصم الكنافه', kind: 'percent', value: 10, scope: 'كل المتجر', target: '', photo: '', status: 'مفعّل' },
      { id: 'c', name: 'كنافه', kind: 'percent', value: 10, scope: 'كل المتجر', target: '', photo: '', status: 'مفعّل' },
    ],
    ads: [],
    settings: {},
  });
  const { document, storage } = loadPage('index.html');
  const result = await init({ document, storage, load: noLoad });
  applySheetData({ categories: cats, items, ads: [], offers: [], settings: {} });

  assert.equal(result.slides, 3);
  const slides = [...document.querySelectorAll('#home-track .slide')];
  assert.equal(slides[0].getAttribute('href'), 'item.html?id=72', 'العرض على صنف بيفتح صفحة الصنف');
  assert.equal(slides[0].dataset.page, 'item');
  assert.equal(slides[1].getAttribute('href'), 'item.html?id=31', 'اسم العرض جوه اسم منتج بيروح لصفحته');
  assert.equal(slides[2].getAttribute('href'), 'item.html?id=31', 'اسم العرض بيطابق اسم منتج فيروح لصفحته');
  assert.ok(slides[0].querySelector('.slide-cta'), 'زرار اطلب دلوقتي جوه البانر');
});

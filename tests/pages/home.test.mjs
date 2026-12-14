import test from 'node:test';
import assert from 'node:assert/strict';
import { loadPage, click, noLoad } from '../helpers/dom.mjs';
import { addToCart, writeSettings } from '../../assets/js/store.js';
import { init } from '../../assets/js/pages/home.js';
import { ITEMS } from '../../assets/js/data/items.js';
import { applySheetData } from '../../assets/js/data/live.js';

const reset = () => applySheetData({ ads: [], settings: {} });

test('الرئيسية: البانرات فوق وشبكة «التشكيلة» من غير شبكة تصنيفات', async () => {
  reset();
  const { document, storage } = loadPage('index.html');
  const result = await init({ document, storage, load: noLoad });

  assert.equal(document.querySelector('h1').textContent.trim(), 'الرئيسية');
  assert.equal(result.cards, ITEMS.length, 'الشبكة فيها كل أصناف التشكيلة');
  assert.equal(document.querySelector('#home-content').hidden, false);
  assert.equal(document.querySelector('#home-skeleton').hidden, true);
  assert.ok(document.querySelector('#home-slider'), 'البانرات موجودة');
  assert.equal(document.querySelector('#home-categories'), null, 'شبكة التصنيفات اتشالت من الرئيسية');
  const heads = [...document.querySelectorAll('#home-content .section-head h2')].map((h) => h.textContent.trim());
  assert.deepEqual(heads, ['التشكيلة']);
});

test('الرئيسية: من غير إعلانات في الشيت تفضل بانرات التطبيق وبتتقلب', async () => {
  reset();
  const { document, storage } = loadPage('index.html');
  const result = await init({ document, storage, load: noLoad });
  assert.equal(result.slides, 3, 'بانرات التطبيق الثلاثة');
  assert.equal(document.querySelectorAll('#home-track .slide').length, 3);
  assert.equal(document.querySelectorAll('#home-dots i').length, 3, 'دوت لكل بانر');
  assert.equal(document.querySelector('#home-dots').hidden, false);
});

test('الرئيسية: إعلانات الشيت بتبقى هي البانرات بالصورة والنص والرابط', async () => {
  applySheetData({
    ads: [
      { id: 'a1', text: 'خصم الكنافة', photo: 'https://example.test/kanafa.jpg', link: 'أحذية', order: 1 },
      { id: 'a2', text: 'توصيل مجاني', photo: '', link: 'https://example.test/offer', order: 2 },
      { id: 'a3', text: 'إعلان بدون رابط', photo: '', link: '', order: 3 },
    ],
  });
  const { document, storage } = loadPage('index.html');
  const result = await init({ document, storage, load: noLoad });
  reset();

  assert.equal(result.slides, 3, 'كل صف إعلان بانر');
  const slides = [...document.querySelectorAll('#home-track .slide')];
  assert.equal(slides.length, 3);
  assert.match(slides[0].textContent, /خصم الكنافة/);
  assert.ok(slides[0].querySelector('.slide-bg'), 'صورة الإعلان خلفية البانر');
  assert.equal(slides[0].dataset.page, 'category', 'الرابط لقسم داخل التطبيق');
  assert.equal(slides[0].getAttribute('href'), 'category.html?id=shoes', 'اسم القسم في الشيت بيروح لصفحة القسم');
  assert.equal(slides[1].getAttribute('href'), 'https://example.test/offer');
  assert.equal(slides[2].getAttribute('href'), null, 'إعلان بدون رابط مبيروحش مكان');
  assert.equal(document.querySelectorAll('#home-dots i').length, 3, 'دوت لكل بانر');
  assert.equal(document.querySelector('#home-dots').hidden, false);
});

test('الرئيسية: الشريط الأصفر بياخد نص الترحيب ورقم المحل من الإعدادات', async () => {
  applySheetData({ settings: { welcome_text: 'أهلاً بيك في محل الحلويات', shop_phone: '01001234567' } });
  const { document, storage } = loadPage('index.html');
  const result = await init({ document, storage, load: noLoad });
  reset();

  assert.equal(result.strip.text, 'أهلاً بيك في محل الحلويات');
  const strip = document.querySelector('#home-strip');
  assert.match(strip.textContent, /أهلاً بيك في محل الحلويات/);
  const phone = strip.querySelector('[data-field="strip-phone"]');
  assert.equal(phone.hidden, false);
  assert.equal(phone.getAttribute('href'), 'tel:01001234567');
  assert.match(phone.textContent, /01001234567/);
  assert.ok(strip.querySelectorAll('.strip-item').length >= 2, 'النص متكرر عشان الماركي يلف بسلاسة');
});

test('الرئيسية: من غير إعدادات يرجع النص الافتراضي ومفيش رقم', async () => {
  reset();
  const { document, storage } = loadPage('index.html');
  const result = await init({ document, storage, load: noLoad });
  assert.equal(result.strip.text, 'توصيل للمنازل أو استلام من المحل');
  assert.equal(result.strip.phone, '');
  assert.equal(document.querySelector('[data-field="strip-phone"]').hidden, true);
});

test('الرئيسية: عداد السلة يعكس ما في التخزين', async () => {
  const { document, storage } = loadPage('index.html');
  addToCart(storage, 'p-01', 2);
  await init({ document, storage, load: noLoad });
  const badge = document.querySelector('[data-cart-badge]');
  assert.equal(badge.textContent, '2');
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

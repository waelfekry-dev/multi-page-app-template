import test from 'node:test';
import assert from 'node:assert/strict';
import { loadPage, click, noLoad } from '../helpers/dom.mjs';
import { addToCart, writeSettings } from '../../assets/js/store.js';
import { init } from '../../assets/js/pages/home.js';

test('الرئيسية: تحمّل الهيكل ثم تعرض التصنيفات وأهم العناصر', async () => {
  const { document, storage } = loadPage('index.html');
  const result = await init({ document, storage, load: noLoad });

  assert.equal(document.querySelector('h1').textContent.trim(), 'الرئيسية');
  assert.equal(result.tiles, 6);
  assert.equal(result.cards, 4);
  assert.equal(document.querySelector('#home-content').hidden, false);
  assert.equal(document.querySelector('#home-skeleton').hidden, true);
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

test('الرئيسية: مفيش قسم عروض ولا شريط إعلانات، والخصم بيظهر على سعر المنتج', async () => {
  const { document, storage } = loadPage('index.html');
  await init({ document, storage, load: noLoad });
  assert.equal(document.querySelector('#home-ads'), null, 'شريط الإعلانات اتشال من الرئيسية');
  assert.equal(document.querySelector('#home-offers'), null, 'قسم العروض اتشال من الرئيسية');
  assert.equal(document.querySelector('#home-offers-section'), null, 'عنوان قسم العروض اتشال');
  const badge = document.querySelector('#home-items .badge-off');
  assert.ok(badge, 'الخصم لازم يبان على كارت المنتج');
  assert.match(badge.textContent, /خصم/);
});

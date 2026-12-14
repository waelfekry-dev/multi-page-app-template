import test from 'node:test';
import assert from 'node:assert/strict';
import { loadPage, click, noLoad } from '../helpers/dom.mjs';
import { addToCart, writeSettings } from '../../assets/js/store.js';
import { init } from '../../assets/js/pages/home.js';

test('الرئيسية: تحمّل الهيكل ثم تعرض شبكة المنتجات وشرائح التصنيفات', async () => {
  const { document, storage } = loadPage('index.html');
  const result = await init({ document, storage, load: noLoad });

  assert.equal(document.querySelector('h1').textContent.trim(), 'الرئيسية');
  assert.equal(result.chips, 7, 'شريط التصنيفات: الكل + ٦ تصنيفات');
  assert.equal(result.cards, 24, 'الشبكة تعرض كل أصناف التشكيلة');
  assert.equal(document.querySelector('#home-content').hidden, false);
  assert.equal(document.querySelector('#home-skeleton').hidden, true);
  assert.equal(document.querySelector('#home-slider'), null, 'البانرات الكبيرة اتشالت');
  assert.equal(document.querySelector('#home-categories'), null, 'شبكة التصنيفات اتشالت');
});

test('الرئيسية: شريحة تصنيف تفلتر الشبكة', async () => {
  const { dom, document, storage } = loadPage('index.html');
  await init({ document, storage, load: noLoad });
  const chip = [...document.querySelectorAll('.catfilter-chip')].find((button) => button.dataset.category === 'shoes');
  click(dom, chip);
  const cards = [...document.querySelectorAll('#home-items .item-card')];
  assert.ok(cards.length > 0 && cards.length < 24, 'الشبكة اتفلترت');
  assert.ok(cards.every((card) => card.textContent.includes('أحذية')));
  const activeChip = document.querySelector('.catfilter-chip.is-active');
  assert.equal(activeChip.dataset.category, 'shoes');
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

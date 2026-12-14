import test from 'node:test';
import assert from 'node:assert/strict';
import { loadPage } from '../helpers/dom.mjs';
import { addToCart, writeSettings } from '../../assets/js/store.js';
import { init } from '../../assets/js/pages/home.js';

test('الرئيسية: تبني بطاقاتها وتظهر عداد السلة', () => {
  const { document, storage } = loadPage('index.html');
  addToCart(storage, 'demo-1', 2);
  addToCart(storage, 'demo-3', 1);

  const cards = init({ document, storage });

  assert.equal(document.body.dataset.page, 'home');
  assert.equal(document.querySelector('main h1').textContent.trim(), 'الرئيسية');
  assert.equal(cards, 6);
  const badge = document.querySelector('[data-cart-badge]');
  assert.equal(badge.textContent, '3');
  assert.equal(badge.hidden, false);
});

test('الرئيسية: تطبق الوضع الليلي المحفوظ', () => {
  const { document, storage } = loadPage('index.html');
  writeSettings(storage, { dark: true, compact: true });

  init({ document, storage });

  assert.equal(document.body.classList.contains('dark'), true);
  assert.equal(document.body.classList.contains('compact'), true);
});

test('الرئيسية: كل بطاقة تفتح صفحة موجودة', () => {
  const { document, storage } = loadPage('index.html');
  init({ document, storage });
  const hrefs = [...document.querySelectorAll('.cards a.card')].map((link) => link.getAttribute('href'));
  assert.deepEqual(hrefs.sort(), ['about.html', 'cart.html', 'help.html', 'items.html', 'search.html', 'settings.html']);
});

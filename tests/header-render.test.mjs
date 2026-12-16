import test from 'node:test';
import assert from 'node:assert/strict';
import { loadPage } from './helpers/dom.mjs';
import { renderStoreHeader } from '../assets/js/ui.js';
import { writeHeaderCache, readHeaderCache, headerConfig } from '../assets/js/data/header.js';
import { renderHeaderCard, ensureHeaderFont } from '../assets/js/header-render.js';

const HEADER = {
  header_line1: 'حلويات روز ميت الديبه',
  header_line2: 'عام سعيد ٢٠٢٧',
  header_font: 'amiri',
  header_size: '30',
  header_line1_color: '#ffd36a',
  header_line1_colors: '#ff0000,#00ff00',
  header_line2_color: '#ffffff',
  header_typing: 'on',
  header_typing_speed: '100',
  header_wave: 'on',
  header_sparkle: 'on',
  header_ornament: 'on',
};

test('من غير إعدادات: مفيش هيدر مخصص ومفيش لينك خط', () => {
  const { document, storage } = loadPage('index.html');
  renderStoreHeader(document, storage);
  assert.equal(document.querySelector('#store-line'), null);
  assert.equal(document.getElementById('store-header-font'), null);
});

test('بإعدادات: الهيدر بيترسم بالسطرين والخط المختار', () => {
  const { document, storage } = loadPage('index.html');
  writeHeaderCache(storage, HEADER);
  renderStoreHeader(document, storage);
  const box = document.querySelector('#store-line');
  assert.ok(box, 'مفيش هيدر');
  assert.ok(box.classList.contains('hdr'));
  const line1 = box.querySelector('.hdr-line1');
  const words = [...line1.querySelectorAll('.w')];
  assert.equal(words.length, 4, 'كل كلمة عنصر لوحدها');
  assert.equal(words.map((w) => w.textContent).join(' '), 'حلويات روز ميت الديبه');
  const line2 = [...box.querySelectorAll('.hdr-line2 .w2')].map((w) => w.textContent).join(' ');
  assert.equal(line2, 'عام سعيد ٢٠٢٧');
  assert.match(box.getAttribute('style'), /Amiri/, 'الخط المختار');
  assert.match(box.getAttribute('style'), /30px/, 'الحجم المختار');
});

test('ألوان الكلمات بتحترم اللون المحدد لكل كلمة', () => {
  const { document, storage } = loadPage('index.html');
  writeHeaderCache(storage, HEADER);
  renderStoreHeader(document, storage);
  const words = [...document.querySelectorAll('#store-line .w')];
  assert.equal(words[0].style.getPropertyValue('--wc'), '#ff0000');
  assert.equal(words[1].style.getPropertyValue('--wc'), '#00ff00');
  assert.equal(words[2].style.getPropertyValue('--wc'), '#ff0000', 'القايمة بتلف');
});

test('الكتابة حرف حرف والموجة بيتقفلوا من الإعدادات', () => {
  const { document, storage } = loadPage('index.html');
  writeHeaderCache(storage, { ...HEADER, header_typing: 'off', header_wave: 'off', header_sparkle: 'off' });
  renderStoreHeader(document, storage);
  const word = document.querySelector('#store-line .w');
  const animation = word.style.animation || '';
  assert.equal(animation.includes('wordType'), false, 'الكتابة مقفولة');
  assert.equal(animation.includes('seaWave'), false, 'الموج مقفول');
  assert.equal(animation, '', 'مفيش أي حركة لما الكل مقفول');
  assert.equal(document.querySelectorAll('#store-line .brand-spark').length, 0, 'مفيش بريق');
});

test('الزخرفة بتتقفل من الإعدادات', () => {
  const { document, storage } = loadPage('index.html');
  writeHeaderCache(storage, { ...HEADER, header_ornament: 'off' });
  renderStoreHeader(document, storage);
  const box = document.querySelector('#store-line');
  assert.ok(box.classList.contains('is-plain'));
  assert.equal(box.querySelectorAll('.orn').length, 0);
});

test('لينك الخط: خط واحد بس، وبيتشال لما الإعدادات ترجع للتصميم الحالي', () => {
  const { document, storage } = loadPage('index.html');
  writeHeaderCache(storage, HEADER);
  renderStoreHeader(document, storage);
  const links = [...document.querySelectorAll('link[href*="fonts.googleapis.com/css2"]')]
    .filter((link) => link.id === 'store-header-font');
  assert.equal(links.length, 1, 'لينك واحد للخط');
  assert.match(links[0].getAttribute('href'), /family=Amiri/);
  assert.equal((links[0].getAttribute('href').match(/family=/g) || []).length, 1, 'خط واحد في الطلب');

  storage.removeItem('demo-app:store-header');
  renderStoreHeader(document, storage);
  assert.equal(document.getElementById('store-header-font'), null, 'اللينك اتشال');
});

test('الكاش المحلي بيرجع نفس الإعدادات', () => {
  const { storage } = loadPage('index.html');
  writeHeaderCache(storage, HEADER, 1000);
  const cached = readHeaderCache(storage);
  assert.equal(cached.savedAt, 1000);
  const config = headerConfig(storage);
  assert.equal(config.enabled, true);
  assert.equal(config.font, 'amiri');
  assert.deepEqual(config.line1Colors, ['#ff0000', '#00ff00']);
});

test('كاش بايظ ما بيكسرش الصفحة', () => {
  const { storage } = loadPage('index.html');
  storage.setItem('demo-app:store-header', 'مش JSON');
  assert.equal(readHeaderCache(storage), null);
  assert.equal(headerConfig(storage).enabled, false);
});

test('رسم الهيدر مباشرة بيرجع كارت واحد فيه سطر واحد لو التاني فاضي', () => {
  const { document } = loadPage('index.html');
  const card = renderHeaderCard(document, { header_line1: 'روز سويتس' });
  assert.equal(card.querySelectorAll('.hdr-line1').length, 1);
  assert.equal(card.querySelector('.hdr-line2'), null);
  ensureHeaderFont(document, { header_line1: 'روز سويتس', header_font: 'cairo' });
  assert.match(document.getElementById('store-header-font').getAttribute('href'), /family=Cairo/);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import { loadPage } from '../helpers/dom.mjs';
import { headerTextsOf, normalizeHeader, headerTextsFontLink } from '../../assets/js/header-config.js';
import { renderHeaderCard } from '../../assets/js/header-render.js';

const RAW = {
  header_line1: 'روز سويتس',
  header_texts: JSON.stringify([
    { text: 'روز سويتس', font: 'cairo', size: 28, color: '#ffd36a', align: 'center', animation: 'wave', effect: 'glow', order: 1, visible: true },
    { text: 'حلويات ميت الديبة', font: 'amiri', size: 18, color: '#ffffff', align: 'right', animation: 'fade', effect: 'none', order: 2, visible: true },
    { text: 'مخفي', font: 'cairo', size: 20, color: '#fff', align: 'center', animation: 'none', effect: 'none', order: 3, visible: false },
  ]),
};

test('قراءة header_texts: بالترتيب، وبيطنّش visible:false', () => {
  const texts = headerTextsOf(RAW);
  assert.equal(texts.length, 2, 'النص المخفي مش داخل');
  assert.deepEqual(texts.map((row) => row.text), ['روز سويتس', 'حلويات ميت الديبة']);
  assert.equal(texts[0].font, 'cairo');
  assert.equal(texts[1].font, 'amiri');
  assert.equal(texts[0].size, 28);
  assert.equal(texts[1].align, 'right');
});

test('مفيش header_texts: بنرجع للسطور القديمة', () => {
  const config = normalizeHeader({ header_line1: 'روز سويتس' });
  assert.equal(config.texts.length, 0);
  assert.equal(config.line1, 'روز سويتس');
  const box = renderHeaderCard(loadPage('index.html').document, { header_line1: 'روز سويتس' });
  assert.match(box.textContent.replace(/\s+/g, ''), /روزسويتس/);
});

test('header_texts موجود: بيترسم بالخط والحجم واللون والمحاذاة والحركة', () => {
  const { document } = loadPage('index.html');
  const box = renderHeaderCard(document, RAW);
  const lines = [...box.querySelectorAll('.hdr-text')];
  assert.equal(lines.length, 2);
  assert.match(lines[0].getAttribute('style'), /Cairo/);
  assert.match(lines[0].getAttribute('style'), /28px/);
  assert.match(lines[0].getAttribute('style'), /#ffd36a/);
  assert.equal(lines[0].dataset.animation, 'wave');
  assert.equal(lines[0].dataset.effect, 'glow');
  assert.match(lines[1].getAttribute('style'), /Amiri/);
  assert.match(lines[1].getAttribute('style'), /right/);
  // السطور القديمة ما بتترسمش لما فيه نصوص حرة
  assert.equal(box.querySelectorAll('.hdr-line2').length, 0);
});

test('لينك الخطوط بيجمع خطوط النصوص من غير تكرار', () => {
  const href = headerTextsFontLink(headerTextsOf(RAW));
  assert.match(href, /Cairo/);
  assert.match(href, /Amiri/);
  assert.equal(href.split('family=').length - 1, 2);
});

test('إعادة التوحيد ما تضيّعش النصوص (normalizeHeader على إعدادات متوحّدة)', () => {
  const once = normalizeHeader(RAW);
  const twice = normalizeHeader(once);
  assert.equal(once.texts.length, 2);
  assert.equal(twice.texts.length, 2, 'النصوص بتفضل بعد التوحيد التاني');
  const { document } = loadPage('index.html');
  const box = renderHeaderCard(document, once);
  assert.equal(box.querySelectorAll('.hdr-text').length, 2);
});

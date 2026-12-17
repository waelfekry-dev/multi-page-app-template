import test from 'node:test';
import assert from 'node:assert/strict';
import { parseHeaderCanvas, renderCanvasCard, renderHeaderCard } from '../assets/js/header-render.js';
import { normalizeHeader } from '../assets/js/header-config.js';
import { loadPage } from './helpers/dom.mjs';

const canvas = {
  v: 1,
  bg: { kind: 'gradient', color: '#0b1f3a', from: '#f7c6da', to: '#e07aa6', dir: 'v', url: '' },
  layers: [
    { id: 'i1', kind: 'image', z: 2, x: 0.3, y: 0.62, w: 0.32, rot: -4, flipX: true, opacity: 0.8, url: 'https://drive.google.com/thumbnail?id=abc&sz=w1200' },
    { id: 't1', kind: 'text', z: 1, x: 0.5, y: 0.22, w: 0.9, rot: 0, text: 'حلويات روز ميت الديبه', font: 'lalezar', size: 44, bold: true, italic: false, underline: false, strike: false, align: 'center', color: '#39ff14', glow: true, glowColor: '#39ff14', shadow: true, shadowColor: '#000000', shadowDist: 6, shadowOpacity: 0.6, opacity: 1 },
  ],
};

test('الكانفس: الحقل الفاضي أو البايظ بيرجع للرسم القديم', () => {
  assert.equal(parseHeaderCanvas(''), null);
  assert.equal(parseHeaderCanvas('{مش JSON'), null);
  assert.equal(parseHeaderCanvas('{"v":1}'), null);
  assert.ok(parseHeaderCanvas(JSON.stringify(canvas)));
});

test('الكانفس: الخلفية والطبقات بترسم بترتيب z وبإعداداتها', async () => {
  const { document } = loadPage('index.html');
  const box = renderCanvasCard(document, parseHeaderCanvas(JSON.stringify(canvas)));
  assert.ok(box.className.includes('hdr-canvas'));
  assert.match(box.style.backgroundImage, /linear-gradient\(180deg, #f7c6da/);
  const layers = box.querySelectorAll('.hdr-canvas-layer');
  assert.equal(layers.length, 2);
  // الأصغر z بيتحط الأول
  assert.ok(layers[0].className.includes('hdr-canvas-text'));
  const text = layers[0];
  assert.equal(text.textContent, 'حلويات روز ميت الديبه');
  assert.equal(text.style.color, 'rgb(57, 255, 20)');
  assert.match(text.style.textShadow, /0 0 10px #39ff14, 0 0 22px #39ff14/);
  assert.match(text.style.fontSize, /11\.282cqw/);
  assert.equal(text.style.fontWeight, '800');
  const img = layers[1];
  assert.equal(img.tagName, 'IMG');
  assert.match(img.style.transform, /rotate\(-4deg\)/);
  assert.match(img.style.transform, /scaleX\(-1\)/);
  assert.equal(img.style.opacity, '0.8');
});

test('الكانفس: المتجر مبقاش بيرسمه خالص — بيرسم النص أو الصورة بس', async () => {
  const { document } = loadPage('index.html');
  const withCanvas = normalizeHeader({
    header_canvas: JSON.stringify(canvas),
    header_texts: JSON.stringify([{ text: 'روز سويتس', font: 'cairo', size: 30, color: '#ffd36a', align: 'center' }]),
  });
  const card = renderHeaderCard(document, withCanvas);
  assert.ok(!card.className.includes('hdr-canvas'), 'الكانفس مبقاش بيتعرض في المتجر');
  assert.ok(card.textContent.includes('روز سويتس'), 'المتجر بيرسم النص بدل الكانفس');

  const legacy = renderHeaderCard(document, normalizeHeader({ header_texts: JSON.stringify([{ text: 'روز سويتس', font: 'cairo', size: 30, color: '#ffd36a', align: 'center' }]) }));
  assert.ok(!legacy.className.includes('hdr-canvas'));
  assert.ok(legacy.textContent.includes('روز سويتس'));
});

test('الأولوية: صورة الخلفية أو الوسائط المرفوعة بتغلب الكانفس', async () => {
  const { document } = loadPage('index.html');
  const withBoth = normalizeHeader({
    header_canvas: JSON.stringify(canvas),
    header_bg_image: 'https://drive.google.com/thumbnail?id=1j3W46wtJ9WT7Bu9iHDfpK5mSZVesaS8O&sz=w1200',
  });
  const imageCard = renderHeaderCard(document, withBoth);
  assert.ok(!imageCard.className.includes('hdr-canvas'), 'الكانفس ما يرسمش لو فيه صورة خلفية');
  assert.ok(imageCard.className.includes('has-bg'), 'صورة الخلفية هي اللي تترسم');

  const withVideo = normalizeHeader({
    header_canvas: JSON.stringify(canvas),
    header_bg_media: 'https://drive.google.com/uc?export=download&id=abc123456789',
    header_bg_media_type: 'video',
  });
  const videoCard = renderHeaderCard(document, withVideo);
  assert.ok(!videoCard.className.includes('hdr-canvas'), 'الكانفس ما يرسمش لو فيه فيديو مرفوع');
  assert.ok(videoCard.className.includes('has-bg-video'), 'الفيديو هو اللي يترسم');
});

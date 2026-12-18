import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { loadPage } from './helpers/dom.mjs';
import { renderStoreHeader } from '../assets/js/ui.js';
import { writeHeaderCache, readHeaderCache, headerConfig } from '../assets/js/data/header.js';
import { renderHeaderCard, ensureHeaderFont, playSequence } from '../assets/js/header-render.js';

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

/* ===== المؤثرات والملصقات والفقاعة والإطار (نمط CapCut) ===== */

const FULL = {
  ...HEADER,
  header_weight: 'black',
  header_letter_spacing: '2',
  header_opacity: '90',
  header_align: 'center',
  header_rise: 'on',
  header_rise_speed: '700',
  header_shake: 'on',
  header_shake_speed: '1200',
  header_fade: 'on',
  header_fade_speed: '3000',
  header_wave_speed: '2400',
  header_sparkle_speed: '1800',
  header_stickers: 'star,rose,confetti',
  header_bubble: 'pill',
  header_bubble_color: '#16224a',
  header_bubble_alpha: '70',
  header_frame_width: '3',
  header_frame_color: '#ff9db1',
  header_shadow_offset: '4',
  header_shadow_color: '#000000',
  header_bg_image: 'https://drive.google.com/thumbnail?id=abc&sz=w1200',
  header_bg_overlay: '40',
};

test('المؤثرات كلها بتتحط على الكلمة بسرعتها', () => {
  const { document, storage } = loadPage('index.html');
  writeHeaderCache(storage, FULL);
  renderStoreHeader(document, storage);
  const animation = document.querySelector('#store-line .w').style.animation;
  assert.match(animation, /brandSheen 1800ms/, 'سرعة اللمعة');
  assert.match(animation, /wordType/, 'الكتابة حرف حرف');
  assert.match(animation, /hdrRise 700ms/, 'الظهور من تحت');
  assert.match(animation, /hdrShake 1200ms/, 'الاهتزاز');
  assert.match(animation, /hdrFade 3000ms/, 'التلاشي');
  assert.match(animation, /seaWave 2400ms/, 'سرعة الموج');
});

test('الملصقات: SVG محلي بعددها وبموضعها، وبتتحرك مع الموج', () => {
  const { document, storage } = loadPage('index.html');
  writeHeaderCache(storage, FULL);
  renderStoreHeader(document, storage);
  const stickers = [...document.querySelectorAll('#store-line .hdr-sticker')];
  assert.equal(stickers.length, 3);
  assert.ok(stickers[0].querySelector('svg path'), 'الملصق SVG جوه الصفحة');
  const layer = document.querySelector('#store-line .hdr-stickers');
  assert.match(layer.getAttribute('style'), /seaWave 2400ms/, 'بيتحرك مع الموج');
  assert.equal(document.querySelectorAll('#store-line img').length, 0, 'مفيش أي صورة خارجية للملصقات');
});

test('الفقاعة والإطار والظل والخلفية بيوصلوا للكارت', () => {
  const { document, storage } = loadPage('index.html');
  writeHeaderCache(storage, FULL);
  renderStoreHeader(document, storage);
  const box = document.querySelector('#store-line');
  assert.ok(box.classList.contains('bubble-pill'));
  assert.ok(box.classList.contains('has-bg'));
  const style = box.getAttribute('style');
  assert.match(style, /--hdr-frame-w: 3px/);
  assert.match(style, /--hdr-frame-c: #ff9db1/);
  assert.match(style, /--hdr-shadow: 4px 4px 8px #000000/);
  assert.match(style, /--hdr-ov: 0.4/);
  assert.match(style, /--hdr-bg-img: url\("https:\/\/drive\.google\.com/);
  assert.match(style, /--hdr-ls: 2px/);
  assert.match(style, /--hdr-op: 0.9/);
});

test('خلفية من نطاق مش مسموح بتتشال قبل الرسم', () => {
  const { document, storage } = loadPage('index.html');
  writeHeaderCache(storage, { ...HEADER, header_bg_image: 'https://evil.example.com/a.jpg' });
  renderStoreHeader(document, storage);
  const box = document.querySelector('#store-line');
  assert.equal(box.classList.contains('has-bg'), false);
  assert.equal(/evil\.example/.test(box.getAttribute('style')), false);
});

test('الاتجاه ltr بيتحط على الكارت، والاتجاه الافتراضي rtl من غير سمة', () => {
  const { document, storage } = loadPage('index.html');
  writeHeaderCache(storage, { ...HEADER, header_direction: 'ltr' });
  renderStoreHeader(document, storage);
  assert.equal(document.querySelector('#store-line').getAttribute('dir'), 'ltr');
  writeHeaderCache(storage, { ...HEADER, header_direction: 'rtl' });
  renderStoreHeader(document, storage);
  assert.equal(document.querySelector('#store-line').getAttribute('dir'), null);
});

test('صورة زيادة: بتتحط فوق النص أو جنبه بالحجم المختار', () => {
  const { document, storage } = loadPage('index.html');
  writeHeaderCache(storage, { ...HEADER, header_extra_image: 'https://drive.google.com/thumbnail?id=x&sz=w1200', header_extra_where: 'above', header_extra_size: '34' });
  renderStoreHeader(document, storage);
  let img = document.querySelector('#store-line .hdr-extra');
  assert.ok(img, 'الصورة موجودة في الهيدر');
  assert.equal(img.getAttribute('src'), 'https://drive.google.com/thumbnail?id=x&sz=w1200');
  assert.match(document.querySelector('#store-line').getAttribute('style'), /--hdr-extra-size: 34px/);
  assert.equal(img.parentElement.classList.contains('hdr-body'), true, 'فوق النص');

  writeHeaderCache(storage, { ...HEADER, header_extra_image: 'https://drive.google.com/thumbnail?id=x&sz=w1200', header_extra_where: 'beside' });
  renderStoreHeader(document, storage);
  img = document.querySelector('#store-line .hdr-extra');
  assert.equal(document.querySelector('#store-line').classList.contains('extra-beside'), true);
  assert.equal(img.parentElement.classList.contains('hdr-body'), true);
  assert.ok(document.querySelector('#store-line .hdr-text'), 'النص في صندوق جنب الصورة');
  assert.equal(document.querySelector('#store-line .hdr-text .hdr-line1') !== null, true);
});

test('صورة الزيادة من نطاق مش مسموح بتتشال', () => {
  const { document, storage } = loadPage('index.html');
  writeHeaderCache(storage, { ...HEADER, header_extra_image: 'https://evil.example.com/a.png' });
  renderStoreHeader(document, storage);
  assert.equal(document.querySelector('#store-line .hdr-extra'), null);
});

/* ===== حركات النص والبارتيكل ===== */

test('حركة الدخول والخروج واللوب بيتحطوا على الكلمة بمددهم وتأخيرهم', () => {
  const { document, storage } = loadPage('index.html');
  writeHeaderCache(storage, { ...HEADER, header_anim_in: 'bounce_up', header_anim_in_ms: '800', header_anim_in_delay: '200', header_anim_out: 'fade', header_anim_out_ms: '500', header_anim_loop: 'pulse', header_anim_loop_ms: '1500' });
  renderStoreHeader(document, storage);
  const animation = document.querySelector('#store-line .w').style.animation;
  assert.match(animation, /hdrIn-bounce_up 800ms .* 200ms both/);
  assert.match(animation, /hdrOut-fade 500ms/);
  assert.match(animation, /hdrLoop-pulse 1500ms/);
});

test('لوبين مع بعض بيشتغلوا في نفس الوقت', () => {
  const { document, storage } = loadPage('index.html');
  writeHeaderCache(storage, { ...HEADER, header_anim_loop: 'shine', header_anim_loop2: 'zoom_loop', header_anim_loop2_ms: '2200' });
  renderStoreHeader(document, storage);
  const animation = document.querySelector('#store-line .w').style.animation;
  assert.match(animation, /hdrLoop-shine/);
  assert.match(animation, /hdrLoop-zoom_loop 2200ms/);
});

test('الماركي بيتحرك على صندوق النص بسرعة البكسل/ثانية', () => {
  const { document, storage } = loadPage('index.html');
  writeHeaderCache(storage, { ...HEADER, header_anim_loop: 'marquee', header_marquee_dir: 'ltr', header_marquee_speed: '100' });
  renderStoreHeader(document, storage);
  const body = document.querySelector('#store-line .hdr-body');
  assert.match(body.style.animation, /hdrMarquee-ltr/);
  assert.match(body.style.animation, /3900ms/, 'المدة محسوبة من السرعة');
  const word = document.querySelector('#store-line .w').style.animation || '';
  assert.equal(word.includes('hdrLoop-marquee'), false, 'الماركي مش على كل كلمة');
});

test('النيون والظل ثلاثي الأبعاد والتظليل بيتفعّلوا من الإعدادات', () => {
  const { document, storage } = loadPage('index.html');
  writeHeaderCache(storage, { ...HEADER, header_neon: 'on', header_neon_color: '#00e5ff', header_shadow_3d: 'on', header_highlight: 'on', header_blend: '80' });
  renderStoreHeader(document, storage);
  const box = document.querySelector('#store-line');
  assert.ok(box.classList.contains('is-neon'));
  assert.ok(box.classList.contains('is-3d'));
  assert.ok(box.classList.contains('is-highlight'));
  const style = box.getAttribute('style');
  assert.match(style, /--hdr-neon: #00e5ff/);
  assert.match(style, /--hdr-blend: 0.8/);
});

test('البارتيكل: العدد من الكثافة، والمقاس والسرعة من الإعدادات، وما بيعطّلش اللمس', () => {
  const { document, storage } = loadPage('index.html');
  writeHeaderCache(storage, { ...HEADER, header_particles: 'snow,rain,stars', header_particles_density: 'low', header_particles_size: '20', header_particles_speed: '5', header_particles_color: '#ffffff' });
  renderStoreHeader(document, storage);
  const layer = document.querySelector('#store-line .hdr-particles');
  assert.ok(layer);
  assert.equal(layer.querySelectorAll('.hdr-pt').length, 24, '٣ أنواع × ٨ (كثافة قليلة)');
  assert.equal(layer.querySelectorAll('.hdr-pt--snow').length, 8);
  const style = document.querySelector('#store-line').getAttribute('style');
  assert.match(style, /--hdr-pt-size: 20px/);
  assert.match(style, /--hdr-pt-color: #ffffff/);
});

test('البارتيكل طبقة من غير ما تمنع اللمس ولا تزوّد صور', () => {
  const css = readFileSync(new URL('../assets/css/app.css', import.meta.url), 'utf8');
  const layerRule = css.slice(css.indexOf('.hdr-particles'), css.indexOf('.hdr-particles') + 200);
  assert.match(layerRule, /pointer-events:\s*none/);
  const { document, storage } = loadPage('index.html');
  writeHeaderCache(storage, { ...HEADER, header_particles: 'balloons' });
  renderStoreHeader(document, storage);
  assert.equal(document.querySelectorAll('#store-line img').length, 0, 'مفيش صور للبارتيكل');
});

test('قيم الحركات الغريبة بترجع للافتراضي', () => {
  const { document, storage } = loadPage('index.html');
  writeHeaderCache(storage, { ...HEADER, header_anim_in: 'explode', header_anim_loop: 'teleport', header_particles: 'lava', header_particles_density: 'huge' });
  renderStoreHeader(document, storage);
  const word = document.querySelector('#store-line .w').style.animation || '';
  assert.equal(word.includes('hdrIn-explode'), false);
  assert.equal(word.includes('hdrLoop-teleport'), false);
  assert.equal(document.querySelectorAll('#store-line .hdr-pt').length, 0);
});

test('لون خلفية الهيدر: بيتحط على الكارت، وفاضي = التدرّج الافتراضي', () => {
  const { document, storage } = loadPage('index.html');
  writeHeaderCache(storage, { ...HEADER, header_bg_color: '#7a1f3d' });
  renderStoreHeader(document, storage);
  let box = document.querySelector('#store-line');
  assert.ok(box.classList.contains('has-bgcolor'));
  assert.match(box.getAttribute('style'), /--hdr-bg-color: #7a1f3d/);

  writeHeaderCache(storage, { ...HEADER, header_bg_color: '' });
  renderStoreHeader(document, storage);
  box = document.querySelector('#store-line');
  assert.equal(box.classList.contains('has-bgcolor'), false);
  assert.match(box.getAttribute('style'), /--hdr-bg-color: transparent/);
});

test('صورة الخلفية بتغلب لون الخلفية', () => {
  const { document, storage } = loadPage('index.html');
  writeHeaderCache(storage, { ...HEADER, header_bg_color: '#7a1f3d', header_bg_image: 'https://drive.google.com/thumbnail?id=x&sz=w1200' });
  renderStoreHeader(document, storage);
  const box = document.querySelector('#store-line');
  assert.ok(box.classList.contains('has-bg'));
  assert.equal(box.classList.contains('has-bgcolor'), false);
});

/* ===== السطور ٣/٤/٥ + مكان الكلام ===== */

test('خمس سطور بتترسم بالترتيب تحت بعض بنفس التنسيق', () => {
  const { document, storage } = loadPage('index.html');
  writeHeaderCache(storage, {
    ...HEADER,
    header_line3: 'توصيل لكل المناطق',
    header_line4: 'من ١٠ ص لـ١٢ بالليل',
    header_line5: 'الدفع كاش أو فودافون كاش',
    header_size3: '20',
    header_v_offset: '-18',
  });
  renderStoreHeader(document, storage);
  const box = document.querySelector('#store-line');
  const lines = [...box.querySelectorAll('.hdr-line2, .hdr-line3, .hdr-line4, .hdr-line5')];
  assert.deepEqual(lines.map((line) => line.classList[0]), ['hdr-line2', 'hdr-line3', 'hdr-line4', 'hdr-line5']);
  const wordsOf = (line) => [...line.querySelectorAll('span')].map((word) => word.textContent).join(' ');
  assert.equal(wordsOf(lines[1]), 'توصيل لكل المناطق');
  assert.equal(wordsOf(lines[3]), 'الدفع كاش أو فودافون كاش');
  assert.equal(lines[1].querySelectorAll('.w3').length, 3, 'كل كلمة في السطر التالت عنصر لوحده');
  const style = box.getAttribute('style');
  assert.match(style, /--hdr-size3: 20px/);
  assert.match(style, /--hdr-v-offset: -18px/);
  assert.doesNotMatch(style, /--hdr-size4/, 'المقاس غير المحدد ما بيتكتبش، فـCSS بيحسبه نسبةً');
});

test('سطر فاضي ما بيرسمش عنصر، ولون كل كلمة في السطور الجديدة بيشتغل', () => {
  const { document, storage } = loadPage('index.html');
  writeHeaderCache(storage, {
    ...HEADER,
    header_line3: 'أهلا بيكم',
    header_line3_colors: '#ff0000,#00ff00',
    header_line5: '',
  });
  renderStoreHeader(document, storage);
  const box = document.querySelector('#store-line');
  assert.equal(box.querySelector('.hdr-line4'), null);
  assert.equal(box.querySelector('.hdr-line5'), null);
  const words = [...box.querySelectorAll('.hdr-line3 .w3')].map((word) => word.style.getPropertyValue('--wc'));
  assert.deepEqual(words, ['#ff0000', '#00ff00']);
});

test('CSS بيغطي مقاسات السطور ٣/٤/٥ ومكان الكلام', () => {
  const css = readFileSync(new URL('../assets/css/app.css', import.meta.url), 'utf8');
  assert.match(css, /\.hdr \.hdr-line3 \{[^}]*--hdr-size3/);
  assert.match(css, /\.hdr \.hdr-line4 \{[^}]*--hdr-size4/);
  assert.match(css, /\.hdr \.hdr-line5 \{[^}]*--hdr-size5/);
  assert.match(css, /\.hdr \.hdr-body \{/, 'ستايل كتلة النص موجود');
  assert.doesNotMatch(css, /top: var\(--hdr-v-offset/, 'الإزاحة بقت حشو على الكارت مش top');
});

/* ===== الملصقات المخصصة والوسائط المتحركة في الرسم ===== */

test('الملصق المخصص بيتحط في طبقة زخرفة فوق النص بـpointer-events: none', () => {
  const { document, storage } = loadPage('index.html');
  writeHeaderCache(storage, {
    ...HEADER,
    header_sticker_custom: 'https://drive.google.com/thumbnail?id=stk&sz=w400',
    header_sticker_custom2: 'https://drive.google.com/thumbnail?id=stk2&sz=w400',
    header_sticker_custom_size: '44',
  });
  renderStoreHeader(document, storage);
  const box = document.querySelector('#store-line');
  const layer = box.querySelector('.hdr-custom-stickers');
  assert.ok(layer, 'طبقة الملصقات موجودة');
  assert.equal(layer.getAttribute('aria-hidden'), 'true');
  const imgs = [...layer.querySelectorAll('.hdr-custom-sticker')];
  assert.equal(imgs.length, 2);
  assert.equal(imgs[0].getAttribute('src'), 'https://drive.google.com/thumbnail?id=stk&sz=w400');
  assert.match(imgs[0].getAttribute('style'), /width:44px/);
  // الملصق مش صورة صنف: مفيش أي لينك صنف ولا عنصر بيتنقر.
  assert.equal(box.querySelectorAll('a').length, 0);
  assert.equal(imgs[0].closest('a'), null);
  const css = readFileSync(new URL('../assets/css/app.css', import.meta.url), 'utf8');
  assert.match(css, /\.hdr-custom-stickers \{[^}]*pointer-events: none/);
  assert.match(css, /\.hdr-custom-sticker \{[^}]*pointer-events: none/);
});

test('خلفية فيديو: عنصر video ساكت بيلف لوحده + طبقة تعتيم', () => {
  const { document, storage } = loadPage('index.html');
  writeHeaderCache(storage, {
    ...HEADER,
    header_bg_media: 'https://drive.google.com/file/d/vid/preview',
    header_bg_media_type: 'video',
  });
  renderStoreHeader(document, storage);
  const box = document.querySelector('#store-line');
  const video = box.querySelector('video.hdr-bg-video');
  assert.ok(video, 'الفيديو اتحط جوه الكارت');
  assert.equal(video.getAttribute('src'), 'https://drive.google.com/file/d/vid/preview');
  assert.equal(video.muted, true);
  assert.equal(video.loop, true);
  assert.equal(video.autoplay, true);
  assert.equal(video.getAttribute('playsinline'), '');
  assert.equal(video.getAttribute('preload'), 'metadata');
  assert.ok(box.querySelector('.hdr-bg-veil'), 'طبقة التعتيم فوق الفيديو');
  assert.ok(box.classList.contains('has-bg-video'));
  const css = readFileSync(new URL('../assets/css/app.css', import.meta.url), 'utf8');
  assert.match(css, /\.hdr \.hdr-bg-video \{[^}]*pointer-events: none/);
});

test('خلفية GIF/صورة متحركة بتتحط كخلفية CSS من غير عنصر video', () => {
  const { document, storage } = loadPage('index.html');
  writeHeaderCache(storage, {
    ...HEADER,
    header_bg_media: 'https://cdn.example.test/anim.gif',
    header_bg_media_type: 'gif',
  });
  renderStoreHeader(document, storage);
  const box = document.querySelector('#store-line');
  assert.equal(box.querySelector('video'), null);
  assert.ok(box.classList.contains('has-bg-media'));
  assert.match(box.getAttribute('style'), /--hdr-bg-media: url\("https:\/\/cdn\.example\.test\/anim\.gif"\)/);
});

test('الصورة الزيادة لو بقت فيديو بتتعرض video، ولو صورة/GIF بتفضل img', () => {
  const { document, storage } = loadPage('index.html');
  writeHeaderCache(storage, { ...HEADER, header_extra_media: 'https://x.test/logo.mp4', header_extra_media_type: 'video' });
  renderStoreHeader(document, storage);
  let extra = document.querySelector('#store-line .hdr-extra');
  assert.equal(extra.tagName.toLowerCase(), 'video');
  assert.equal(extra.muted, true);
  assert.equal(extra.loop, true);

  writeHeaderCache(storage, { ...HEADER, header_extra_media: 'https://x.test/logo.gif', header_extra_media_type: 'gif' });
  renderStoreHeader(document, storage);
  extra = document.querySelector('#store-line .hdr-extra');
  assert.equal(extra.tagName.toLowerCase(), 'img');
  assert.equal(extra.getAttribute('src'), 'https://x.test/logo.gif');
});

/* ===== اتجاه النص: الكلام اللاتيني ما يتقلبش ===== */

test('سطر لاتيني بياخد dir=ltr فترتيب كلماته يفضل صح جوه هيدر rtl', () => {
  const { document, storage } = loadPage('index.html');
  writeHeaderCache(storage, {
    header_line1: 'Rose sweets',
    header_line2: 'Happy New Year',
    header_direction: 'rtl',
  });
  renderStoreHeader(document, storage);
  const box = document.querySelector('#store-line');
  assert.equal(box.getAttribute('dir'), null, 'الكارت نفسه rtl زي ما هو');
  const title = box.querySelector('.store-title');
  assert.equal(title.getAttribute('dir'), 'ltr', 'السطر الأول اللاتيني شمال-يمين');
  const line2 = box.querySelector('.hdr-line2');
  assert.equal(line2.getAttribute('dir'), 'ltr');
  // ترتيب الكلمات في الـDOM هو ترتيب الكتابة، والاتجاه هو اللي بيحكم العرض.
  assert.deepEqual([...title.querySelectorAll('.w')].map((w) => w.textContent), ['Rose', 'sweets']);
  assert.deepEqual([...line2.querySelectorAll('.w2')].map((w) => w.textContent), ['Happy', 'New', 'Year']);
});

test('سطر عربي بياخد dir=rtl، والسطر المختلط بيتبع العربي', () => {
  const { document, storage } = loadPage('index.html');
  writeHeaderCache(storage, { header_line1: 'حلويات روز', header_line3: 'روز Rose' });
  renderStoreHeader(document, storage);
  const box = document.querySelector('#store-line');
  assert.equal(box.querySelector('.store-title').getAttribute('dir'), 'rtl');
  assert.equal(box.querySelector('.hdr-line3').getAttribute('dir'), 'rtl');
});

test('اتجاه السطر بيتحدد تلقائيًا من اللغة (حقل الاتجاه مش مدعوم في المحرر لسه)', () => {
  const { document, storage } = loadPage('index.html');
  writeHeaderCache(storage, { header_line1: 'Rose sweets', header_line1_dir: 'rtl' });
  renderStoreHeader(document, storage);
  assert.equal(document.querySelector('#store-line .store-title').getAttribute('dir'), 'ltr', 'اللاتيني بيفضل شمال-يمين');
});

/* ===== موضع حر للصورة الزيادة ===== */

test('الصورة الزيادة بموضع حر بتتحط بالنسبة المئوية جوه الكارت', () => {
  const { document, storage } = loadPage('index.html');
  writeHeaderCache(storage, {
    ...HEADER,
    header_extra_image: 'https://drive.google.com/thumbnail?id=logo&sz=w400',
    header_extra_x: '20',
    header_extra_y: '80',
  });
  renderStoreHeader(document, storage);
  const box = document.querySelector('#store-line');
  const layer = box.querySelector('.hdr-extra-free');
  assert.ok(layer, 'طبقة الموضع الحر موجودة');
  assert.match(layer.getAttribute('style'), /left:20%/);
  assert.match(layer.getAttribute('style'), /top:80%/);
  assert.equal(layer.querySelector('img.hdr-extra').getAttribute('src'), 'https://drive.google.com/thumbnail?id=logo&sz=w400');
  assert.equal(box.querySelector('.hdr-body .hdr-extra'), null, 'مش جوه النص لما الموضع حر');
});

test('من غير إحداثيات: الصورة الزيادة تفضل فوق النص زي الأول', () => {
  const { document, storage } = loadPage('index.html');
  writeHeaderCache(storage, { ...HEADER, header_extra_image: 'https://drive.google.com/thumbnail?id=logo&sz=w400' });
  renderStoreHeader(document, storage);
  const box = document.querySelector('#store-line');
  assert.equal(box.querySelector('.hdr-extra-free'), null);
  assert.ok(box.querySelector('.hdr-body img.hdr-extra'), 'جوه كتلة النص');
});

/* ===== النص بيتسحب أفقيًا + تسلسل الحركات ===== */

test('header_text_x و v_offset بقوا حشو على الكارت (مش إزاحة على النص)', () => {
  const { document, storage } = loadPage('index.html');
  writeHeaderCache(storage, { ...HEADER, header_text_x: '-60', header_v_offset: '12' });
  renderStoreHeader(document, storage);
  const box = document.querySelector('#store-line');
  assert.equal(box.style.paddingInlineStart, '74px');
  assert.equal(box.style.paddingBottom, '24px');
  const css = readFileSync(new URL('../assets/css/app.css', import.meta.url), 'utf8');
  assert.doesNotMatch(css, /left: var\(--hdr-text-x/, 'مفيش left على النص');
});

test('تسلسل الحركات بيشتغل بالترتيب، ولو موجود بيلغي الماركي القديم', () => {
  const { document, storage } = loadPage('index.html');
  writeHeaderCache(storage, {
    ...HEADER,
    header_anim_sequence: 'fade:600:0,zoom_loop:2400:0',
    header_anim_loop: 'marquee',
  });
  renderStoreHeader(document, storage);
  const body = document.querySelector('#store-line .hdr-body');
  assert.ok(body, 'كتلة النص موجودة');
  // الخطوة الأولى بتتحول لحركة CSS معروفة (نفس حركات anim_in القديمة).
  assert.match(body.style.animation, /hdrIn-fade 600ms/);
  assert.doesNotMatch(body.style.animation, /hdrMarquee/, 'التسلسل بيغلب الماركي');
});

/* ===== ملاءمة صورة الخلفية: الصورة كاملة مش مقصوصة ===== */

test('صورة الخلفية بتتبع إعداد المالك، والكارت بياخد نسبة الصورة عشان تظهر كاملة', () => {
  const { document, storage } = loadPage('index.html');
  const url = 'https://drive.google.com/thumbnail?id=bg&sz=w1200';
  writeHeaderCache(storage, { ...HEADER, header_bg_image: url, header_bg_fit: 'cover' });
  renderStoreHeader(document, storage);
  let box = document.querySelector('#store-line');
  assert.match(box.getAttribute('style'), /--hdr-bg-fit: cover/, 'cover من الإعداد');
  writeHeaderCache(storage, { ...HEADER, header_bg_image: url, header_bg_fit: 'contain' });
  renderStoreHeader(document, storage);
  box = document.querySelector('#store-line');
  assert.match(box.getAttribute('style'), /--hdr-bg-fit: contain/, 'contain من الإعداد مش مثبتة cover');
  // النسبة بتيجي من الصورة نفسها، والكارت بيستخدمها في الستايل
  const css = readFileSync(new URL('../assets/css/app.css', import.meta.url), 'utf8');
  assert.match(css, /background-size: var\(--hdr-bg-fit, contain\)/);
  // الارتفاع ثابت مهما كان مقاس الصورة — الصورة هي اللي تصغر (contain) مش الهيدر يكبر.
  assert.match(css, /\.hdr\.has-bg[^{]*\{[^}]*aspect-ratio: var\(--hdr-banner-ar, 2\.6 \/ 1\)/);
  assert.match(css, /max-height: 220px/);
  // الفيديو بيغطي الهيدر (cover) — قرار وائل: مقاس الهيدر ثابت والفيديو هو اللي يتناسب معاه.
  assert.match(css, /\.hdr \.hdr-bg-video \{[^}]*object-fit: cover/);
});

test('ارتفاع الهيدر ثابت: صورة بورتريه ما بتغيّرش ارتفاع الكارت', async () => {
  const { document } = loadPage('index.html');
  const wide = renderHeaderCard(document, { ...HEADER, header_bg_image: 'https://drive.google.com/thumbnail?id=wide&sz=w1200' });
  const tall = renderHeaderCard(document, { ...HEADER, header_bg_image: 'https://drive.google.com/thumbnail?id=tall&sz=w1200' });
  // مفيش نسبة صورة بتحقن في الستايل: الطول والعرض بييجوا من CSS ثابت.
  assert.equal(wide.style.getPropertyValue('--hdr-bg-ar'), '');
  assert.equal(tall.style.getPropertyValue('--hdr-bg-ar'), '');
  assert.equal(wide.className.includes('has-bg'), true);
  assert.equal(tall.className.includes('has-bg'), true);
});

/* ===== إزاحة وتكبير كل سطر في الرسم ===== */

test('إزاحة/تكبير السطر بتتجاهل لحد ما محرر المالك يدعمها', () => {
  const { document, storage } = loadPage('index.html');
  writeHeaderCache(storage, {
    ...HEADER,
    header_line3: 'سطر تالت',
    header_line1_x: '-40',
    header_line1_scale: '150',
    header_line3_y: '20',
  });
  renderStoreHeader(document, storage);
  const box = document.querySelector('#store-line');
  const title = box.querySelector('.store-title');
  assert.equal(title.style.transform, '', 'القيم القديمة ما بتتطبقش');
  const line3 = box.querySelector('.hdr-line3');
  assert.equal(line3.style.transform, '');
  const line2 = box.querySelector('.hdr-line2');
  assert.equal(line2.style.transform, '');
});

/* ===== طلبات الخدمة: مفيش هيدرز بتجبر preflight (كانت بتكسر الهيدر على المتجر الحي) ===== */

test('نداء الخدمة بيستخدم cache-buster في الجسم بس، من غير هيدرز Cache-Control أو cache:no-store', async () => {
  const { callUsers } = await import('../assets/js/data/users-api.js');
  let seen = null;
  const fetchImpl = async (url, options) => {
    seen = options;
    return new Response(JSON.stringify({ ok: true }), { status: 200, headers: { 'Content-Type': 'application/json' } });
  };
  await callUsers('header.get', {}, { url: 'https://example.test/exec', fetchImpl, cacheBust: true });
  assert.ok(seen, 'الطلب اتبعت');
  assert.equal(seen.cache, undefined, 'مفيش cache:no-store لأنه بيجبر preflight');
  const names = Object.keys(seen.headers || {}).map((key) => key.toLowerCase());
  assert.deepEqual(names, ['content-type'], 'هيدر واحد بس: Content-Type');
  assert.match(String(seen.body), /_t=\d+/, 'فيه بصمة وقت في الجسم');
});

/* ===== الإزاحة ما بتقطعش النص: الكارت بيكبر معاها ===== */

test('v_offset بيتحول لحشو على الكارت نفسه فالارتفاع بيكبر والنص ما يتقطعش', () => {
  const { document, storage } = loadPage('index.html');
  writeHeaderCache(storage, { ...HEADER, header_v_offset: '52' });
  renderStoreHeader(document, storage);
  let box = document.querySelector('#store-line');
  assert.equal(box.style.paddingBottom, '64px', 'الكارت بيكبر ٥٢ تحت + الحشو الأصلي');
  assert.equal(box.style.paddingTop, '');
  assert.equal(box.querySelector('.hdr-body').style.top, '', 'مفيش إزاحة top على النص');

  writeHeaderCache(storage, { ...HEADER, header_v_offset: '-40' });
  renderStoreHeader(document, storage);
  box = document.querySelector('#store-line');
  assert.equal(box.style.paddingTop, '52px', 'الكارت بيكبر ٤٠ فوق + الحشو الأصلي');
  assert.equal(box.style.paddingBottom, '');
});

test('text_x بيتحول لحشو أفقي على الكارت', () => {
  const { document, storage } = loadPage('index.html');
  writeHeaderCache(storage, { ...HEADER, header_text_x: '-93' });
  renderStoreHeader(document, storage);
  let box = document.querySelector('#store-line');
  assert.equal(box.style.paddingInlineStart, '107px');
  writeHeaderCache(storage, { ...HEADER, header_text_x: '60' });
  renderStoreHeader(document, storage);
  box = document.querySelector('#store-line');
  assert.equal(box.style.paddingInlineEnd, '74px');
});

/* ===== تسلسل الحركات: بيلعب مرة واحدة وبعدها النص يستقر ===== */

test('تسلسل الحركات ما بيلفش على نفسه: بيلعب مرة ويثبت على آخر خطوة', async () => {
  const { document } = loadPage('index.html');
  const element = document.createElement('span');
  document.body.appendChild(element);
  const stop = playSequence(element, [
    { name: 'fade', ms: 30, delay: 0 },
    { name: 'zoom_in', ms: 30, delay: 0 },
  ]);
  await new Promise((r) => setTimeout(r, 250));
  const settled = element.style.animation;
  assert.match(settled, /hdrIn-zoom_in/, 'آخر خطوة هي اللي ثابتة');
  await new Promise((r) => setTimeout(r, 250));
  assert.equal(element.style.animation, settled, 'ما فيش إعادة تشغيل بعد نهاية التسلسل');
  stop();
});

/* ===== بانر من غير نص: الكارت يترسم بالصورة لوحده ===== */

test('من غير أي سطر نص: الكارت بيترسم بالبانر لوحده (مفيش كتلة نص فاضية)', () => {
  const { document } = loadPage('index.html');
  const url = 'https://drive.google.com/thumbnail?id=bg&sz=w1200';
  const card = renderHeaderCard(document, { header_bg_image: url, header_bg_fit: 'contain' });
  assert.ok(card.classList.contains('hdr'), 'الكارت اترسم');
  assert.ok(card.classList.contains('has-bg'), 'صورة الخلفية متطبقة');
  assert.equal(card.querySelector('.hdr-body'), null, 'مفيش كتلة نص فاضية جوه الكارت');
});

test('سطر فيه حرف غير مرئي بس = سطر فاضي، والبانر لسه بيظهر', () => {
  const { document } = loadPage('index.html');
  const url = 'https://drive.google.com/thumbnail?id=bg&sz=w1200';
  const card = renderHeaderCard(document, { header_line1: '\u200b', header_bg_image: url });
  assert.ok(card.classList.contains('has-bg'));
  assert.equal(card.querySelector('.hdr-body'), null);
  const plain = renderHeaderCard(document, { header_line1: '\u200b' });
  assert.equal(plain.classList.contains('has-bg'), false);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import {
  HEADER_DEFAULTS,
  HEADER_FONTS,
  detectDirection,
  lineDirection,
  colorForWord,
  headerFontLink,
  headerPayload,
  normalizeHeader,
  splitWords,
  typingTotal,
  wordTimings,
} from '../assets/js/header-config.js';

test('الإعدادات الفاضية = مفيش هيدر مخصص، فالمتجر بيفضل على التصميم الحالي', () => {
  const empty = normalizeHeader({});
  assert.equal(empty.enabled, false);
  assert.equal(empty.line1, '');
  assert.equal(empty.line2, '');
  assert.equal(empty.font, HEADER_DEFAULTS.font);
  assert.equal(empty.size, HEADER_DEFAULTS.size);
});

test('أي سطر فيه نص = الهيدر المخصص شغال', () => {
  assert.equal(normalizeHeader({ header_line1: 'روز سويتس' }).enabled, true);
  assert.equal(normalizeHeader({ header_line2: 'عام سعيد' }).enabled, true);
});

test('قيم بايظة بترجع للافتراضي بدل ما تكسر الشكل', () => {
  const broken = normalizeHeader({
    header_line1: '   اسم   المتجر  ',
    header_font: 'comic-sans',
    header_size: '900',
    header_line1_color: 'red',
    header_typing_speed: '5',
    header_wave: 'يمكن',
  });
  assert.equal(broken.line1, 'اسم المتجر', 'المسافات الزيادة بتتشال');
  assert.equal(broken.font, 'cairo');
  assert.equal(broken.size, 44, 'الحجم بيتحدد بأقصى حد مسموح');
  assert.equal(broken.line1Color, HEADER_DEFAULTS.line1Color);
  assert.equal(broken.typingSpeed, 30, 'السرعة بتتحدد بأقل حد مسموح');
  assert.equal(broken.wave, HEADER_DEFAULTS.wave, 'قيمة مش مفهومة بترجع للافتراضي');
});

test('مفاتيح camelCase زي مفاتيح الشيت', () => {
  const camel = normalizeHeader({ line1: 'روز', font: 'amiri', size: 30, typing: false, wave: false });
  const snake = normalizeHeader({ header_line1: 'روز', header_font: 'amiri', header_size: 30, header_typing: 'off', header_wave: 'off' });
  assert.deepEqual(camel, snake);
});

test('الكلمات بتتقسم بالمسافات بس (الحروف العربية بتتوصل)', () => {
  assert.deepEqual(splitWords('حلويات روز ميت الديبه'), ['حلويات', 'روز', 'ميت', 'الديبه']);
  assert.deepEqual(splitWords('   '), []);
});

test('ألوان الكلمات: لون لكل كلمة، والقايمة الأقصر بتلف', () => {
  const colors = ['#ff0000', '#00ff00'];
  assert.equal(colorForWord(colors, '#ffffff', 0), '#ff0000');
  assert.equal(colorForWord(colors, '#ffffff', 1), '#00ff00');
  assert.equal(colorForWord(colors, '#ffffff', 2), '#ff0000');
  assert.equal(colorForWord([], '#123456', 3), '#123456', 'مفيش ألوان كلمات = لون السطر');
  assert.equal(colorForWord(['red', '#00ff00'], '#123456', 0), '#00ff00', 'اللون الغلط بيتشال');
});

test('ترتيب الكتابة حرف حرف بيتحسب من السرعة وعدد الحروف', () => {
  const timings = wordTimings(['روز', 'سويتس'], 100);
  assert.equal(timings[0].typing, 300, '٣ حروف × ١٠٠ مللي');
  assert.equal(timings[0].start, 0);
  assert.equal(timings[1].start, 360, 'بعد الكلمة الأولى ووقفة قصيرة');
  assert.equal(timings[1].typing, 500, '٥ حروف × ١٠٠ مللي');
  assert.equal(typingTotal(['روز', 'سويتس'], 100), 860);
  assert.ok(timings[1].waveStart >= 860, 'الموجة بتبدأ بعد ما الكتابة تخلص');
});

test('لينك الخط: خط واحد بس من القايمة، ومفيش خطوط تانية معاه', () => {
  const link = headerFontLink({ font: 'tajawal' });
  assert.match(link, /fonts\.googleapis\.com/);
  assert.match(link, /family=Tajawal/);
  assert.equal((link.match(/family=/g) || []).length, 1, 'خط واحد في الطلب');
  assert.equal((link.match(/family=/g) || []).length, 1);
  for (const font of HEADER_FONTS) {
    assert.match(headerFontLink({ font: font.key }), new RegExp(`family=${font.family.replace(/ /g, '\\+')}`));
  }
});

test('كل الخطوط مجانية ومعلومة المفتاح والاسم', () => {
  assert.ok(HEADER_FONTS.length >= 7, `عدد الخطوط ${HEADER_FONTS.length}`);
  const keys = new Set();
  for (const font of HEADER_FONTS) {
    assert.ok(font.key && font.family && font.label);
    assert.equal(keys.has(font.key), false, `خط مكرر: ${font.key}`);
    keys.add(font.key);
  }
});

test('اللي بيتبعت للخدمة مفاتيح الشيت و on/off', () => {
  const payload = headerPayload({
    line1: 'روز سويتس',
    line2: 'عام سعيد',
    font: 'changa',
    size: 28,
    line1Colors: ['#ffd36a', '#9ec5ff'],
    typing: false,
  });
  assert.equal(payload.header_line1, 'روز سويتس');
  assert.equal(payload.header_font, 'changa');
  assert.equal(payload.header_size, '28');
  assert.equal(payload.header_line1_colors, '#ffd36a,#9ec5ff');
  assert.equal(payload.header_typing, 'off');
  assert.equal(payload.header_wave, 'on');
});

/* ===== السطور ٣ و٤ و٥ + مقاس كل سطر + مكان الكلام ===== */

test('سطور ٣/٤/٥ بتنشط الهيدر المخصص وبتتقص لـ٤٠ حرف', () => {
  const three = normalizeHeader({ header_line3: 'توصيل لكل المناطق' });
  assert.equal(three.enabled, true);
  assert.equal(three.line3, 'توصيل لكل المناطق');
  assert.equal(normalizeHeader({ header_line4: 'خط رابع' }).line4, 'خط رابع');
  assert.equal(normalizeHeader({ header_line5: 'خط خامس' }).line5, 'خط خامس');
  const long = normalizeHeader({ header_line3: 'ا'.repeat(60) });
  assert.equal([...long.line3].length, 40, 'أقصى طول ٤٠ حرف');
  assert.equal(normalizeHeader({}).line3, '', 'الفاضي = مفيش سطر');
});

test('مقاس كل سطر: فاضي = نسبة من السطر الأول، ومحدد بيتحصر بين ١٨ و٤٤', () => {
  const empty = normalizeHeader({ header_line2: 'سطر', header_line3: 'سطر' });
  assert.equal(empty.size2, null);
  assert.equal(empty.size3, null);
  assert.equal(empty.size4, null);
  assert.equal(empty.size5, null);
  const set = normalizeHeader({ header_size2: '20', header_size3: '44', header_size4: '9', header_size5: '90' });
  assert.equal(set.size2, 20);
  assert.equal(set.size3, 44);
  assert.equal(set.size4, 18, 'أقل من ١٨ بيرجع لـ١٨');
  assert.equal(set.size5, 44, 'أكبر من ٤٤ بيرجع لـ٤٤');
  assert.equal(normalizeHeader({ header_size2: 'كبير' }).size2, null, 'نص مش رقم = فاضي');
});

test('مكان الكلام رأسيًا: من -٤٠ لـ ٨٠، والافتراضي ٠', () => {
  assert.equal(normalizeHeader({}).vOffset, 0);
  assert.equal(normalizeHeader({ header_v_offset: '-40' }).vOffset, -40);
  assert.equal(normalizeHeader({ header_v_offset: '80' }).vOffset, 80);
  assert.equal(normalizeHeader({ header_v_offset: '-200' }).vOffset, -40);
  assert.equal(normalizeHeader({ header_v_offset: '200' }).vOffset, 80);
});

test('ألوان السطور ٣/٤/٥ (لون السطر ولون كل كلمة) بتوصل للمتجر', () => {
  const value = normalizeHeader({
    header_line3: 'أهلا بيكم',
    header_line3_color: '#FF0000',
    header_line3_colors: '#00ff00, #0000ff',
    header_line4_color: 'red',
    header_line5_colors: '#123456',
  });
  assert.equal(value.line3Color, '#ff0000');
  assert.deepEqual(value.line3Colors, ['#00ff00', '#0000ff']);
  assert.equal(value.line4Color, HEADER_DEFAULTS.line4Color, 'لون غلط بيرجع للافتراضي');
  assert.deepEqual(value.line5Colors, ['#123456']);
});

test('الحمولة بتحتوي أسماء الحقول النهائية للسطور الجديدة', () => {
  const payload = headerPayload({
    line3: 'سطر تالت',
    line4: 'سطر رابع',
    line5: 'سطر خامس',
    size2: 20,
    size3: 22,
    size4: 24,
    size5: 26,
    vOffset: -12,
    line3Color: '#ff0000',
    line3Colors: ['#00ff00'],
  });
  assert.equal(payload.header_line3, 'سطر تالت');
  assert.equal(payload.header_line4, 'سطر رابع');
  assert.equal(payload.header_line5, 'سطر خامس');
  assert.equal(payload.header_size2, '20');
  assert.equal(payload.header_size3, '22');
  assert.equal(payload.header_size4, '24');
  assert.equal(payload.header_size5, '26');
  assert.equal(payload.header_v_offset, '-12');
  assert.equal(payload.header_line3_color, '#ff0000');
  assert.equal(payload.header_line3_colors, '#00ff00');
  assert.equal(payload.header_line4_colors, '');
  const empty = headerPayload({ line1: 'روز' });
  assert.equal(empty.header_size2, '', 'السطر اللي مش محدد مقاسه بيتبعت فاضي');
});

/* ===== الملصقات المخصصة والوسائط المتحركة ===== */

test('ملصق مخصص: رابط https أو Data URL مقبول، وغير https بيترفض', () => {
  const value = normalizeHeader({
    header_sticker_custom: 'https://drive.google.com/thumbnail?id=abc&sz=w400',
    header_sticker_custom2: 'data:image/png;base64,AAAA',
    header_sticker_custom3: 'http://example.test/x.png',
  });
  assert.equal(value.stickerCustom, 'https://drive.google.com/thumbnail?id=abc&sz=w400');
  assert.equal(value.stickerCustom2, 'data:image/png;base64,AAAA');
  assert.equal(value.stickerCustom3, '', 'غير https بيترفض');
  assert.equal(normalizeHeader({}).stickerCustom, '', 'الفاضي = بدون ملصق');
});

test('مقاس الملصق: افتراضي ٣٦، والمدى ١٨–٦٤', () => {
  assert.equal(normalizeHeader({}).stickerCustomSize, 36);
  assert.equal(normalizeHeader({ header_sticker_custom_size: '48' }).stickerCustomSize, 48);
  assert.equal(normalizeHeader({ header_sticker_custom_size: '200' }).stickerCustomSize, 64);
  assert.equal(normalizeHeader({ header_sticker_custom_size: '2' }).stickerCustomSize, 18);
  assert.equal(normalizeHeader({}).stickerCustomSize2, null, 'ملصق ٢ بياخد مقاس الأول لو مش محدد');
  assert.equal(normalizeHeader({ header_sticker_custom_size2: '64' }).stickerCustomSize2, 64);
});

test('وسائط الخلفية والصورة الزيادة: النوع الافتراضي صورة، والفيديو وGIF مسموحين', () => {
  const value = normalizeHeader({
    header_bg_media: 'https://drive.google.com/file/d/xyz/preview',
    header_bg_media_type: 'video',
    header_extra_media: 'https://cdn.example.test/anim.gif',
    header_extra_media_type: 'gif',
  });
  assert.equal(value.bgMedia, 'https://drive.google.com/file/d/xyz/preview');
  assert.equal(value.bgMediaType, 'video');
  assert.equal(value.extraMedia, 'https://cdn.example.test/anim.gif');
  assert.equal(value.extraMediaType, 'gif');
  const fallback = normalizeHeader({ header_bg_media: 'https://x.test/a.mp4', header_bg_media_type: 'flash' });
  assert.equal(fallback.bgMediaType, 'image', 'نوع غريب بيرجع لصورة');
  assert.equal(normalizeHeader({ header_bg_media: 'ftp://x/a.mp4' }).bgMedia, '', 'غير https بيترفض');
});

test('الحمولة فيها أسماء حقول الملصقات والوسائط النهائية', () => {
  const payload = headerPayload({
    line1: 'روز',
    stickerCustom: 'https://drive.google.com/thumbnail?id=abc',
    stickerCustomSize: 40,
    bgMedia: 'https://x.test/a.mp4',
    bgMediaType: 'video',
    extraMedia: 'https://x.test/b.gif',
    extraMediaType: 'gif',
  });
  assert.equal(payload.header_sticker_custom, 'https://drive.google.com/thumbnail?id=abc');
  assert.equal(payload.header_sticker_custom_size, '40');
  assert.equal(payload.header_sticker_custom_size2, '');
  assert.equal(payload.header_bg_media, 'https://x.test/a.mp4');
  assert.equal(payload.header_bg_media_type, 'video');
  assert.equal(payload.header_extra_media, 'https://x.test/b.gif');
  assert.equal(payload.header_extra_media_type, 'gif');
});

/* ===== اتجاه كل سطر (عكس الكلام اللاتيني) ===== */

test('اتجاه السطر بيتحدد من لغته: لاتيني = ltr، عربي = rtl، أرقام بس = حسب الحاوية', () => {
  assert.equal(detectDirection('Rose sweets'), 'ltr');
  assert.equal(detectDirection('Happy New Year'), 'ltr');
  assert.equal(detectDirection('حلويات روز'), 'rtl');
  assert.equal(detectDirection('روز Rose'), 'rtl', 'أي عربي في السطر بيخليه rtl');
  assert.equal(detectDirection('٢٠٢٧'), '');
  assert.equal(detectDirection(''), '');
});

test('إعداد اتجاه السطر بيكسب على الكشف التلقائي، والافتراضي auto', () => {
  assert.equal(normalizeHeader({}).line1Dir, 'auto');
  assert.equal(normalizeHeader({ header_line1_dir: 'ltr' }).line1Dir, 'ltr');
  assert.equal(normalizeHeader({ header_line2_dir: 'rtl' }).line2Dir, 'rtl');
  assert.equal(normalizeHeader({ header_line3_dir: 'بالعكس' }).line3Dir, 'auto', 'قيمة غريبة = auto');
  assert.equal(lineDirection('auto', 'Rose sweets'), 'ltr');
  assert.equal(lineDirection('rtl', 'Rose sweets'), 'rtl', 'إعداد المالك بيكسب');
  assert.equal(lineDirection('auto', 'حلويات'), 'rtl');
});

test('الحمولة فيها اتجاه كل سطر', () => {
  const payload = headerPayload({ line1: 'Rose sweets', line1Dir: 'auto', line2Dir: 'ltr' });
  assert.equal(payload.header_line1_dir, 'auto');
  assert.equal(payload.header_line2_dir, 'ltr');
  assert.equal(payload.header_line5_dir, 'auto');
});

test('موضع الصورة الزيادة: من -١٢٠ لـ١٢٠، والفاضي = مكانه الافتراضي', () => {
  assert.equal(normalizeHeader({}).extraX, null);
  assert.equal(normalizeHeader({ header_extra_x: '0' }).extraX, 0);
  assert.equal(normalizeHeader({ header_extra_y: '100' }).extraY, 100);
  assert.equal(normalizeHeader({ header_extra_x: '300' }).extraX, 120);
  const payload = headerPayload({ line1: 'روز', extraX: 25, extraY: 75 });
  assert.equal(payload.header_extra_x, '25');
  assert.equal(payload.header_extra_y, '75');
  assert.equal(headerPayload({ line1: 'روز' }).header_extra_x, '');
});

/* ===== مواضع بالسحب + تسلسل الحركات ===== */

test('مواضع السحب: النص أفقيًا والصورة الزيادة في أي اتجاه، من -١٢٠ لـ١٢٠', () => {
  assert.equal(normalizeHeader({}).textX, 0);
  assert.equal(normalizeHeader({ header_text_x: '-90' }).textX, -90);
  assert.equal(normalizeHeader({ header_text_x: '500' }).textX, 120);
  assert.equal(normalizeHeader({ header_extra_x: '-120' }).extraX, -120);
  assert.equal(normalizeHeader({ header_extra_y: '120' }).extraY, 120);
  assert.equal(normalizeHeader({ header_extra_x: '-500' }).extraX, -120);
  assert.equal(normalizeHeader({}).extraX, null, 'من غير سحب = مكانه الافتراضي');
});

test('مقاس الصورة الزيادة بقى لحد ١٦٠', () => {
  assert.equal(normalizeHeader({ header_extra_size: '120' }).extraSize, 120);
  assert.equal(normalizeHeader({ header_extra_size: '400' }).extraSize, 160);
  assert.equal(normalizeHeader({ header_extra_size: '5' }).extraSize, 18);
});

test('تسلسل الحركات: بيتقرأ بالترتيب، والخطوات المجهولة بتتشال', () => {
  const value = normalizeHeader({
    header_anim_sequence: 'fade:600:0, zoom_loop:2400:0 , shake:1200:100, teleport:900:0, none:500:0',
  });
  assert.deepEqual(value.animSequence.map((s) => s.name), ['fade', 'zoom_loop', 'shake']);
  assert.equal(value.animSequence[1].ms, 2400);
  assert.equal(value.animSequence[2].delay, 100);
  assert.deepEqual(normalizeHeader({}).animSequence, []);
  const payload = headerPayload({ line1: 'روز', animSequence: [{ name: 'fade', ms: 600, delay: 0 }] });
  assert.equal(payload.header_anim_sequence, 'fade:600:0');
});

test('ملاءمة صورة الخلفية: contain افتراضي وcover مسموح، وأي حاجة تانية contain', () => {
  assert.equal(normalizeHeader({}).bgFit, 'contain');
  assert.equal(normalizeHeader({ header_bg_fit: 'cover' }).bgFit, 'cover');
  assert.equal(normalizeHeader({ header_bg_fit: 'stretch' }).bgFit, 'contain');
  assert.equal(headerPayload({ line1: 'روز', bgFit: 'cover' }).header_bg_fit, 'cover');
});

/* ===== إزاحة وتكبير كل سطر لوحده ===== */

test('كل سطر له إزاحة وتكبير خاص: من -١٢٠ لـ١٢٠ و٥٠–٢٠٠٪، والفاضي = طبيعي', () => {
  const value = normalizeHeader({
    header_line1_x: '-40', header_line1_y: '25', header_line1_scale: '150',
    header_line3_scale: '300', header_line5_x: '-999',
  });
  assert.equal(value.lineX[0], -40);
  assert.equal(value.lineY[0], 25);
  assert.equal(value.lineScale[0], 150);
  assert.equal(value.lineScale[2], 200, 'أقصى تكبير ٢٠٠');
  assert.equal(value.lineX[4], -120, 'أقصى إزاحة -١٢٠');
  assert.equal(value.lineX[1], null, 'السطر التاني من غير إعداد = مكانه الطبيعي');
  assert.equal(value.lineScale[4], null);
  const payload = headerPayload({ line1: 'روز', line1X: -40, line2Scale: 120 });
  assert.equal(payload.header_line1_x, '-40');
  assert.equal(payload.header_line2_scale, '120');
  assert.equal(payload.header_line3_y, '');
});

test('Header entry and exit duration accept 4000 ms in the render and save contract', () => {
  const input = {
    header_line1: 'روز', header_anim_in_ms: '4000', header_anim_out_ms: '4100',
    header_anim_out_delay: '4100', header_anim_loop_ms: '5000',
    header_anim_sequence: 'slide_up:4000:0,slide_down:4200:0,pulse:4000:0',
  };
  const config = normalizeHeader(input);
  assert.equal(config.animInMs, 4000);
  assert.equal(config.animOutMs, 4000);
  assert.equal(config.animOutDelay, 3000);
  assert.equal(config.animLoopMs, 5000);
  const payload = headerPayload(config);
  assert.equal(payload.header_anim_in_ms, '4000');
  assert.equal(payload.header_anim_out_ms, '4000');
  assert.equal(payload.header_anim_sequence, 'slide_up:4000:0,slide_down:4000:0,pulse:3000:0');
});

test('وسائط الهيدر: mp4 بيدخل كفيديو، وروابط درايف بتتحول للرابط المباشر', async () => {
  const { normalizeHeader, mediaTypeOf, directMediaUrl } = await import('../assets/js/header-config.js');
  assert.equal(mediaTypeOf('mp4', 'image'), 'video');
  assert.equal(directMediaUrl('https://drive.google.com/file/d/10Wv2gR-NpWSck2q2y2LyKOqDZE-K-cLM/view?usp=sharing'),
    'https://drive.google.com/uc?export=view&id=10Wv2gR-NpWSck2q2y2LyKOqDZE-K-cLM');
  const mp4 = normalizeHeader({ header_bg_media: 'https://x.test/movie.mp4', header_line1: 'أ', header_line2: 'ب' });
  assert.equal(mp4.bgMediaType, 'video', 'mp4 من غير نوع صريح = فيديو');
  const gif = normalizeHeader({ header_bg_media: 'https://x.test/a.gif', header_line1: 'أ', header_line2: 'ب' });
  assert.equal(gif.bgMediaType, 'gif');
});

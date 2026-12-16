import test from 'node:test';
import assert from 'node:assert/strict';
import {
  HEADER_DEFAULTS,
  HEADER_FONTS,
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

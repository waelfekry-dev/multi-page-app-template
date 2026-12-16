// إعدادات هيدر المتجر: الخطوط المسموح بيها، الحدود، وتوحيد القيم الجاية من تبويب «الإعدادات».
// الملف ده مشترك بين المتجر ومحرر الهيدر، فاللي بيتشاف في المعاينة هو نفسه اللي بيتنشر.
// كل الخطوط هنا مجانية الترخيص (SIL Open Font License) ومستضافة على Google Fonts.

export const HEADER_FONTS = [
  { key: 'cairo', label: 'القاهرة', family: 'Cairo', weights: '700;900' },
  { key: 'tajawal', label: 'تجوال', family: 'Tajawal', weights: '700;800' },
  { key: 'almarai', label: 'المراعي', family: 'Almarai', weights: '700;800' },
  { key: 'changa', label: 'شنقا', family: 'Changa', weights: '600;700' },
  { key: 'reemkufi', label: 'ريم كوفي', family: 'Reem Kufi', weights: '600;700' },
  { key: 'lalezar', label: 'لاله زار', family: 'Lalezar', weights: '400' },
  { key: 'amiri', label: 'أميري', family: 'Amiri', weights: '700' },
];

// مفاتيح تبويب «الإعدادات» في الشيت (المفتاح في العمود الأول والقيمة في التاني).
export const HEADER_KEYS = {
  line1: 'header_line1',
  line2: 'header_line2',
  font: 'header_font',
  size: 'header_size',
  line1Color: 'header_line1_color',
  line2Color: 'header_line2_color',
  line1Colors: 'header_line1_colors',
  line2Colors: 'header_line2_colors',
  typing: 'header_typing',
  speed: 'header_typing_speed',
  wave: 'header_wave',
  sparkle: 'header_sparkle',
  ornament: 'header_ornament',
  updated: 'header_updated',
};

export const HEADER_LIMITS = {
  text: 40, // أقصى طول لكل سطر
  words: 12, // أقصى عدد كلمات بنلوّنها
  size: [18, 44], // حجم خط السطر الأول
  speed: [30, 200], // مللي ثانية لكل حرف
};

export const HEADER_DEFAULTS = {
  font: 'cairo',
  size: 24,
  line1Color: '#ffd36a',
  line2Color: '#fff3c4',
  typing: true,
  speed: 90,
  wave: true,
  sparkle: true,
  ornament: true,
};

const HEX_COLOR = /^#[0-9a-f]{6}$/i;
const ON_WORDS = ['on', '1', 'true', 'yes', 'شغال', 'مفعل', 'مفتوح'];
const OFF_WORDS = ['off', '0', 'false', 'no', 'مقفول', 'متوقف', 'مقفل'];

export function isHexColor(value) {
  return HEX_COLOR.test(String(value == null ? '' : value).trim());
}

// نص السطر: من غير رموز تحكم، مسافات واحدة، وبطول محدود.
export function cleanLine(value, max = HEADER_LIMITS.text) {
  return String(value == null ? '' : value)
    .replace(/[\u0000-\u001f\u007f]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, max);
}

// كلمات السطر بالترتيب (المسافات بس هي الفاصل، والكلمة نفسها ما بتتقسمش).
export function splitWords(text) {
  const clean = cleanLine(text);
  if (!clean) return [];
  return clean.split(' ').filter(Boolean);
}

export function isHeaderFont(key) {
  const value = String(key == null ? '' : key).trim().toLowerCase();
  return HEADER_FONTS.some((font) => font.key === value || font.family.toLowerCase() === value);
}

export function headerFont(key) {
  const value = String(key == null ? '' : key).trim().toLowerCase();
  return HEADER_FONTS.find((font) => font.key === value || font.family.toLowerCase() === value) || HEADER_FONTS[0];
}

export function colorList(value) {
  return String(value == null ? '' : value)
    .split(',')
    .map((part) => part.trim().toLowerCase())
    .filter(isHexColor)
    .slice(0, HEADER_LIMITS.words);
}

// لون الكلمة رقم index: لون الكلمة لو محدد، وإلا لون السطر، ولو قايمة الألوان أقصر بتلف.
export function colorForWord(colors, baseColor, index) {
  const list = Array.isArray(colors) ? colors.filter(isHexColor) : colorList(colors);
  if (!list.length) return isHexColor(baseColor) ? String(baseColor).toLowerCase() : HEADER_DEFAULTS.line1Color;
  return list[index % list.length];
}

export function boolOf(value, fallback) {
  const raw = String(value == null ? '' : value).trim().toLowerCase();
  if (!raw) return fallback;
  if (ON_WORDS.includes(raw)) return true;
  if (OFF_WORDS.includes(raw)) return false;
  return fallback;
}

export function intOf(value, [min, max], fallback) {
  const raw = String(value == null ? '' : value).replace(/[^0-9.-]/g, '');
  const number = Number(raw);
  if (!raw || !Number.isFinite(number)) return fallback;
  return Math.min(max, Math.max(min, Math.round(number)));
}

// توحيد الإعدادات: بتقبل مفاتيح الشيت (snake_case) أو أسماء الكود (camelCase).
// الإعدادات «مفعلة» بس لما يكون فيه نص في سطر أول أو تاني — غير كده المتجر بيرسم الهيدر الحالي زي ما هو.
export function normalizeHeader(raw = {}) {
  const source = raw && typeof raw === 'object' ? raw : {};
  const read = (...names) => {
    for (const name of names) {
      if (Object.prototype.hasOwnProperty.call(source, name)) return source[name];
    }
    return undefined;
  };
  const line1 = cleanLine(read('header_line1', 'line1'));
  const line2 = cleanLine(read('header_line2', 'line2'));
  return {
    enabled: Boolean(line1 || line2),
    line1,
    line2,
    font: headerFont(read('header_font', 'font')).key,
    size: intOf(read('header_size', 'size'), HEADER_LIMITS.size, HEADER_DEFAULTS.size),
    line1Color: isHexColor(read('header_line1_color', 'line1Color'))
      ? String(read('header_line1_color', 'line1Color')).toLowerCase()
      : HEADER_DEFAULTS.line1Color,
    line2Color: isHexColor(read('header_line2_color', 'line2Color'))
      ? String(read('header_line2_color', 'line2Color')).toLowerCase()
      : HEADER_DEFAULTS.line2Color,
    line1Colors: colorList(read('header_line1_colors', 'line1Colors')),
    line2Colors: colorList(read('header_line2_colors', 'line2Colors')),
    typing: boolOf(read('header_typing', 'typing'), HEADER_DEFAULTS.typing),
    speed: intOf(read('header_typing_speed', 'speed'), HEADER_LIMITS.speed, HEADER_DEFAULTS.speed),
    wave: boolOf(read('header_wave', 'wave'), HEADER_DEFAULTS.wave),
    sparkle: boolOf(read('header_sparkle', 'sparkle'), HEADER_DEFAULTS.sparkle),
    ornament: boolOf(read('header_ornament', 'ornament'), HEADER_DEFAULTS.ornament),
  };
}

// الشكل اللي بيتبعت للخدمة عند الحفظ (مفاتيح الشيت + on/off).
export function headerPayload(config = {}) {
  const value = normalizeHeader(config);
  const onOff = (flag) => (flag ? 'on' : 'off');
  return {
    [HEADER_KEYS.line1]: value.line1,
    [HEADER_KEYS.line2]: value.line2,
    [HEADER_KEYS.font]: value.font,
    [HEADER_KEYS.size]: String(value.size),
    [HEADER_KEYS.line1Color]: value.line1Color,
    [HEADER_KEYS.line2Color]: value.line2Color,
    [HEADER_KEYS.line1Colors]: value.line1Colors.join(','),
    [HEADER_KEYS.line2Colors]: value.line2Colors.join(','),
    [HEADER_KEYS.typing]: onOff(value.typing),
    [HEADER_KEYS.speed]: String(value.speed),
    [HEADER_KEYS.wave]: onOff(value.wave),
    [HEADER_KEYS.sparkle]: onOff(value.sparkle),
    [HEADER_KEYS.ornament]: onOff(value.ornament),
  };
}

// لينك الخط المختار بس (خط واحد لكل تحميل، مش السبعة كلهم).
export function headerFontLink(config = {}) {
  const font = headerFont(config.font);
  const weights = font.weights ? `:wght@${font.weights}` : '';
  const family = font.family.replace(/ /g, '+');
  return `https://fonts.googleapis.com/css2?family=${family}${weights}&display=swap`;
}

// ترتيب ظهور الكلمات: كل كلمة بتاخد وقتها حسب عدد حروفها وسرعة الكتابة،
// والموجة بتبدأ بعد ما الكتابة تخلص. كله محسوب هنا عشان المعاينة والمتجر يتفقوا بالظبط.
export function wordTimings(words, speed = HEADER_DEFAULTS.speed) {
  const ms = intOf(speed, HEADER_LIMITS.speed, HEADER_DEFAULTS.speed);
  let cursor = 0;
  const rows = (Array.isArray(words) ? words : []).map((word) => {
    const letters = Math.max(1, [...String(word)].length);
    const typing = letters * ms;
    const row = { letters, typing, start: cursor };
    cursor += typing + 60;
    return row;
  });
  const total = rows.length ? rows[rows.length - 1].start + rows[rows.length - 1].typing : 0;
  return rows.map((row, index) => ({ ...row, waveStart: total + index * 180 }));
}

export function typingTotal(words, speed = HEADER_DEFAULTS.speed) {
  const timings = wordTimings(words, speed);
  const last = timings[timings.length - 1];
  return last ? last.start + last.typing : 0;
}

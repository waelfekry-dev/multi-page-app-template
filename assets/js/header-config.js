// إعدادات هيدر المتجر: الخطوط، الزخارف، المؤثرات، الحدود، وتوحيد القيم الجاية من تبويب «الإعدادات».
// الملف ده مشترك بين المتجر ومحرر الهيدر وتطبيق المالك، فاللي بيتشاف في المعاينة هو نفسه اللي بيتنشر.
// كل الخطوط مجانية الترخيص (SIL Open Font License) على Google Fonts، وكل الزخارف SVG محلي في الكود.

export const HEADER_FONTS = [
  { key: 'cairo', label: 'القاهرة', family: 'Cairo', weights: '700;900' },
  { key: 'tajawal', label: 'تجوال', family: 'Tajawal', weights: '700;800' },
  { key: 'almarai', label: 'المراعي', family: 'Almarai', weights: '700;800' },
  { key: 'changa', label: 'شنقا', family: 'Changa', weights: '600;700' },
  { key: 'reemkufi', label: 'ريم كوفي', family: 'Reem Kufi', weights: '600;700' },
  { key: 'lalezar', label: 'لاله زار', family: 'Lalezar', weights: '400' },
  { key: 'amiri', label: 'أميري', family: 'Amiri', weights: '700' },
];

// ١٢ زخرفة SVG حوالين النص: مفيش صور ولا مكتبات، وبتتحرك مع الموج.
export const HEADER_STICKERS = [
  { key: 'star', label: 'نجمة', path: 'M12 3l2.6 6.1 6.6.5-5 4.3 1.5 6.5L12 17l-5.7 3.4 1.5-6.5-5-4.3 6.6-.5z', fill: true },
  { key: 'sparkle', label: 'بريق', path: 'M12 2l1.8 5.2L19 9l-5.2 1.8L12 16l-1.8-5.2L5 9l5.2-1.8z', fill: true },
  { key: 'rose', label: 'وردة', path: 'M12 4c2 0 3.5 1.4 3.5 3.2 0 1.4-.9 2.4-2 2.9 1.9.4 3.5 1.9 3.5 4 0 2.4-2.2 4.4-5 4.4s-5-2-5-4.4c0-2.1 1.6-3.6 3.5-4-1.1-.5-2-1.5-2-2.9C8.5 5.4 10 4 12 4z' },
  { key: 'leaf', label: 'ورقة', path: 'M5 19c0-7 5-12 14-12 0 8-5 13-14 12z' },
  { key: 'heart', label: 'قلب', path: 'M12 20s-7-4.4-7-9.2A3.8 3.8 0 0 1 12 8a3.8 3.8 0 0 1 7 2.8C19 15.6 12 20 12 20z' },
  { key: 'crescent', label: 'هلال', path: 'M15 4a8 8 0 1 0 0 16 6.5 6.5 0 0 1 0-16z', fill: true },
  { key: 'dots', label: 'نقط', path: 'M6 12h.01M12 12h.01M18 12h.01' },
  { key: 'line', label: 'خط', path: 'M4 12h16' },
  { key: 'flourish', label: 'زخرفة', path: 'M4 16c4 0 6-8 10-8s6 8 6 8' },
  { key: 'ribbon', label: 'شريطة', path: 'M6 4h12l-2 8 2 8H6l2-8z' },
  { key: 'snow', label: 'ندفة', path: 'M12 3v18M4.5 7.5l15 9M19.5 7.5l-15 9' },
  { key: 'confetti', label: 'كونفيتي', path: 'M5 6l2 3M14 4l1 3M19 9l-2 2M8 15l2 2M16 15l2 3' },
];

// ٣ أشكال خلفية للنص (فقاعات).
export const HEADER_BUBBLES = [
  { key: 'none', label: 'بدون' },
  { key: 'pill', label: 'كبسولة' },
  { key: 'card', label: 'كارت' },
  { key: 'ribbon', label: 'شريطة' },
];

export const HEADER_WEIGHTS = [
  { key: 'normal', label: 'عادي', value: 600 },
  { key: 'bold', label: 'عريض', value: 800 },
  { key: 'black', label: 'أعرض', value: 900 },
];

// مفاتيح تبويب «الإعدادات» في الشيت (المفتاح في العمود الأول والقيمة في التاني).
export const HEADER_KEYS = {
  line1: 'header_line1',
  line2: 'header_line2',
  line3: 'header_line3',
  line4: 'header_line4',
  line5: 'header_line5',
  font: 'header_font',
  size: 'header_size',
  size2: 'header_size2',
  size3: 'header_size3',
  size4: 'header_size4',
  size5: 'header_size5',
  vOffset: 'header_v_offset',
  line1Color: 'header_line1_color',
  line2Color: 'header_line2_color',
  line3Color: 'header_line3_color',
  line4Color: 'header_line4_color',
  line5Color: 'header_line5_color',
  line1Colors: 'header_line1_colors',
  line2Colors: 'header_line2_colors',
  line3Colors: 'header_line3_colors',
  line4Colors: 'header_line4_colors',
  line5Colors: 'header_line5_colors',
  line1Dir: 'header_line1_dir',
  line2Dir: 'header_line2_dir',
  line3Dir: 'header_line3_dir',
  line4Dir: 'header_line4_dir',
  line5Dir: 'header_line5_dir',
  line1X: 'header_line1_x', line1Y: 'header_line1_y', line1Scale: 'header_line1_scale',
  line2X: 'header_line2_x', line2Y: 'header_line2_y', line2Scale: 'header_line2_scale',
  line3X: 'header_line3_x', line3Y: 'header_line3_y', line3Scale: 'header_line3_scale',
  line4X: 'header_line4_x', line4Y: 'header_line4_y', line4Scale: 'header_line4_scale',
  line5X: 'header_line5_x', line5Y: 'header_line5_y', line5Scale: 'header_line5_scale',
  weight: 'header_weight',
  italic: 'header_italic',
  letterSpacing: 'header_letter_spacing',
  opacity: 'header_opacity',
  direction: 'header_direction',
  align: 'header_align',
  style: 'header_style',
  typing: 'header_typing',
  typingSpeed: 'header_typing_speed',
  wave: 'header_wave',
  waveSpeed: 'header_wave_speed',
  sparkle: 'header_sparkle',
  sparkleSpeed: 'header_sparkle_speed',
  rise: 'header_rise',
  riseSpeed: 'header_rise_speed',
  shake: 'header_shake',
  shakeSpeed: 'header_shake_speed',
  fade: 'header_fade',
  fadeSpeed: 'header_fade_speed',
  ornament: 'header_ornament',
  stickers: 'header_stickers',
  stickerCustom: 'header_sticker_custom',
  stickerCustom2: 'header_sticker_custom2',
  stickerCustom3: 'header_sticker_custom3',
  stickerCustomSize: 'header_sticker_custom_size',
  stickerCustomSize2: 'header_sticker_custom_size2',
  stickerCustomSize3: 'header_sticker_custom_size3',
  bubble: 'header_bubble',
  bubbleColor: 'header_bubble_color',
  bubbleAlpha: 'header_bubble_alpha',
  frameWidth: 'header_frame_width',
  frameColor: 'header_frame_color',
  shadowOffset: 'header_shadow_offset',
  shadowColor: 'header_shadow_color',
  bgImage: 'header_bg_image',
  bgOverlay: 'header_bg_overlay',
  bgColor: 'header_bg_color',
  extraImage: 'header_extra_image',
  extraWhere: 'header_extra_where',
  extraSize: 'header_extra_size',
  bgMedia: 'header_bg_media',
  bgMediaType: 'header_bg_media_type',
  extraMedia: 'header_extra_media',
  extraMediaType: 'header_extra_media_type',
  extraX: 'header_extra_x',
  extraY: 'header_extra_y',
  textX: 'header_text_x',
  bgFit: 'header_bg_fit',
  animIn: 'header_anim_in',
  animInMs: 'header_anim_in_ms',
  animInDelay: 'header_anim_in_delay',
  animOut: 'header_anim_out',
  animOutMs: 'header_anim_out_ms',
  animOutDelay: 'header_anim_out_delay',
  animLoop: 'header_anim_loop',
  animLoopMs: 'header_anim_loop_ms',
  animLoopDelay: 'header_anim_loop_delay',
  animLoop2: 'header_anim_loop2',
  animLoop2Ms: 'header_anim_loop2_ms',
  animSequence: 'header_anim_sequence',
  marqueeDir: 'header_marquee_dir',
  marqueeSpeed: 'header_marquee_speed',
  neon: 'header_neon',
  neonColor: 'header_neon_color',
  shadow3d: 'header_shadow_3d',
  shadow3dDepth: 'header_shadow_3d_depth',
  highlight: 'header_highlight',
  highlightColor: 'header_highlight_color',
  blend: 'header_blend',
  particles: 'header_particles',
  particlesDensity: 'header_particles_density',
  particlesSpeed: 'header_particles_speed',
  particlesSize: 'header_particles_size',
  particlesColor: 'header_particles_color',
  updated: 'header_updated',
};

// حركات النص: دخول / خروج / لوب (ممكن لوبين مع بعض).
export const HEADER_ANIM_IN = ['none', 'fade', 'typewriter', 'bounce_up', 'spring', 'zoom_in', 'blur_reveal', 'split', 'fold', 'flip_up', 'slide_up', 'slide_side'];
export const HEADER_ANIM_OUT = ['none', 'fade', 'slide_down', 'scale_down', 'blur_out', 'glitch'];
export const HEADER_ANIM_LOOP = ['none', 'marquee', 'wave', 'pulse', 'neon_flicker', 'shine', 'gradient', 'shake', 'zoom_loop'];
export const HEADER_PARTICLES = ['rain', 'snow', 'leaves', 'petals', 'fireworks', 'balloons', 'confetti', 'ramadan', 'stars'];
export const HEADER_PARTICLES_DENSITY = ['low', 'medium', 'high'];
export const PARTICLE_COUNTS = { low: 8, medium: 16, high: 28 };

export const HEADER_LIMITS = {
  text: 40, // أقصى طول لكل سطر
  words: 12, // أقصى عدد كلمات بنلوّنها
  stickers: 6, // أقصى عدد زخارف حوالين النص
  size: [18, 44], // حجم خط السطر الأول
  lineSize: [18, 44], // حجم كل سطر من التاني للخامس (فاضي = نسبة من حجم السطر الأول)
  vOffset: [-40, 80], // تحريك كتلة الكلام فوق أو تحت بالبكسل
  freePos: [-120, 120], // مواضع بالسحب: النص أفقيًا والصورة الزيادة في أي اتجاه
  sequence: 8, // أقصى عدد خطوات في تسلسل الحركات
  lineScale: [50, 200], // معامل تكبير كل سطر بالنسبة المئوية
  speed: [30, 200], // مللي ثانية لكل حرف (الكتابة)
  effectSpeed: [300, 6000], // مدة الحركة بالمللي ثانية (موج/لمعة/ظهور/اهتزاز/تلاشي)
  letterSpacing: [-2, 8],
  opacity: [40, 100],
  bubbleAlpha: [0, 100],
  extraSize: [18, 160],
  stickerSize: [18, 64],
  animMs: [150, 4000],
  sequenceLoopMs: [150, 3000],
  animDelay: [0, 3000],
  loopMs: [300, 6000],
  marqueeSpeed: [10, 200],
  shadow3dDepth: [0, 12],
  blend: [0, 100],
  particlesSpeed: [1, 5],
  particlesSize: [8, 24],
  frameWidth: [0, 8],
  shadowOffset: [0, 12],
  bgOverlay: [0, 90],
};

export const HEADER_DEFAULTS = {
  font: 'cairo',
  size: 24,
  // مقاسات السطور ٢–٥: null = المتجر بيحسبها بنسبة من حجم السطر الأول (زي التصميم الحالي).
  size2: null,
  size3: null,
  size4: null,
  size5: null,
  vOffset: 0,
  line1Color: '#ffd36a',
  line2Color: '#fff3c4',
  line3Color: '#fff3c4',
  line4Color: '#fff3c4',
  line5Color: '#fff3c4',
  weight: 'black',
  italic: false,
  letterSpacing: 0,
  opacity: 100,
  direction: 'rtl',
  align: 'center',
  style: 'classic',
  typing: true,
  typingSpeed: 90,
  wave: true,
  waveSpeed: 3000,
  sparkle: true,
  sparkleSpeed: 2600,
  rise: false,
  riseSpeed: 900,
  shake: false,
  shakeSpeed: 1400,
  fade: false,
  fadeSpeed: 3600,
  ornament: true,
  stickers: [],
  stickerCustom: '',
  stickerCustom2: '',
  stickerCustom3: '',
  stickerCustomSize: 36,
  stickerCustomSize2: null,
  stickerCustomSize3: null,
  bubble: 'none',
  bubbleColor: '#12204a',
  bubbleAlpha: 55,
  frameWidth: 0,
  frameColor: '#ffd36a',
  shadowOffset: 0,
  shadowColor: '#000000',
  bgImage: '',
  bgOverlay: 35,
  bgColor: '',
  // ملاءمة صورة الخلفية: contain = الصورة كاملة من غير قص (الافتراضي)، cover = تملّي الكارت بالقص.
  bgFit: 'contain',
  extraImage: '',
  extraWhere: 'above',
  extraSize: 28,
  bgMedia: '',
  bgMediaType: 'image',
  extraMedia: '',
  extraMediaType: 'image',
  // موضع حر للصورة الزيادة جوه الكارت بالنسبة المئوية (null = مكانه الافتراضي فوق/جنب النص).
  extraX: null,
  extraY: null,
  textX: 0,
  animIn: 'none',
  animInMs: 600,
  animInDelay: 0,
  animOut: 'none',
  animOutMs: 600,
  animOutDelay: 0,
  animLoop: 'none',
  animLoopMs: 3000,
  animLoopDelay: 0,
  animLoop2: 'none',
  animLoop2Ms: 3000,
  animSequence: [],
  marqueeDir: 'rtl',
  marqueeSpeed: 60,
  neon: false,
  neonColor: '#ff4fd8',
  shadow3d: false,
  shadow3dDepth: 4,
  highlight: false,
  highlightColor: '#ffe066',
  blend: 100,
  particles: [],
  particlesDensity: 'medium',
  particlesSpeed: 3,
  particlesSize: 14,
  particlesColor: '',
};

const HEX_COLOR = /^#[0-9a-f]{6}$/i;
const ON_WORDS = ['on', '1', 'true', 'yes', 'شغال', 'مفعل', 'مفتوح'];
const OFF_WORDS = ['off', '0', 'false', 'no', 'مقفول', 'متوقف', 'مقفل'];
const DIRECTIONS = ['rtl', 'ltr'];
const ALIGNS = ['right', 'center', 'left'];

export function isHexColor(value) {
  return HEX_COLOR.test(String(value == null ? '' : value).trim());
}

// نص السطر: من غير رموز تحكم، مسافات واحدة، وبطول محدود.
export function cleanLine(value, max = HEADER_LIMITS.text) {
  return String(value == null ? '' : value)
    // حروف مش ظاهرة (zero-width و BOM): سطر فيه الحروف دي بس = سطر فاضي.
    .replace(/[\u200b-\u200d\u2060\ufeff]/g, '')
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

export function headerWeight(key) {
  const value = String(key == null ? '' : key).trim().toLowerCase();
  return HEADER_WEIGHTS.find((item) => item.key === value) || HEADER_WEIGHTS.find((item) => item.key === HEADER_DEFAULTS.weight);
}

export function headerSticker(key) {
  const value = String(key == null ? '' : key).trim().toLowerCase();
  return HEADER_STICKERS.find((item) => item.key === value) || null;
}

export function headerBubble(key) {
  const value = String(key == null ? '' : key).trim().toLowerCase();
  return HEADER_BUBBLES.some((item) => item.key === value) ? value : HEADER_DEFAULTS.bubble;
}

export function colorList(value) {
  return String(value == null ? '' : value)
    .split(',')
    .map((part) => part.trim().toLowerCase())
    .filter(isHexColor)
    .slice(0, HEADER_LIMITS.words);
}

export function stickerList(value) {
  return String(value == null ? '' : value)
    .split(',')
    .map((part) => part.trim().toLowerCase())
    .filter((part) => Boolean(headerSticker(part)))
    .slice(0, HEADER_LIMITS.stickers);
}

// لون الكلمة رقم index: لون الكلمة لو محدد، وإلا لون السطر، ولو قايمة الألوان أقصر بتلف.
export function colorForWord(colors, baseColor, index) {
  const list = Array.isArray(colors) ? colors.filter(isHexColor) : colorList(colors);
  if (!list.length) return isHexColor(baseColor) ? String(baseColor).toLowerCase() : HEADER_DEFAULTS.line1Color;
  return list[index % list.length];
}

// قيمة من قايمة مسموحة، وأي حاجة تانية بترجع للافتراضي.
export function enumOf(value, allowed, fallback) {
  const raw = String(value == null ? '' : value).trim().toLowerCase();
  return allowed.includes(raw) ? raw : fallback;
}

export function particleList(value) {
  return String(value == null ? '' : value)
    .split(',')
    .map((part) => part.trim().toLowerCase())
    .filter((part) => HEADER_PARTICLES.includes(part))
    .filter((part, index, list) => list.indexOf(part) === index);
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

// مقاس اختياري (سطر أو ملصق): فاضي = مفيش قيمة، والمتجر بيحسبها بنفسه.
export function optionalSizeOf(value, range = HEADER_LIMITS.lineSize) {
  const raw = String(value == null ? '' : value).replace(/[^0-9.-]/g, '');
  if (!raw) return null;
  const number = Number(raw);
  if (!Number.isFinite(number)) return null;
  return Math.min(range[1], Math.max(range[0], Math.round(number)));
}

// مقاس السطر: نفس الدالة، بنطاق السطور.
export function lineSizeOf(value) {
  return optionalSizeOf(value, HEADER_LIMITS.lineSize);
}

// رابط صورة خلفية مسموح: درايف أو الموقع نفسه، وبس https.
export function safeImageUrl(value) {
  const raw = String(value == null ? '' : value).trim();
  if (!/^https:\/\//i.test(raw)) return '';
  const host = raw.replace(/^https:\/\//i, '').split('/')[0].toLowerCase();
  const allowed = ['drive.google.com', 'docs.google.com', 'lh3.googleusercontent.com'];
  const ok = allowed.includes(host) || host.endsWith('.googleusercontent.com');
  return ok ? raw.slice(0, 500) : '';
}

// رابط وسائط (صورة/فيديو/GIF): https بس. الفيديوهات والصور المتحركة بتيجي من درايف أو أي استضافة https.
export function safeMediaUrl(value) {
  const raw = String(value == null ? '' : value).trim();
  return /^https:\/\//i.test(raw) ? raw.slice(0, 500) : '';
}

// ملصق المالك: رابط https أو صورة مرفوعة Data URL (الخدمة بترفعها درايف وقت الحفظ).
export function safeStickerUrl(value) {
  const raw = String(value == null ? '' : value).trim();
  if (/^data:image\/(png|jpe?g|webp);base64,[a-z0-9+/=\s]+$/i.test(raw)) return raw;
  return safeMediaUrl(raw);
}

// اتجاه السطر من لغته: لاتيني بحت = شمال لليمين، وفيه عربي = يمين لشمال.
// السطور في المتجر كلمات منفصلة (spans)، فلو الحاوية rtl الكلمات اللاتينية بتتقلب،
// وده اللي كان بيخلي «Rose sweets» تظهر «SWEETS ROSE».
// تسلسل الحركات: "name:ms:delay" مفصولة بفواصل. الأسماء المعروفة بس، وبحد أقصى ٨ خطوات.
function sequenceDuration(name, value) {
  const transition = HEADER_ANIM_IN.includes(name) || HEADER_ANIM_OUT.includes(name);
  return intOf(value, transition ? HEADER_LIMITS.animMs : HEADER_LIMITS.sequenceLoopMs, 600);
}

export function animSequenceOf(value) {
  // ممكن تيجي نص من الشيت أو مصفوفة خطوات من الكود.
  if (Array.isArray(value)) {
    return value.slice(0, HEADER_LIMITS.sequence).map((step) => {
      const item = step && typeof step === 'object' ? step : {};
      const name = String(item.name || '').toLowerCase();
      return {
        name,
        ms: sequenceDuration(name, item.ms),
        delay: intOf(item.delay, HEADER_LIMITS.animDelay, 0),
      };
    }).filter((step) => {
      if (!step.name || step.name === 'none' || step.name === 'marquee') return false;
      return HEADER_ANIM_IN.includes(step.name) || HEADER_ANIM_OUT.includes(step.name) || HEADER_ANIM_LOOP.includes(step.name);
    });
  }
  const parts = String(value == null ? '' : value).split(',');
  const out = [];
  for (const part of parts) {
    if (out.length >= HEADER_LIMITS.sequence) break;
    const bits = String(part).split(':').map((bit) => bit.trim());
    const name = String(bits[0] || '').toLowerCase();
    if (!name || name === 'none' || name === 'marquee') continue;
    const known = HEADER_ANIM_IN.includes(name) || HEADER_ANIM_OUT.includes(name) || HEADER_ANIM_LOOP.includes(name);
    if (!known) continue;
    out.push({
      name,
      ms: sequenceDuration(name, bits[1]),
      delay: intOf(bits[2], HEADER_LIMITS.animDelay, 0),
    });
  }
  return out;
}

// قيم كل سطر (إزاحة/تكبير): مفاتيح الشيت أولًا، وبعدها مصفوفة موحّدة سابقة.
function lineBoxValues(read, axis, range) {
  const list = read(axis === 'x' ? 'lineX' : axis === 'y' ? 'lineY' : 'lineScale');
  return [0, 1, 2, 3, 4].map((index) => {
    const n = index + 1;
    const direct = read(`header_line${n}_${axis}`, `line${n}${axis.charAt(0).toUpperCase()}${axis.slice(1)}`);
    if (direct !== undefined) return optionalSizeOf(direct, range);
    return Array.isArray(list) ? optionalSizeOf(list[index], range) : null;
  });
}

export function dirOf(value) {
  const raw = String(value == null ? '' : value).trim().toLowerCase();
  return raw === 'rtl' || raw === 'ltr' ? raw : 'auto';
}

export function detectDirection(text) {
  const value = String(text == null ? '' : text);
  const arabic = (value.match(/[\u0621-\u064A\u066E-\u06D3\u06FA-\u06FF]/g) || []).length;
  const latin = (value.match(/[A-Za-z]/g) || []).length;
  if (latin && !arabic) return 'ltr';
  if (arabic) return 'rtl';
  return '';
}

// اتجاه السطر النهائي: إعداد المالك (rtl/ltr) بيكسب، وإلا «auto» = حسب لغة النص.
export function lineDirection(setting, text) {
  const raw = String(setting == null ? '' : setting).trim().toLowerCase();
  if (raw === 'rtl' || raw === 'ltr') return raw;
  return detectDirection(text);
}

// نوع الوسائط المسموح للهيدر: صورة ثابتة أو GIF أو فيديو.
export function mediaTypeOf(value, fallback = 'image') {
  const raw = String(value == null ? '' : value).trim().toLowerCase();
  const aliases = { mp4: 'video', webm: 'video', mov: 'video', m4v: 'video', 'video/mp4': 'video', 'image/gif': 'gif', animated: 'gif' };
  if (aliases[raw]) return aliases[raw];
  return ['image', 'video', 'gif'].includes(raw) ? raw : fallback;
}

// روابط درايف اللي بتتنسخ من زرار «مشاركة» بترجّع صفحة HTML مش صورة،
// فمستحيل تظهر في <img> أو كخلفية. بنحوّلها للرابط المباشر اللي بيرجّع الملف نفسه.
// نوع الوسائط من امتداد اللينك: .mp4/.webm/.mov = فيديو، .gif = صورة متحركة.
export function guessTypeFromUrl(url) {
  const raw = String(url == null ? '' : url).trim().toLowerCase();
  if (/\.(mp4|webm|mov|m4v)(\?|#|$)/.test(raw)) return 'video';
  if (/\.gif(\?|#|$)/.test(raw)) return 'gif';
  if (/\.(png|jpe?g|webp|avif)(\?|#|$)/.test(raw)) return 'image';
  return '';
}

export function directMediaUrl(url) {
  const raw = String(url == null ? '' : url).trim();
  const drive = raw.match(/^https:\/\/drive\.google\.com\/(?:file\/d\/|open\?id=|uc\?(?:export=\w+&)?id=)([A-Za-z0-9_-]{10,})/i);
  if (drive) return `https://drive.google.com/uc?export=view&id=${drive[1]}`;
  return raw;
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
  const line3 = cleanLine(read('header_line3', 'line3'));
  const line4 = cleanLine(read('header_line4', 'line4'));
  const line5 = cleanLine(read('header_line5', 'line5'));
  // نصوص الهيدر الحرة (header_texts): لو موجودة هي الأساس، والسطور القديمة احتياطي.
  const texts = headerTextsOf(source);
  // الكارت بيتفعّل لو فيه نص أو صورة خلفية: المالك ممكن يسيبه بانر لوحده من غير أي سطر.
  const hasText = Boolean(line1 || line2 || line3 || line4 || line5 || texts.length);
  const hasBackground = Boolean(safeImageUrl(read('header_bg_image', 'bgImage')) || safeMediaUrl(read('header_bg_media', 'bgMedia')));
  // كانفس المحرر الحر: نص JSON بيتحفظ زي ما هو من الخدمة. لو موجود وسليم، هو الأساس في الرسم.
  const canvasRaw = read('header_canvas', 'canvas');
  const canvas = typeof canvasRaw === 'string' ? canvasRaw : (canvasRaw == null ? '' : JSON.stringify(canvasRaw));
  const hasCanvas = Boolean(canvas && canvas.trim());
  const direction = String(read('header_direction', 'direction') || '').trim().toLowerCase();
  const align = String(read('header_align', 'align') || '').trim().toLowerCase();
  return {
    enabled: hasText || hasBackground || hasCanvas,
    canvas: canvas || '',
    texts,
    line1,
    line2,
    line3,
    line4,
    line5,
    font: headerFont(read('header_font', 'font')).key,
    size: intOf(read('header_size', 'size'), HEADER_LIMITS.size, HEADER_DEFAULTS.size),
    size2: lineSizeOf(read('header_size2', 'size2')),
    size3: lineSizeOf(read('header_size3', 'size3')),
    size4: lineSizeOf(read('header_size4', 'size4')),
    size5: lineSizeOf(read('header_size5', 'size5')),
    vOffset: intOf(read('header_v_offset', 'vOffset'), HEADER_LIMITS.vOffset, HEADER_DEFAULTS.vOffset),
    line1Color: isHexColor(read('header_line1_color', 'line1Color'))
      ? String(read('header_line1_color', 'line1Color')).toLowerCase()
      : HEADER_DEFAULTS.line1Color,
    line2Color: isHexColor(read('header_line2_color', 'line2Color'))
      ? String(read('header_line2_color', 'line2Color')).toLowerCase()
      : HEADER_DEFAULTS.line2Color,
    line3Color: isHexColor(read('header_line3_color', 'line3Color'))
      ? String(read('header_line3_color', 'line3Color')).toLowerCase()
      : HEADER_DEFAULTS.line3Color,
    line4Color: isHexColor(read('header_line4_color', 'line4Color'))
      ? String(read('header_line4_color', 'line4Color')).toLowerCase()
      : HEADER_DEFAULTS.line4Color,
    line5Color: isHexColor(read('header_line5_color', 'line5Color'))
      ? String(read('header_line5_color', 'line5Color')).toLowerCase()
      : HEADER_DEFAULTS.line5Color,
    line1Colors: colorList(read('header_line1_colors', 'line1Colors')),
    line2Colors: colorList(read('header_line2_colors', 'line2Colors')),
    line3Colors: colorList(read('header_line3_colors', 'line3Colors')),
    line4Colors: colorList(read('header_line4_colors', 'line4Colors')),
    line5Colors: colorList(read('header_line5_colors', 'line5Colors')),
    line1Dir: dirOf(read('header_line1_dir', 'line1Dir')),
    line2Dir: dirOf(read('header_line2_dir', 'line2Dir')),
    line3Dir: dirOf(read('header_line3_dir', 'line3Dir')),
    line4Dir: dirOf(read('header_line4_dir', 'line4Dir')),
    line5Dir: dirOf(read('header_line5_dir', 'line5Dir')),
    // الإزاحة والتكبير: بتتقري من مفاتيح الشيت، أو من المصفوفة اللي خرجت من توحيد سابق
    // (التوحيد بيحصل أكتر من مرة: كاش ← رسم)، عشان القيم ما تضيعش في الطريق.
    lineX: lineBoxValues(read, 'x', HEADER_LIMITS.freePos),
    lineY: lineBoxValues(read, 'y', HEADER_LIMITS.freePos),
    lineScale: lineBoxValues(read, 'scale', HEADER_LIMITS.lineScale),
    weight: headerWeight(read('header_weight', 'weight')).key,
    italic: boolOf(read('header_italic', 'italic'), HEADER_DEFAULTS.italic),
    letterSpacing: intOf(read('header_letter_spacing', 'letterSpacing'), HEADER_LIMITS.letterSpacing, HEADER_DEFAULTS.letterSpacing),
    opacity: intOf(read('header_opacity', 'opacity'), HEADER_LIMITS.opacity, HEADER_DEFAULTS.opacity),
    direction: DIRECTIONS.includes(direction) ? direction : HEADER_DEFAULTS.direction,
    align: ALIGNS.includes(align) ? align : HEADER_DEFAULTS.align,
    style: String(read('header_style', 'style') || '').trim().slice(0, 24) || HEADER_DEFAULTS.style,
    typing: boolOf(read('header_typing', 'typing'), HEADER_DEFAULTS.typing),
    typingSpeed: intOf(read('header_typing_speed', 'typingSpeed', 'speed'), HEADER_LIMITS.speed, HEADER_DEFAULTS.typingSpeed),
    wave: boolOf(read('header_wave', 'wave'), HEADER_DEFAULTS.wave),
    waveSpeed: intOf(read('header_wave_speed', 'waveSpeed'), HEADER_LIMITS.effectSpeed, HEADER_DEFAULTS.waveSpeed),
    sparkle: boolOf(read('header_sparkle', 'sparkle'), HEADER_DEFAULTS.sparkle),
    sparkleSpeed: intOf(read('header_sparkle_speed', 'sparkleSpeed'), HEADER_LIMITS.effectSpeed, HEADER_DEFAULTS.sparkleSpeed),
    rise: boolOf(read('header_rise', 'rise'), HEADER_DEFAULTS.rise),
    riseSpeed: intOf(read('header_rise_speed', 'riseSpeed'), HEADER_LIMITS.effectSpeed, HEADER_DEFAULTS.riseSpeed),
    shake: boolOf(read('header_shake', 'shake'), HEADER_DEFAULTS.shake),
    shakeSpeed: intOf(read('header_shake_speed', 'shakeSpeed'), HEADER_LIMITS.effectSpeed, HEADER_DEFAULTS.shakeSpeed),
    fade: boolOf(read('header_fade', 'fade'), HEADER_DEFAULTS.fade),
    fadeSpeed: intOf(read('header_fade_speed', 'fadeSpeed'), HEADER_LIMITS.effectSpeed, HEADER_DEFAULTS.fadeSpeed),
    ornament: boolOf(read('header_ornament', 'ornament'), HEADER_DEFAULTS.ornament),
    stickers: stickerList(read('header_stickers', 'stickers')),
    // ملصقات يرفعها المالك بنفسه: طبقة زخرفة فوق النص، مش صور أصناف.
    stickerCustom: safeStickerUrl(read('header_sticker_custom', 'stickerCustom')),
    stickerCustom2: safeStickerUrl(read('header_sticker_custom2', 'stickerCustom2')),
    stickerCustom3: safeStickerUrl(read('header_sticker_custom3', 'stickerCustom3')),
    stickerCustomSize: intOf(read('header_sticker_custom_size', 'stickerCustomSize'), HEADER_LIMITS.stickerSize, HEADER_DEFAULTS.stickerCustomSize),
    stickerCustomSize2: optionalSizeOf(read('header_sticker_custom_size2', 'stickerCustomSize2'), HEADER_LIMITS.stickerSize),
    stickerCustomSize3: optionalSizeOf(read('header_sticker_custom_size3', 'stickerCustomSize3'), HEADER_LIMITS.stickerSize),
    bubble: headerBubble(read('header_bubble', 'bubble')),
    bubbleColor: isHexColor(read('header_bubble_color', 'bubbleColor'))
      ? String(read('header_bubble_color', 'bubbleColor')).toLowerCase()
      : HEADER_DEFAULTS.bubbleColor,
    bubbleAlpha: intOf(read('header_bubble_alpha', 'bubbleAlpha'), HEADER_LIMITS.bubbleAlpha, HEADER_DEFAULTS.bubbleAlpha),
    frameWidth: intOf(read('header_frame_width', 'frameWidth'), HEADER_LIMITS.frameWidth, HEADER_DEFAULTS.frameWidth),
    frameColor: isHexColor(read('header_frame_color', 'frameColor'))
      ? String(read('header_frame_color', 'frameColor')).toLowerCase()
      : HEADER_DEFAULTS.frameColor,
    shadowOffset: intOf(read('header_shadow_offset', 'shadowOffset'), HEADER_LIMITS.shadowOffset, HEADER_DEFAULTS.shadowOffset),
    shadowColor: isHexColor(read('header_shadow_color', 'shadowColor'))
      ? String(read('header_shadow_color', 'shadowColor')).toLowerCase()
      : HEADER_DEFAULTS.shadowColor,
    bgImage: directMediaUrl(safeImageUrl(read('header_bg_image', 'bgImage'))),
    bgOverlay: intOf(read('header_bg_overlay', 'bgOverlay'), HEADER_LIMITS.bgOverlay, HEADER_DEFAULTS.bgOverlay),
    // لون خلفية الهيدر: فاضي = التدرّج الأزرق الافتراضي.
    bgColor: isHexColor(read('header_bg_color', 'bgColor')) ? String(read('header_bg_color', 'bgColor')).toLowerCase() : '',
    bgFit: String(read('header_bg_fit', 'bgFit') || '').trim().toLowerCase() === 'cover' ? 'cover' : 'contain',
    // صورة زيادة (لوجو أو صورة صنف) فوق النص أو جنبه.
    extraImage: safeImageUrl(read('header_extra_image', 'extraImage')),
    extraWhere: String(read('header_extra_where', 'extraWhere') || '').trim().toLowerCase() === 'beside' ? 'beside' : 'above',
    extraSize: intOf(read('header_extra_size', 'extraSize'), HEADER_LIMITS.extraSize, HEADER_DEFAULTS.extraSize),
    // خلفية متحركة: صورة/GIF/فيديو. لو فيه وسائط بتغلب صورة الخلفية الثابتة.
    bgMedia: directMediaUrl(safeMediaUrl(read('header_bg_media', 'bgMedia'))),
    bgMediaType: mediaTypeOf(
      read('header_bg_media_type', 'bgMediaType') || guessTypeFromUrl(read('header_bg_media', 'bgMedia')),
      HEADER_DEFAULTS.bgMediaType,
    ),
    extraMedia: safeMediaUrl(read('header_extra_media', 'extraMedia')),
    extraMediaType: mediaTypeOf(read('header_extra_media_type', 'extraMediaType'), HEADER_DEFAULTS.extraMediaType),
    extraX: optionalSizeOf(read('header_extra_x', 'extraX'), HEADER_LIMITS.freePos),
    extraY: optionalSizeOf(read('header_extra_y', 'extraY'), HEADER_LIMITS.freePos),
    textX: intOf(read('header_text_x', 'textX'), HEADER_LIMITS.freePos, HEADER_DEFAULTS.textX),
    animIn: enumOf(read('header_anim_in', 'animIn'), HEADER_ANIM_IN, HEADER_DEFAULTS.animIn),
    animInMs: intOf(read('header_anim_in_ms', 'animInMs'), HEADER_LIMITS.animMs, HEADER_DEFAULTS.animInMs),
    animInDelay: intOf(read('header_anim_in_delay', 'animInDelay'), HEADER_LIMITS.animDelay, HEADER_DEFAULTS.animInDelay),
    animOut: enumOf(read('header_anim_out', 'animOut'), HEADER_ANIM_OUT, HEADER_DEFAULTS.animOut),
    animOutMs: intOf(read('header_anim_out_ms', 'animOutMs'), HEADER_LIMITS.animMs, HEADER_DEFAULTS.animOutMs),
    animOutDelay: intOf(read('header_anim_out_delay', 'animOutDelay'), HEADER_LIMITS.animDelay, HEADER_DEFAULTS.animOutDelay),
    animLoop: enumOf(read('header_anim_loop', 'animLoop'), HEADER_ANIM_LOOP, HEADER_DEFAULTS.animLoop),
    animLoopMs: intOf(read('header_anim_loop_ms', 'animLoopMs'), HEADER_LIMITS.loopMs, HEADER_DEFAULTS.animLoopMs),
    animLoopDelay: intOf(read('header_anim_loop_delay', 'animLoopDelay'), HEADER_LIMITS.animDelay, HEADER_DEFAULTS.animLoopDelay),
    animLoop2: enumOf(read('header_anim_loop2', 'animLoop2'), HEADER_ANIM_LOOP, HEADER_DEFAULTS.animLoop2),
    animLoop2Ms: intOf(read('header_anim_loop2_ms', 'animLoop2Ms'), HEADER_LIMITS.loopMs, HEADER_DEFAULTS.animLoop2Ms),
    animSequence: animSequenceOf(read('header_anim_sequence', 'animSequence')),
    marqueeDir: String(read('header_marquee_dir', 'marqueeDir') || '').trim().toLowerCase() === 'ltr' ? 'ltr' : 'rtl',
    marqueeSpeed: intOf(read('header_marquee_speed', 'marqueeSpeed'), HEADER_LIMITS.marqueeSpeed, HEADER_DEFAULTS.marqueeSpeed),
    neon: boolOf(read('header_neon', 'neon'), HEADER_DEFAULTS.neon),
    neonColor: isHexColor(read('header_neon_color', 'neonColor')) ? String(read('header_neon_color', 'neonColor')).toLowerCase() : HEADER_DEFAULTS.neonColor,
    shadow3d: boolOf(read('header_shadow_3d', 'shadow3d'), HEADER_DEFAULTS.shadow3d),
    shadow3dDepth: intOf(read('header_shadow_3d_depth', 'shadow3dDepth'), HEADER_LIMITS.shadow3dDepth, HEADER_DEFAULTS.shadow3dDepth),
    highlight: boolOf(read('header_highlight', 'highlight'), HEADER_DEFAULTS.highlight),
    highlightColor: isHexColor(read('header_highlight_color', 'highlightColor')) ? String(read('header_highlight_color', 'highlightColor')).toLowerCase() : HEADER_DEFAULTS.highlightColor,
    blend: intOf(read('header_blend', 'blend'), HEADER_LIMITS.blend, HEADER_DEFAULTS.blend),
    particles: particleList(read('header_particles', 'particles')),
    particlesDensity: enumOf(read('header_particles_density', 'particlesDensity'), HEADER_PARTICLES_DENSITY, HEADER_DEFAULTS.particlesDensity),
    particlesSpeed: intOf(read('header_particles_speed', 'particlesSpeed'), HEADER_LIMITS.particlesSpeed, HEADER_DEFAULTS.particlesSpeed),
    particlesSize: intOf(read('header_particles_size', 'particlesSize'), HEADER_LIMITS.particlesSize, HEADER_DEFAULTS.particlesSize),
    particlesColor: isHexColor(read('header_particles_color', 'particlesColor')) ? String(read('header_particles_color', 'particlesColor')).toLowerCase() : '',
  };
}

// الشكل اللي بيتبعت للخدمة عند الحفظ (مفاتيح الشيت + on/off).
export function headerPayload(config = {}) {
  const value = normalizeHeader(config);
  const onOff = (flag) => (flag ? 'on' : 'off');
  return {
    [HEADER_KEYS.line1]: value.line1,
    [HEADER_KEYS.line2]: value.line2,
    [HEADER_KEYS.line3]: value.line3,
    [HEADER_KEYS.line4]: value.line4,
    [HEADER_KEYS.line5]: value.line5,
    [HEADER_KEYS.font]: value.font,
    [HEADER_KEYS.size]: String(value.size),
    [HEADER_KEYS.size2]: value.size2 == null ? '' : String(value.size2),
    [HEADER_KEYS.size3]: value.size3 == null ? '' : String(value.size3),
    [HEADER_KEYS.size4]: value.size4 == null ? '' : String(value.size4),
    [HEADER_KEYS.size5]: value.size5 == null ? '' : String(value.size5),
    [HEADER_KEYS.vOffset]: String(value.vOffset),
    [HEADER_KEYS.line1Color]: value.line1Color,
    [HEADER_KEYS.line2Color]: value.line2Color,
    [HEADER_KEYS.line3Color]: value.line3Color,
    [HEADER_KEYS.line4Color]: value.line4Color,
    [HEADER_KEYS.line5Color]: value.line5Color,
    [HEADER_KEYS.line1Colors]: value.line1Colors.join(','),
    [HEADER_KEYS.line2Colors]: value.line2Colors.join(','),
    [HEADER_KEYS.line3Colors]: value.line3Colors.join(','),
    [HEADER_KEYS.line4Colors]: value.line4Colors.join(','),
    [HEADER_KEYS.line5Colors]: value.line5Colors.join(','),
    [HEADER_KEYS.line1Dir]: value.line1Dir,
    [HEADER_KEYS.line2Dir]: value.line2Dir,
    [HEADER_KEYS.line3Dir]: value.line3Dir,
    [HEADER_KEYS.line4Dir]: value.line4Dir,
    [HEADER_KEYS.line5Dir]: value.line5Dir,
    ...Object.fromEntries([1, 2, 3, 4, 5].flatMap((n) => [
      [HEADER_KEYS[`line${n}X`], value.lineX[n - 1] == null ? '' : String(value.lineX[n - 1])],
      [HEADER_KEYS[`line${n}Y`], value.lineY[n - 1] == null ? '' : String(value.lineY[n - 1])],
      [HEADER_KEYS[`line${n}Scale`], value.lineScale[n - 1] == null ? '' : String(value.lineScale[n - 1])],
    ])),
    [HEADER_KEYS.weight]: value.weight,
    [HEADER_KEYS.italic]: onOff(value.italic),
    [HEADER_KEYS.letterSpacing]: String(value.letterSpacing),
    [HEADER_KEYS.opacity]: String(value.opacity),
    [HEADER_KEYS.direction]: value.direction,
    [HEADER_KEYS.align]: value.align,
    [HEADER_KEYS.style]: value.style,
    [HEADER_KEYS.typing]: onOff(value.typing),
    [HEADER_KEYS.typingSpeed]: String(value.typingSpeed),
    [HEADER_KEYS.wave]: onOff(value.wave),
    [HEADER_KEYS.waveSpeed]: String(value.waveSpeed),
    [HEADER_KEYS.sparkle]: onOff(value.sparkle),
    [HEADER_KEYS.sparkleSpeed]: String(value.sparkleSpeed),
    [HEADER_KEYS.rise]: onOff(value.rise),
    [HEADER_KEYS.riseSpeed]: String(value.riseSpeed),
    [HEADER_KEYS.shake]: onOff(value.shake),
    [HEADER_KEYS.shakeSpeed]: String(value.shakeSpeed),
    [HEADER_KEYS.fade]: onOff(value.fade),
    [HEADER_KEYS.fadeSpeed]: String(value.fadeSpeed),
    [HEADER_KEYS.ornament]: onOff(value.ornament),
    [HEADER_KEYS.stickers]: value.stickers.join(','),
    [HEADER_KEYS.stickerCustom]: value.stickerCustom,
    [HEADER_KEYS.stickerCustom2]: value.stickerCustom2,
    [HEADER_KEYS.stickerCustom3]: value.stickerCustom3,
    [HEADER_KEYS.stickerCustomSize]: String(value.stickerCustomSize),
    [HEADER_KEYS.stickerCustomSize2]: value.stickerCustomSize2 == null ? '' : String(value.stickerCustomSize2),
    [HEADER_KEYS.stickerCustomSize3]: value.stickerCustomSize3 == null ? '' : String(value.stickerCustomSize3),
    [HEADER_KEYS.bubble]: value.bubble,
    [HEADER_KEYS.bubbleColor]: value.bubbleColor,
    [HEADER_KEYS.bubbleAlpha]: String(value.bubbleAlpha),
    [HEADER_KEYS.frameWidth]: String(value.frameWidth),
    [HEADER_KEYS.frameColor]: value.frameColor,
    [HEADER_KEYS.shadowOffset]: String(value.shadowOffset),
    [HEADER_KEYS.shadowColor]: value.shadowColor,
    [HEADER_KEYS.bgImage]: value.bgImage,
    [HEADER_KEYS.bgOverlay]: String(value.bgOverlay),
    [HEADER_KEYS.bgColor]: value.bgColor,
    [HEADER_KEYS.bgFit]: value.bgFit,
    [HEADER_KEYS.extraImage]: value.extraImage,
    [HEADER_KEYS.extraWhere]: value.extraWhere,
    [HEADER_KEYS.extraSize]: String(value.extraSize),
    [HEADER_KEYS.bgMedia]: value.bgMedia,
    [HEADER_KEYS.bgMediaType]: value.bgMediaType,
    [HEADER_KEYS.extraMedia]: value.extraMedia,
    [HEADER_KEYS.extraMediaType]: value.extraMediaType,
    [HEADER_KEYS.textX]: String(value.textX),
    [HEADER_KEYS.extraX]: value.extraX == null ? '' : String(value.extraX),
    [HEADER_KEYS.extraY]: value.extraY == null ? '' : String(value.extraY),
    [HEADER_KEYS.animIn]: value.animIn,
    [HEADER_KEYS.animInMs]: String(value.animInMs),
    [HEADER_KEYS.animInDelay]: String(value.animInDelay),
    [HEADER_KEYS.animOut]: value.animOut,
    [HEADER_KEYS.animOutMs]: String(value.animOutMs),
    [HEADER_KEYS.animOutDelay]: String(value.animOutDelay),
    [HEADER_KEYS.animLoop]: value.animLoop,
    [HEADER_KEYS.animLoopMs]: String(value.animLoopMs),
    [HEADER_KEYS.animLoopDelay]: String(value.animLoopDelay),
    [HEADER_KEYS.animLoop2]: value.animLoop2,
    [HEADER_KEYS.animLoop2Ms]: String(value.animLoop2Ms),
    [HEADER_KEYS.animSequence]: value.animSequence.map((step) => `${step.name}:${step.ms}:${step.delay}`).join(','),
    [HEADER_KEYS.marqueeDir]: value.marqueeDir,
    [HEADER_KEYS.marqueeSpeed]: String(value.marqueeSpeed),
    [HEADER_KEYS.neon]: onOff(value.neon),
    [HEADER_KEYS.neonColor]: value.neonColor,
    [HEADER_KEYS.shadow3d]: onOff(value.shadow3d),
    [HEADER_KEYS.shadow3dDepth]: String(value.shadow3dDepth),
    [HEADER_KEYS.highlight]: onOff(value.highlight),
    [HEADER_KEYS.highlightColor]: value.highlightColor,
    [HEADER_KEYS.blend]: String(value.blend),
    [HEADER_KEYS.particles]: value.particles.join(','),
    [HEADER_KEYS.particlesDensity]: value.particlesDensity,
    [HEADER_KEYS.particlesSpeed]: String(value.particlesSpeed),
    [HEADER_KEYS.particlesSize]: String(value.particlesSize),
    [HEADER_KEYS.particlesColor]: value.particlesColor,
  };
}

// لينك الخط المختار بس (خط واحد لكل تحميل، مش السبعة كلهم).
export function headerFontLink(config = {}) {
  const font = headerFont(config.font);
  const weights = font.weights ? `:wght@${font.weights}` : '';
  const family = font.family.replace(/ /g, '+');
  return `https://fonts.googleapis.com/css2?family=${family}${weights}&display=swap`;
}

// نصوص الهيدر الحرة: المالك بيضيف أي عدد من النصوص وكل واحد بإعداداته.
// بتيجي من الشيت كـJSON string في المفتاح header_texts، ولو مش موجودة أو فاضية
// بنرجع للسطور القديمة header_line1..5 (توافق للخلف).
export function headerTextsOf(raw = {}) {
  // بنقرا الشكل الخام (header_texts) والشكل اللي اتوحّد قبل كده (texts) — عشان
  // إعادة التوحيد (normalizeHeader على إعدادات متوحّدة) ما تضيّعش النصوص.
  let list = raw && raw.header_texts != null ? raw.header_texts : null;
  if (list == null && raw && Array.isArray(raw.texts)) list = raw.texts;
  if (typeof list === 'string') {
    try { list = JSON.parse(list || '[]'); } catch (error) { list = null; }
  }
  if (!Array.isArray(list)) return [];
  const out = [];
  list.forEach((row, index) => {
    if (!row || typeof row !== 'object') return;
    // نفس قاعدة السطور: نص فيه حروف مش ظاهرة بس (زي U+200B) = نص فاضي،
    // عشان الهيدر ما يتفعّلش بكارت فاضي ويغطّي على بانر المتجر.
    const text = cleanLine(row.text);
    if (!text) return;
    const hidden = row.visible === false || row.visible === 'false' || row.visible === 0 || row.visible === '0';
    if (hidden) return;
    const size = Number(row.size);
    out.push({
      text,
      font: headerFont(row.font || 'cairo').key,
      size: Number.isFinite(size) && size > 0 ? Math.min(72, Math.max(10, size)) : 22,
      color: /^#[0-9a-f]{3,8}$/i.test(String(row.color || '')) ? String(row.color) : '#ffd36a',
      align: ['right', 'center', 'left'].includes(String(row.align || '')) ? String(row.align) : 'center',
      animation: String(row.animation || 'none'),
      effect: String(row.effect || 'none'),
      order: Number.isFinite(Number(row.order)) ? Number(row.order) : index,
    });
  });
  return out.sort((a, b) => a.order - b.order);
}

// لينك الخطوط المستخدمة في النصوص الحرة (خط لكل نص ظاهر، من غير تكرار).
export function headerTextsFontLink(texts = []) {
  const families = [];
  texts.forEach((row) => {
    const font = headerFont(row.font);
    if (families.indexOf(font.family) < 0) families.push(font.family);
  });
  if (!families.length) return '';
  const parts = families.map((family) => {
    const font = HEADER_FONTS.find((row) => row.family === family) || HEADER_FONTS[0];
    const weights = font.weights ? `:wght@${font.weights}` : '';
    return `family=${font.family.replace(/ /g, '+')}${weights}`;
  });
  return `https://fonts.googleapis.com/css2?${parts.join('&')}&display=swap`;
}

// ترتيب ظهور الكلمات: كل كلمة بتاخد وقتها حسب عدد حروفها وسرعة الكتابة،
// والموجة بتبدأ بعد ما الكتابة تخلص. كله محسوب هنا عشان المعاينة والمتجر يتفقوا بالظبط.
export function wordTimings(words, speed = HEADER_DEFAULTS.typingSpeed) {
  const ms = intOf(speed, HEADER_LIMITS.speed, HEADER_DEFAULTS.typingSpeed);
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

export function typingTotal(words, speed = HEADER_DEFAULTS.typingSpeed) {
  const timings = wordTimings(words, speed);
  const last = timings[timings.length - 1];
  return last ? last.start + last.typing : 0;
}

// ٦ أنماط جاهزة: كل نمط مجموعة قيم حقول (مش صورة)، والتطبيق بيحطها في الفورم ويحفظها.
export const HEADER_PRESETS = [
  {
    key: 'classic',
    label: 'كلاسيكي',
    values: { font: 'cairo', size: 24, weight: 'black', line1Color: '#ffd36a', line2Color: '#fff3c4', typing: true, typingSpeed: 90, wave: true, sparkle: true, ornament: true, stickers: [], bubble: 'none', frameWidth: 0, shadowOffset: 0 },
  },
  {
    key: 'royal',
    label: 'ملكي',
    values: { font: 'amiri', size: 30, weight: 'black', line1Color: '#fff3c4', line2Color: '#ffd36a', typing: true, typingSpeed: 110, wave: true, sparkle: true, ornament: true, stickers: ['star', 'flourish'], bubble: 'none', frameWidth: 2, frameColor: '#ffd36a', shadowOffset: 4, shadowColor: '#000000' },
  },
  {
    key: 'soft',
    label: 'هادي',
    values: { font: 'tajawal', size: 24, weight: 'bold', line1Color: '#12204a', line2Color: '#2a4aa8', typing: false, wave: false, sparkle: false, ornament: false, stickers: [], bubble: 'pill', bubbleColor: '#ffffff', bubbleAlpha: 90, frameWidth: 0, shadowOffset: 2, shadowColor: '#12204a' },
  },
  {
    key: 'bold',
    label: 'عريض',
    values: { font: 'changa', size: 34, weight: 'black', italic: false, line1Color: '#ffffff', line2Color: '#ffd36a', typing: false, wave: false, sparkle: true, sparkleSpeed: 1800, shake: true, shakeSpeed: 1600, ornament: false, stickers: [], bubble: 'card', bubbleColor: '#b0285a', bubbleAlpha: 80 },
  },
  {
    key: 'minimal',
    label: 'بسيط',
    values: { font: 'almarai', size: 22, weight: 'bold', line1Color: '#12204a', line2Color: '#6b7a99', typing: false, wave: false, sparkle: false, ornament: false, stickers: [], bubble: 'none', frameWidth: 0, shadowOffset: 0 },
  },
  {
    key: 'festive',
    label: 'احتفالي',
    values: { font: 'reemkufi', size: 28, weight: 'black', line1Color: '#ffd36a', line2Color: '#ff9db1', typing: true, typingSpeed: 70, wave: true, waveSpeed: 2400, sparkle: true, rise: true, riseSpeed: 800, fade: false, ornament: true, stickers: ['confetti', 'star', 'sparkle'], bubble: 'ribbon', bubbleColor: '#16224a', bubbleAlpha: 70, frameWidth: 1, frameColor: '#ff9db1', shadowOffset: 3, shadowColor: '#000000' },
  },
];

export function headerPreset(key) {
  const value = String(key == null ? '' : key).trim().toLowerCase();
  return HEADER_PRESETS.find((preset) => preset.key === value) || null;
}

// تحذير تباين للمحرر: لو لون النص قريب من لون الخلفية، التطبيق يقدر ينبّه المالك
// ويقترح لون أفتح أو أغمق بدل ما النص يضيع على الصورة.
export function contrastRatio(foreground, background) {
  const lum = (hex) => {
    const raw = String(hex || '').trim().replace('#', '');
    if (!/^[0-9a-fA-F]{6}$/.test(raw)) return null;
    const parts = [0, 2, 4].map((index) => {
      const channel = parseInt(raw.slice(index, index + 2), 16) / 255;
      return channel <= 0.03928 ? channel / 12.92 : Math.pow((channel + 0.055) / 1.055, 2.4);
    });
    return 0.2126 * parts[0] + 0.7152 * parts[1] + 0.0722 * parts[2];
  };
  const a = lum(foreground), b = lum(background);
  if (a == null || b == null) return null;
  const light = Math.max(a, b), dark = Math.min(a, b);
  return Math.round(((light + 0.05) / (dark + 0.05)) * 100) / 100;
}

/** تحذير نص عربي للمالك لو التباين ضعيف (أقل من ٣:١) مع اقتراح اللون البديل. */
export function contrastWarning(textColor, backgroundHex, field = '') {
  const ratio = contrastRatio(textColor, backgroundHex);
  if (ratio == null || ratio >= 3) return null;
  const background = String(backgroundHex || '').trim().replace('#', '');
  const dark = Number.parseInt(background || 'ffffff', 16) > 0x888888;
  return {
    field,
    ratio,
    suggest: dark ? '#12204a' : '#ffffff',
    message: dark ? 'لون النص قريب من الخلفية. جرّب لون أغمق زي #12204a.' : 'لون النص قريب من الخلفية. جرّب لون أفتح زي #ffffff.',
  };
}

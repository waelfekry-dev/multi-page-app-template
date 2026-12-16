// رسم هيدر المتجر من الإعدادات: نفس الدالة بتستخدمها الصفحة الرئيسية وكل الصفحات،
// وبستخدمها محرر الهيدر في المعاينة — عشان اللي بيتشاف قبل الحفظ هو اللي يظهر بعد الحفظ.
import {
  HEADER_DEFAULTS,
  colorForWord,
  headerFont,
  headerFontLink,
  normalizeHeader,
  splitWords,
  wordTimings,
} from './header-config.js';

const FONT_LINK_ID = 'store-header-font';
const SPARK_POSITIONS = [[12, 22], [78, 16], [88, 68], [22, 74], [52, 8]];

export function headerStyleText(config) {
  const font = headerFont(config.font);
  return `--hdr-font: "${font.family}", "Noto Sans Arabic", system-ui, sans-serif; --hdr-size: ${config.size}px; --hdr-c2: ${config.line2Color};`;
}

// لينك الخط: خط واحد بس (اللي اتختار)، وبيتحمّل مرة واحدة للصفحة.
// لو الإعدادات رجعت للتصميم الحالي، اللينك بيتشال عشان مفيش تحميل زيادة على العميل.
export function ensureHeaderFont(doc, config = {}) {
  if (!doc || !doc.head) return '';
  const existing = doc.getElementById(FONT_LINK_ID);
  const value = normalizeHeader(config);
  if (!value.enabled) {
    if (existing) existing.remove();
    return '';
  }
  const href = headerFontLink(value);
  if (!existing) {
    const link = doc.createElement('link');
    link.id = FONT_LINK_ID;
    link.rel = 'stylesheet';
    link.href = href;
    doc.head.appendChild(link);
    return href;
  }
  if (existing.getAttribute('href') !== href) existing.setAttribute('href', href);
  return href;
}

function wordSpan(doc, word, index, timing, color, className, config) {
  const span = doc.createElement('span');
  span.className = className;
  span.textContent = word;
  span.style.setProperty('--i', String(index));
  span.style.setProperty('--n', String(timing.letters));
  span.style.setProperty('--wc', color);
  span.style.setProperty('--type', `${timing.typing}ms`);
  span.style.setProperty('--td', `${timing.start}ms`);
  span.style.setProperty('--td2', `${timing.waveStart}ms`);
  // الحركات بتتحدد هنا بالظبط (لمعة / كتابة حرف حرف / موجة) عشان كل مفتاح في الإعدادات
  // يتحكم في حركته لوحده، والمعاينة في المحرر تمشي على نفس الحساب بالظبط.
  const animations = [];
  if (config.sparkle) animations.push('brandSheen 2.6s linear infinite');
  if (config.typing) animations.push(`wordType ${timing.typing}ms steps(${timing.letters}) ${timing.start}ms both`);
  if (config.wave) animations.push(`seaWave 3s ease-in-out ${timing.waveStart}ms infinite`);
  if (animations.length) span.style.animation = animations.join(', ');
  return span;
}

function wordsOf(doc, text, colors, baseColor, speed, className, config) {
  const words = splitWords(text);
  const timings = wordTimings(words, speed);
  return words.map((word, index) => wordSpan(
    doc,
    word,
    index,
    timings[index],
    colorForWord(colors, baseColor, index),
    className,
    config,
  ));
}

function ornament(doc) {
  const span = doc.createElement('span');
  span.className = 'orn';
  span.setAttribute('aria-hidden', 'true');
  span.textContent = '✦';
  return span;
}

// كارت الهيدر: السطر الأول (اسم المتجر) بكلمات ملوّنة، وتحته السطر التاني.
export function renderHeaderCard(doc, rawConfig = {}) {
  const config = normalizeHeader(rawConfig);
  const box = doc.createElement('div');
  box.id = 'store-line';
  box.className = 'store-line store-line--festive hdr';
  box.classList.toggle('is-sparkle', config.sparkle);
  box.classList.toggle('is-typing', config.typing);
  box.classList.toggle('is-wave', config.wave);
  box.classList.toggle('is-plain', !config.ornament);
  box.setAttribute('style', headerStyleText(config));

  if (config.sparkle) {
    SPARK_POSITIONS.forEach(([left, top], index) => {
      const spark = doc.createElement('span');
      spark.className = 'brand-spark';
      spark.setAttribute('aria-hidden', 'true');
      spark.setAttribute('style', `left:${left}%;top:${top}%;animation-delay:${index * 0.6}s`);
      box.appendChild(spark);
    });
  }

  if (config.line1) {
    const title = doc.createElement('span');
    title.className = 'store-title';
    if (config.ornament) title.appendChild(ornament(doc));
    const name = doc.createElement('span');
    name.className = 'store-name hdr-line1';
    wordsOf(doc, config.line1, config.line1Colors, config.line1Color, config.speed, 'w', config)
      .forEach((span) => name.appendChild(span));
    title.appendChild(name);
    if (config.ornament) title.appendChild(ornament(doc));
    box.appendChild(title);
  }

  if (config.line2) {
    const line = doc.createElement('span');
    line.className = 'hdr-line2';
    // السطر التاني ثابت (من غير حركة) عشان يفضل مقروء، وبس ألوانه بتتغيّر.
    wordsOf(doc, config.line2, config.line2Colors, config.line2Color, config.speed, 'w2', { ...config, typing: false, wave: false, sparkle: false })
      .forEach((span) => line.appendChild(span));
    box.appendChild(line);
  }

  return box;
}

export { HEADER_DEFAULTS };
